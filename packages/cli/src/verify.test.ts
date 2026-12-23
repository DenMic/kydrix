import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { projectFiles, readEvents, reportSchema, type Problem } from "@kydrix/core";
import { afterEach, beforeEach, expect, test } from "vitest";
import { main } from "./main.js";

// The runs in a browser are in e2e/verify.spec.ts. Here are the cases that stop before it.
const CONTACTS = fileURLToPath(new URL("../../../examples/contacts", import.meta.url));
const ID = "REQ-CONT-01";

let cwd: string;

async function run(args: string): Promise<{ exitCode: number; errors: readonly Problem[] }> {
  const { stdout } = await main([...args.split(" "), "--json"], {
    cwd,
    now: () => new Date("2026-12-20T10:00:00Z"),
    newRunId: () => "r_test",
    readInput: () => Promise.resolve(""),
    print: () => undefined,
  });
  return JSON.parse(stdout) as { exitCode: number; errors: readonly Problem[] };
}

beforeEach(async () => {
  cwd = join(await mkdtemp(join(tmpdir(), "kydrix-verify-cli-")), "contacts");
  await mkdir(cwd);
  expect(await run("init .")).toMatchObject({ exitCode: 0 });
  for (const folder of ["docs", "tests"]) {
    await cp(join(CONTACTS, folder), join(cwd, folder), { recursive: true });
  }
});
afterEach(async () => {
  await rm(join(cwd, ".."), { recursive: true, force: true, maxRetries: 10 });
});

async function reachPhase3(): Promise<void> {
  const confirmations = ["01", "02", "03"].map((number) => `confirm T-CONT-${number}`);
  for (const command of [`confirm ${ID}`, "docs check", ...confirmations, "tests check"]) {
    expect(await run(command)).toMatchObject({ exitCode: 0 });
  }
}

test("verify needs a requirement in phase 3", async () => {
  const blocked = { exitCode: 2, errors: [{ code: "PHASE_NOT_REACHED" }] };
  expect(await run("verify")).toMatchObject(blocked);
  await reachPhase3();
  expect(await run("verify --req REQ-CONT-09")).toMatchObject(blocked);
});

test("an invalid test stops the run and is the only one with a result", async () => {
  await reachPhase3();
  const file = join(cwd, "tests", "lexical", "contacts.tdl");
  const text = await readFile(file, "utf8");
  await writeFile(file, text.replace('"mario@" in the field', '"mario" in the field'));
  expect(await run("verify")).toMatchObject({
    exitCode: 1,
    nextStep: "kydrix tests check",
    errors: [{ code: "TDL_CHANGED_AFTER_CONFIRM" }],
    state: { requirements: { [ID]: { phase: 3, result: "invalid" } } },
  });
  const report = reportSchema.parse(
    JSON.parse(await readFile(projectFiles(cwd).reportData, "utf8")),
  );
  expect(report.tests).toMatchObject([{ id: "T-CONT-02", result: "invalid", runs: [] }]);
  expect(report.requirements[0]?.criteria.map(({ result }) => result)).toEqual([
    undefined,
    "invalid",
    undefined,
  ]);
});

test("an app that does not build has no results", async () => {
  await reachPhase3();
  // The project created by init has no page yet.
  expect(await run("verify")).toMatchObject({
    exitCode: 1,
    nextStep: "kydrix build",
    errors: [{ code: "BUILD_MISSING_PAGE" }],
  });
  expect(await run("report")).toMatchObject({
    exitCode: 3,
    errors: [{ code: "RUN_REPORT_MISSING" }],
  });
  const { events } = await readEvents(cwd);
  expect(events.slice(-3).map(({ type }) => type)).toEqual([
    "build.end",
    "gate.end",
    "command.end",
  ]);
});
