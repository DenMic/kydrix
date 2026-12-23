import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readEvents, stateSchema } from "@kydrix/core";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { main } from "./main.js";
import type { Output } from "./output.js";

let cwd: string;

beforeEach(async () => {
  cwd = await mkdtemp(join(tmpdir(), "kydrix-cli-"));
});
afterEach(async () => {
  await rm(cwd, { recursive: true, force: true, maxRetries: 10 });
});

const run = (args: string, folder = "."): Promise<Output> =>
  main(args === "" ? [] : args.split(" "), {
    cwd: join(cwd, folder),
    now: () => new Date("2026-12-20T10:00:00Z"),
    newRunId: () => "r_test",
    readInput: () => Promise.resolve(""),
    print: () => undefined,
  });

async function errorCode(args: string, folder?: string): Promise<[number, string | undefined]> {
  const { exitCode, stdout } = await run(`${args} --json`, folder);
  const { errors } = JSON.parse(stdout) as { errors: { code: string }[] };
  return [exitCode, errors[0]?.code];
}

const read = (path: string): Promise<string> => readFile(join(cwd, path), "utf8");

async function writeProjectFile(path: string, text: string): Promise<void> {
  await mkdir(join(cwd, path, ".."), { recursive: true });
  await writeFile(join(cwd, path), text);
}

describe("command line", () => {
  test.each(["", "--help", "init --help"])("`kydrix %s` shows the commands", async (args) => {
    const { exitCode, stdout } = await run(args);
    expect(exitCode).toBe(0);
    expect(stdout).toContain("init <name>");
    expect(stdout).toContain("status");
  });

  test("--version prints the version", async () => {
    expect((await run("--version")).stdout).toMatch(/^\d+\.\d+\.\d+/);
  });

  test.each([
    "deploy",
    "status --fast",
    "status extra",
    "init",
    "init My_Site",
    "init ../up",
    "ui --port abc",
  ])("`kydrix %s` is a usage error", async (args) => {
    expect(await errorCode(args)).toEqual([3, "USAGE_INVALID"]);
  });

  test("errors for people go to stderr, with the action to take", async () => {
    const { stdout, stderr } = await run("status");
    expect(stdout).toBe("");
    expect(stderr).toContain("STATE_NOT_FOUND");
    expect(stderr).toContain("kydrix init");
  });
});

describe("init", () => {
  test("creates a project with the Kydrix structure", async () => {
    expect((await run("init contacts --site-language it")).exitCode).toBe(0);
    const files = await readdir(join(cwd, "contacts"), { recursive: true });
    expect(files.map((file) => file.replaceAll("\\", "/"))).toEqual(
      expect.arrayContaining([
        ".gitignore",
        ".kydrix/.gitignore",
        ".kydrix/state.json",
        "app/root.tsx",
        "docs/01-lexicon.md",
        "docs/requirements/.gitkeep",
        "kydrix.config.ts",
        "package.json",
        "tests/lexical/.gitkeep",
      ]),
    );
    expect(files).not.toContain("lock");
    expect(JSON.parse(await read("contacts/package.json"))).toMatchObject({ name: "contacts" });
    expect(await read("contacts/app/root.tsx")).toContain('<html lang="it">');
  });

  test("records what it did in the event log", async () => {
    await run("init contacts");
    const { events, problems } = await readEvents(join(cwd, "contacts"));
    expect(problems).toEqual([]);
    expect(events.map(({ type, run: id }) => [type, id])).toEqual([
      ["command.start", "r_test"],
      ["project.created", "r_test"],
      ["command.end", "r_test"],
    ]);
  });

  test("adds only its own files to an existing React Router project", async () => {
    const manifest = '{ "devDependencies": { "@react-router/dev": "^8.0.0" } }';
    await writeProjectFile("shop/package.json", manifest);
    await writeProjectFile("shop/docs/00-vision.md", "My vision");
    const { exitCode, stdout } = await run("init .", "shop");
    expect(exitCode).toBe(0);
    expect(stdout).toContain("not changed: docs/00-vision.md");
    expect((await readdir(join(cwd, "shop"))).toSorted()).toEqual(
      [
        ".claude",
        ".kydrix",
        "AGENTS.md",
        "CLAUDE.md",
        "docs",
        "kydrix.config.ts",
        "package.json",
        "tests",
      ].toSorted(),
    );
    expect(await read("shop/package.json")).toBe(manifest);
    expect(await read("shop/docs/00-vision.md")).toBe("My vision");
  });

  test("creates a project in a folder where Claude Code has saved only its own settings", async () => {
    // Claude Code creates .claude/ when the person allows a command for good, before init runs.
    const local = '{ "permissions": { "allow": ["Bash(npx kydrix *)"] } }';
    await writeProjectFile("site/.claude/settings.local.json", local);
    const { exitCode, stdout } = await run("init .", "site");
    expect(exitCode).toBe(0);
    expect(stdout).toContain("Created the project site.");
    expect(await read("site/.claude/settings.local.json")).toBe(local);
    expect(await read("site/.claude/settings.json")).toContain("kydrix");
    expect(await read("site/package.json")).toContain('"name": "site"');
  });

  test("still refuses a folder with other files, also next to .claude/", async () => {
    await writeProjectFile("notes/.claude/settings.local.json", "{}");
    await writeProjectFile("notes/todo.txt", "milk");
    expect(await errorCode("init notes")).toEqual([3, "INIT_TARGET_NOT_EMPTY"]);
  });

  test("refuses a folder with other content and leaves it as it was", async () => {
    await writeProjectFile("notes/todo.txt", "milk");
    expect(await errorCode("init notes")).toEqual([3, "INIT_TARGET_NOT_EMPTY"]);
    expect(await readdir(join(cwd, "notes"))).toEqual(["todo.txt"]);
  });

  test("refuses a folder that is already a Kydrix project", async () => {
    await run("init contacts");
    expect(await errorCode("init contacts")).toEqual([3, "INIT_ALREADY_DONE"]);
  });

  test("refuses a site language that is not a language code", async () => {
    expect(await errorCode("init contacts --site-language Italian")).toEqual([3, "USAGE_INVALID"]);
    expect(await readdir(cwd)).toEqual([]);
  });
});

describe("status", () => {
  const writeState = (state: unknown): Promise<void> =>
    writeProjectFile("contacts/.kydrix/state.json", JSON.stringify(state));

  test("--json contains a state that follows the schema", async () => {
    await run("init contacts");
    const { exitCode, stdout } = await run("status --json", "contacts");
    const envelope = JSON.parse(stdout) as { state: unknown };
    expect(exitCode).toBe(0);
    expect(stateSchema.safeParse(envelope.state).error).toBeUndefined();
    expect(envelope).toMatchObject({
      command: "status",
      result: "green",
      exitCode: 0,
      errors: [],
      nextStep: "kydrix docs check",
    });
  });

  test("shows each requirement and the next step", async () => {
    await run("init contacts");
    const first = { phase: 3, tests: ["T-CONT-01"], result: "red" };
    const requirements = { "REQ-CONT-01": first, "REQ-CONT-02": { phase: 4, tests: [] } };
    await writeState({ version: 1, phase: 3, requirements });
    const { stdout } = await run("status", "contacts");
    expect(stdout).toContain("contacts: phase 3 of 4, development");
    expect(stdout).toContain("REQ-CONT-01  phase 3, development, red");
    expect(stdout).toContain("Next step: kydrix verify");
  });

  test("has no next step when everything is verified", async () => {
    await run("init contacts");
    const requirements = { "REQ-CONT-01": { phase: 4, tests: ["T-CONT-01"], result: "green" } };
    await writeState({ version: 1, phase: 4, requirements });
    expect((await run("status", "contacts")).stdout).not.toContain("Next step");
  });

  test.each([
    ["an unknown key", 'export default { name: "x", colour: "red" };', "colour"],
    ["an unknown browser", 'export default { name: "x", test: { browsers: ["ie"] } };', "browsers"],
    ["no default export", "export const name = 1;", "expected object"],
    ["a syntax error", "export default {", "not valid"],
  ])("explains a configuration with %s", async (_, text, reason) => {
    await run("init contacts");
    await writeProjectFile("contacts/kydrix.config.ts", text);
    expect(await errorCode("status", "contacts")).toEqual([3, "CONFIG_INVALID"]);
    expect((await run("status", "contacts")).stderr).toContain(reason);
  });
});
