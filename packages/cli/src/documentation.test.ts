import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { readConfirmations, readEvents, readState, type Problem } from "@kydrix/core";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { main } from "./main.js";

const CONTACTS = fileURLToPath(new URL("../../../examples/contacts/docs", import.meta.url));
const REQUIREMENTS = "docs/requirements/REQ-CONT.md";
const ID = "REQ-CONT-01";

let cwd: string;

type Envelope = {
  readonly exitCode: number;
  readonly command: string;
  readonly errors: readonly Problem[];
  readonly nextStep?: string;
};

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

async function edit(file: string, from: string, to: string): Promise<void> {
  const text = await readFile(join(cwd, file), "utf8");
  if (!text.includes(from)) throw new Error(`${file} does not contain: ${from}`);
  await writeFile(join(cwd, file), text.replace(from, to));
}

async function phaseOf(id: string): Promise<number | undefined> {
  const state = await readState(cwd);
  return state.ok ? state.value.requirements[id]?.phase : undefined;
}

const phaseChanges = async (): Promise<unknown[]> =>
  (await readEvents(cwd)).events.flatMap(({ type, data }) =>
    type === "requirement.phase" ? [data] : [],
  );

beforeEach(async () => {
  const parent = await mkdtemp(join(tmpdir(), "kydrix-docs-cli-"));
  cwd = join(parent, "contacts");
  await mkdir(cwd);
  expect((await run("init .")).exitCode).toBe(0);
  await cp(CONTACTS, join(cwd, "docs"), { recursive: true });
});
afterEach(async () => {
  await rm(join(cwd, ".."), { recursive: true, force: true, maxRetries: 10 });
});

describe("docs check", () => {
  test("a new project is not ready, and the errors say what to write", async () => {
    await rm(join(cwd, "docs"), { recursive: true });
    const { exitCode, errors } = await run("docs check");
    expect(exitCode).toBe(1);
    expect(errors.map(({ code }) => code)).toContain("DOCS_MISSING_FILE");
  });

  test("the Contacts documentation passes once it is confirmed", async () => {
    const before = await run("docs check");
    expect(before).toMatchObject({ exitCode: 1, errors: [{ code: "DOCS_NOT_CONFIRMED" }] });
    expect((await run(`confirm ${ID}`)).exitCode).toBe(0);
    expect(await phaseOf(ID)).toBe(1);

    const after = await run("docs check");
    expect(after).toMatchObject({ exitCode: 0, command: "docs check", errors: [] });
    expect(after.nextStep).toBe("kydrix tests check");
    expect(await phaseOf(ID)).toBe(2);
    expect(await phaseChanges()).toEqual([{ from: 1, to: 2, reason: "docs check is green" }]);
    const state = await readState(cwd);
    expect(state).toMatchObject({
      value: { phase: 2, lastGate: { name: "docs check", result: "green" } },
    });
  });

  // The three wrong documents of the gate of this step.
  test.each([
    ["docs/01-lexicon.md", "- type: role", "- type: person", "DOCS_SYNTAX", 77],
    ["docs/02-pages.md", "`/contacts`", "`/contact-us`", "DOCS_PAGE_MISMATCH", 5],
    [REQUIREMENTS, 'button "Send"', 'button "Submit"', "DOCS_UNKNOWN_TERM", 11],
  ])("a wrong %s fails with file and line", async (file, from, to, code, line) => {
    await run(`confirm ${ID}`);
    await edit(file, from, to);
    const { exitCode, errors } = await run("docs check");
    expect(exitCode).toBe(1);
    expect(errors).toContainEqual(expect.objectContaining({ code, file, line }));
    expect(await phaseOf(ID)).toBe(1);
  });

  test("the log tells the story of the gate", async () => {
    await run(`confirm ${ID}`);
    const { events: before } = await readEvents(cwd);
    await run("docs check");
    const { events, problems } = await readEvents(cwd);
    expect(problems).toEqual([]);
    expect(events.slice(before.length).map(({ type }) => type)).toEqual([
      "command.start",
      "gate.start",
      "requirement.phase",
      "gate.end",
      "command.end",
    ]);
  });

  test("a retired requirement leaves the state but its ID stays reserved", async () => {
    await run(`confirm ${ID}`);
    await run("docs check");
    const active = `## REQ-CONT-02 New\n\nAcceptance criteria:\n\n1. The button "Send" is visible.\n`;
    await edit(REQUIREMENTS, "Priority: high", "Status: retired");
    await edit(REQUIREMENTS, `## ${ID}`, `${active}\n## ${ID}`);
    await run("confirm REQ-CONT-02");
    expect((await run("docs check")).errors).toEqual([]);
    expect(await phaseOf(ID)).toBeUndefined();
    expect(await phaseOf("REQ-CONT-02")).toBe(2);

    await writeFile(join(cwd, REQUIREMENTS), active);
    expect((await run("docs check")).errors).toMatchObject([{ code: "DOCS_ID_CHANGED" }]);
  });
});

describe("confirm and reopen", () => {
  beforeEach(async () => {
    await run(`confirm ${ID}`);
    await run("docs check");
  });

  test("a change after the confirmation is found, and confirming it reopens phase 1", async () => {
    await edit(REQUIREMENTS, "is disabled", "is hidden");
    expect((await run("docs check")).errors).toMatchObject([
      { code: "DOCS_CHANGED_AFTER_CONFIRM", file: REQUIREMENTS, line: 3 },
    ]);
    expect((await run(`confirm ${ID}`)).exitCode).toBe(0);
    expect(await phaseOf(ID)).toBe(1);
    expect((await run("docs check")).exitCode).toBe(0);
    expect(await phaseOf(ID)).toBe(2);
  });

  test("confirming the same text again changes nothing", async () => {
    expect((await run(`confirm ${ID}`)).exitCode).toBe(0);
    expect(await phaseOf(ID)).toBe(2);
  });

  test("reopen takes only that requirement back to phase 1", async () => {
    expect((await run(`reopen ${ID}`)).exitCode).toBe(0);
    expect(await phaseOf(ID)).toBe(1);
    expect((await phaseChanges()).at(-1)).toEqual({ from: 2, to: 1, reason: "reopened" });
  });

  test("a new requirement is opened in phase 1, and can be abandoned", async () => {
    expect((await run("reopen REQ-BLOG-01 --new")).exitCode).toBe(0);
    expect(await phaseOf("REQ-BLOG-01")).toBe(1);
    expect((await readState(cwd)).ok).toBe(true);
    expect((await run("docs check")).errors).toEqual([]);
    expect(await phaseOf("REQ-BLOG-01")).toBeUndefined();
    expect(await phaseOf(ID)).toBe(2);
  });

  test.each([ID, "REQ-1", ""])("`reopen %s --new` is a usage error", async (id) => {
    const { exitCode, errors } = await run(`reopen ${id} --new`);
    expect(exitCode).toBe(3);
    expect(errors).toMatchObject([{ code: "USAGE_INVALID" }]);
  });

  test.each(["confirm", "confirm REQ-CONT-09", "reopen", "reopen REQ-CONT-09"])(
    "`kydrix %s` explains that the requirement does not exist",
    async (args) => {
      const { exitCode, errors } = await run(args);
      expect(exitCode).toBe(3);
      expect(errors).toMatchObject([{ code: "DOCS_UNKNOWN_REQUIREMENT" }]);
      expect((await readConfirmations(cwd)).ok).toBe(true);
    },
  );
});
