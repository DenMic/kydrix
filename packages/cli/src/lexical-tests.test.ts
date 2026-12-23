import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { readEvents, readState, type Problem, type RequirementState } from "@kydrix/core";
import { afterEach, beforeEach, expect, test } from "vitest";
import { main } from "./main.js";

const CONTACTS = fileURLToPath(new URL("../../../examples/contacts", import.meta.url));
const TESTS = "tests/lexical/contacts.tdl";
const ID = "REQ-CONT-01";
const ALL = ["T-CONT-01", "T-CONT-02", "T-CONT-03"];

let cwd: string;

type Envelope = { readonly exitCode: number; readonly errors: readonly Problem[] };

async function run(args: string): Promise<Envelope> {
  const { stdout } = await main([...args.split(" "), "--json"], {
    cwd,
    now: () => new Date("2026-12-20T10:00:00Z"),
    newRunId: () => "r_test",
    readInput: () => Promise.resolve(""),
    print: () => undefined,
  });
  return JSON.parse(stdout) as Envelope;
}

async function runAll(...commands: string[]): Promise<void> {
  for (const command of commands) expect(await run(command)).toMatchObject({ exitCode: 0 });
}

const confirmTests = (): Promise<void> => runAll(...ALL.map((id) => `confirm ${id}`));
const codes = async (args: string): Promise<string[]> =>
  (await run(args)).errors.map(({ code }) => code);

async function edit(file: string, from: string, to: string): Promise<void> {
  const text = (await readFile(join(cwd, file), "utf8")).replaceAll("\r\n", "\n");
  if (!text.includes(from)) throw new Error(`${file} does not contain: ${from}`);
  await writeFile(join(cwd, file), text.replace(from, to));
}

async function requirement(): Promise<RequirementState | undefined> {
  const state = await readState(cwd);
  return state.ok ? state.value.requirements[ID] : undefined;
}

beforeEach(async () => {
  cwd = join(await mkdtemp(join(tmpdir(), "kydrix-tests-cli-")), "contacts");
  await mkdir(cwd);
  await runAll("init .");
  for (const folder of ["docs", "tests"]) {
    await cp(join(CONTACTS, folder), join(cwd, folder), { recursive: true });
  }
});
afterEach(async () => {
  await rm(join(cwd, ".."), { recursive: true, force: true, maxRetries: 10 });
});

test("tests check needs the documentation first", async () => {
  expect(await run("tests check")).toMatchObject({
    exitCode: 2,
    errors: [{ code: "PHASE_NOT_REACHED" }],
  });
});

test("the Contacts tests are valid, confirmed and red", async () => {
  await runAll(`confirm ${ID}`, "docs check");
  const before = await run("tests check");
  expect(before.exitCode).toBe(1);
  expect(before.errors.map(({ code }) => code)).toEqual(ALL.map(() => "TDL_NOT_CONFIRMED"));
  expect(await requirement()).toEqual({ phase: 2, tests: [] });

  await confirmTests();
  await runAll("tests check");
  expect(await requirement()).toEqual({ phase: 3, tests: ALL, result: "red" });
  const { events, problems } = await readEvents(cwd);
  expect(problems).toEqual([]);
  expect(events.slice(-5).map(({ type }) => type)).toEqual([
    "command.start",
    "gate.start",
    "requirement.phase",
    "gate.end",
    "command.end",
  ]);
});

test("a test is not called red when the app already has what it uses", async () => {
  const names = ["Contacts", "Name", "Email", "Message", "Send"];
  await mkdir(join(cwd, "app"), { recursive: true });
  await writeFile(join(cwd, "app", "page.tsx"), `export const names = ${JSON.stringify(names)};`);
  await runAll(`confirm ${ID}`, "docs check");
  await confirmTests();
  await runAll("tests check");
  expect(await requirement()).toEqual({ phase: 3, tests: ALL });
});

test("one command confirms many tests, and stops at the first that is not valid", async () => {
  await runAll(`confirm ${ID}`, "docs check", "confirm T-CONT-01 T-CONT-02");
  const errors = (await run("tests check")).errors.map(({ message }) => message);
  expect(errors).toEqual([expect.stringContaining("T-CONT-03")]);
  expect(await codes("confirm T-CONT-09 T-CONT-03")).toEqual(["TDL_UNKNOWN_TEST"]);
  expect(await codes("tests check")).toEqual(["TDL_NOT_CONFIRMED"]);
  await runAll("confirm T-CONT-03", "tests check");
});

test("a wrong test cannot be confirmed", async () => {
  await edit(TESTS, "I press the button", "I squeeze the button");
  expect(await codes("confirm T-CONT-01")).toEqual(["TDL_UNKNOWN_VERB"]);
  expect(await codes("confirm T-CONT-09")).toEqual(["TDL_UNKNOWN_TEST"]);
});

test("a change in the documentation stops the tests, not the other way round", async () => {
  await runAll(`confirm ${ID}`, "docs check");
  await confirmTests();
  await edit("docs/requirements/REQ-CONT.md", "is disabled", "is hidden");
  expect(await codes("tests check")).toEqual(["DOCS_CHANGED_AFTER_CONFIRM"]);

  // The person read those tests against the old text, so they must read them again.
  await runAll("reopen REQ-CONT-01", `confirm ${ID}`, "docs check");
  expect((await run("tests check")).exitCode).toBe(0);
});

test("tests already linked to a requirement are confirmed again when its text changes", async () => {
  await runAll(`confirm ${ID}`, "docs check");
  await confirmTests();
  await runAll("tests check");
  await edit("docs/requirements/REQ-CONT.md", "is disabled", "is hidden");
  await runAll(`confirm ${ID}`, "docs check");
  expect(await codes("tests check")).toEqual(ALL.map(() => "TDL_NOT_CONFIRMED"));
});

test("a changed or removed test must be confirmed, and takes its requirement back", async () => {
  await runAll(`confirm ${ID}`, "docs check");
  await confirmTests();
  await runAll("tests check");

  await edit(TESTS, "mario@example.com", "anna@example.com");
  expect(await codes("tests check")).toEqual(["TDL_CHANGED_AFTER_CONFIRM"]);
  expect((await requirement())?.phase).toBe(3);
  await runAll("confirm T-CONT-01");
  expect((await requirement())?.phase).toBe(2);
  await runAll("tests check");

  const text = await readFile(join(cwd, TESTS), "utf8");
  await writeFile(join(cwd, TESTS), text.slice(0, text.indexOf("TEST T-CONT-03")));
  expect(await codes("tests check")).toEqual(["TDL_UNCOVERED_CRITERION", "TDL_TEST_REMOVED"]);
  await runAll("confirm T-CONT-03");
  expect((await requirement())?.phase).toBe(2);
  expect(await codes("tests check")).toEqual(["TDL_UNCOVERED_CRITERION"]);
});
