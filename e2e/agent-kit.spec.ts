import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { BIN, copyExample, removeCopy, replaceIn } from "./example.js";

const SETTINGS = fileURLToPath(
  new URL("../packages/agent-kit/templates/claude/_claude/settings.json", import.meta.url),
);
const TESTS = "tests/lexical/contacts.tdl";
const DATA = "app/data/message.ts";

type Group = {
  readonly matcher?: string;
  readonly hooks: readonly { readonly command: string; readonly args: readonly string[] }[];
};
type Result = { readonly status: number | null; readonly stdout: string; readonly stderr: string };

// The tests of the app run three times.
test.describe.configure({ timeout: 120_000 });

let project: string;

/** Runs a hook as Claude Code does: the command of the settings, with JSON on its input. */
function hook(event: string, name: string, input: object): Result {
  const { hooks } = JSON.parse(readFileSync(SETTINGS, "utf8")) as {
    readonly hooks: Readonly<Record<string, readonly Group[]>>;
  };
  const found = (hooks[event] ?? [])
    .flatMap((group) => group.hooks)
    .find(({ args }) => args.includes(name));
  if (found === undefined) throw new Error(`${event} does not run the hook ${name}.`);
  const args = found.args.map((arg) => arg.replace("${CLAUDE_PROJECT_DIR}", project));
  const json = JSON.stringify({ cwd: project, hook_event_name: event, ...input });
  return spawnSync(found.command, args, { cwd: project, encoding: "utf8", input: json });
}

const edited = (file: string): object => ({
  tool_name: "Write",
  tool_input: { file_path: join(project, file), content: "x" },
});
const bash = (command: string): object => ({ tool_name: "Bash", tool_input: { command } });

/** How many times the last check ran the test of the email. */
function attempts(): number | undefined {
  const report = JSON.parse(readFileSync(join(project, ".kydrix/report/latest.json"), "utf8")) as {
    readonly tests: readonly {
      readonly id: string;
      readonly runs: readonly { readonly attempts: number }[];
    }[];
  };
  return report.tests.find(({ id }) => id === "T-CONT-02")?.runs[0]?.attempts;
}

test.beforeEach(() => {
  project = copyExample();
});
test.afterEach(() => {
  removeCopy(project);
});

test("during development the AI changes the code, never the tests", () => {
  replaceIn(join(project, "kydrix.config.ts"), "test: {", "test: { timeoutMs: 2000, retries: 1,");
  replaceIn(join(project, DATA), "Enter a valid email", "Wrong email");
  spawnSync(process.execPath, [BIN, "verify"], { cwd: project });
  expect(attempts()).toBe(2);

  expect(hook("SessionStart", "context", {}).stdout).toContain(
    "Work on: REQ-CONT-01 (phase 3, red)",
  );
  for (const input of [edited(TESTS), bash(`sed -i 's/valid/Wrong/' ${TESTS}`)]) {
    const { status, stderr } = hook("PreToolUse", "guard", input);
    expect(status).toBe(2);
    expect(stderr).toContain(`Blocked: ${TESTS} cannot be changed in phase 3.`);
  }
  expect(hook("PreToolUse", "guard", edited(DATA))).toMatchObject({ status: 0, stderr: "" });

  const red = hook("PostToolUse", "after-edit", edited(DATA));
  expect(red.status).toBe(2);
  expect(red.stderr).toContain("T-CONT-02");
  // The whole check repeats a failed test, the hook does not: the AI would wait too long.
  expect(attempts()).toBe(1);

  replaceIn(join(project, DATA), "Wrong email", "Enter a valid email");
  const green = hook("PostToolUse", "after-edit", edited(DATA));
  expect(green).toMatchObject({ status: 0, stderr: "" });
  expect(green.stdout).toContain("3 of 3 tests are green.");
  // The requirement is in phase 4 now, so its code is closed too.
  expect(hook("PreToolUse", "guard", edited(DATA)).status).toBe(2);
});
