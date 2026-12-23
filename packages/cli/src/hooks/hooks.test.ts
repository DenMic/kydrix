import { cp, mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { projectFiles, readEvents, withRequirement, type Phase, type State } from "@kydrix/core";
import { afterEach, beforeEach, expect, test } from "vitest";
import { main } from "../main.js";
import type { Output } from "../output.js";

// The run of the tests after an edit is in e2e/agent-kit.spec.ts, because it needs a browser.
const CONTACTS = fileURLToPath(new URL("../../../../examples/contacts", import.meta.url));
const PAGE = "app/pages/contacts.kydrix.tsx";
const ID = "REQ-CONT-01";

let dir: string;

beforeEach(async () => {
  dir = join(await realpath(await mkdtemp(join(tmpdir(), "kydrix-hooks-"))), "contacts");
  for (const entry of ["docs", "app", "kydrix.config.ts", ".kydrix/report/latest.json"]) {
    await cp(join(CONTACTS, entry), join(dir, entry), { recursive: true });
  }
  await setPhase(3);
});
afterEach(async () => {
  await rm(join(dir, ".."), { recursive: true, force: true, maxRetries: 10 });
});

async function setPhase(phase: Phase, result?: "green" | "red"): Promise<void> {
  const requirement = { phase, tests: [], ...(result === undefined ? {} : { result }) };
  const empty: State = { version: 1, phase: 1, requirements: {} };
  const state = withRequirement(empty, ID, requirement);
  await writeFile(projectFiles(dir).state, JSON.stringify(state));
}

function hook(name: string, input: string | object): Promise<Output> {
  const json = typeof input === "string" ? input : JSON.stringify({ cwd: dir, ...input });
  return main(["hook", name, dir], {
    cwd: dir,
    now: () => new Date("2026-12-20T10:00:00Z"),
    newRunId: () => "r_test",
    readInput: () => Promise.resolve(json),
    print: () => undefined,
  });
}

const edited = (file: string): object => ({
  tool_name: "Edit",
  tool_input: { file_path: join(dir, file) },
});

test("context says where the project is and where to write", async () => {
  await setPhase(3, "red");
  const { exitCode, stdout } = await hook("context", { source: "startup" });
  expect(exitCode).toBe(0);
  expect(stdout.split("\n")).toEqual([
    "Kydrix: the project is in phase 3 of 4, development.",
    `Work on: ${ID} (phase 3, red)`,
    `You can write in: app/ for ${ID}`,
    "Next step: npx kydrix verify",
    "",
  ]);
});

test("context of a finished project, and of one that cannot be read", async () => {
  await setPhase(4, "green");
  expect((await hook("context", {})).stdout).toContain("propose /kydrix-new-requirement");
  await writeFile(projectFiles(dir).state, "{");
  const { exitCode, stdout } = await hook("context", {});
  expect(exitCode).toBe(0);
  expect(stdout).toContain("npx kydrix status");
});

test("after-edit asks for the missing implements", async () => {
  await mkdir(join(dir, "app/components"), { recursive: true });
  await writeFile(join(dir, "app/components/card.tsx"), "export const a = 1;\n");
  const { exitCode, stderr } = await hook("after-edit", edited("app/components/card.tsx"));
  expect(exitCode).toBe(2);
  expect(stderr).toContain("does not declare the requirements");
});

test.each(["docs/01-lexicon.md", "app/texts.ts", "app/styles/global.css", "README.md"])(
  "after-edit has nothing to say about %s",
  async (file) => {
    expect(await hook("after-edit", edited(file))).toEqual({ exitCode: 0, stdout: "", stderr: "" });
  },
);

test("after-edit does not run tests before phase 3", async () => {
  await setPhase(2);
  expect((await hook("after-edit", edited(PAGE))).stdout).toBe("");
});

test("event records edits and stops", async () => {
  await hook("event", { hook_event_name: "PostToolUse", ...edited(PAGE) });
  await hook("event", { hook_event_name: "PostToolUse", ...edited("docs/01-lexicon.md") });
  await hook("event", { hook_event_name: "SubagentStop", agent_type: "kydrix-developer" });
  await hook("event", { hook_event_name: "Stop" });
  const { events, problems } = await readEvents(dir);
  expect(problems).toEqual([]);
  expect(events).toMatchObject([
    { type: "agent.edit", source: "agent", req: ID, data: { file: PAGE, tool: "Edit" } },
    { type: "agent.edit", data: { file: "docs/01-lexicon.md" } },
    { type: "agent.stop", data: { agent: "kydrix-developer" } },
    { type: "agent.stop", data: { agent: "main" } },
  ]);
});

test.each(["context", "after-edit", "event"])("%s never stops the AI by mistake", async (name) => {
  const { exitCode, stderr } = await hook(name, "not JSON");
  expect(exitCode).toBe(0);
  expect(stderr).toContain("Kydrix: ");
});

test("an unknown hook is a usage error", async () => {
  expect((await hook("deploy", {})).exitCode).toBe(3);
});
