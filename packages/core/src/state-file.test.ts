import { spawnSync } from "node:child_process";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { lockProject, readState, type ProjectLock } from "./state-file.js";
import type { State } from "./state-schema.js";

const STATE: State = {
  version: 1,
  phase: 2,
  requirements: { "REQ-CONT-01": { phase: 2, tests: ["T-CONT-01"] } },
};
let projectDir: string;

beforeEach(async () => {
  projectDir = await mkdtemp(join(tmpdir(), "kydrix-state-"));
});
afterEach(async () => {
  await rm(projectDir, { recursive: true, force: true, maxRetries: 10 });
});

async function lockOrThrow(): Promise<ProjectLock> {
  const lock = await lockProject(projectDir);
  if (!lock.ok) throw new Error(lock.problem.message);
  return lock.value;
}

test("reads back the state it wrote and leaves no temporary file", async () => {
  const lock = await lockOrThrow();
  await lock.writeState(STATE);
  await lock.release();
  expect(await readState(projectDir)).toEqual({ ok: true, value: STATE });
  expect(await readdir(join(projectDir, ".kydrix"))).toEqual(["state.json"]);
});

test("refuses to write an invalid state and keeps the previous one", async () => {
  const lock = await lockOrThrow();
  await lock.writeState(STATE);
  await expect(lock.writeState({ ...STATE, phase: 4 })).rejects.toThrow("lowest phase");
  await lock.release();
  expect(await readState(projectDir)).toEqual({ ok: true, value: STATE });
});

test("explains that the folder is not a project", async () => {
  expect(await readState(projectDir)).toMatchObject({ problem: { code: "STATE_NOT_FOUND" } });
});

test("explains which field of the state is wrong", async () => {
  await (await lockOrThrow()).release();
  await writeFile(join(projectDir, ".kydrix", "state.json"), '{"version":1,"phase":9}');
  const result = await readState(projectDir);
  expect(result).toMatchObject({ problem: { code: "STATE_INVALID" } });
  expect(!result.ok && result.problem.message).toContain("phase");
});

test("a second command is refused until the first releases the lock", async () => {
  const lock = await lockOrThrow();
  expect(await lockProject(projectDir)).toMatchObject({ problem: { code: "STATE_LOCKED" } });
  await lock.release();
  await (await lockOrThrow()).release();
});

test("the lock of a dead process is replaced", async () => {
  await (await lockOrThrow()).release();
  const { pid } = spawnSync(process.execPath, ["-e", ""]);
  await writeFile(join(projectDir, ".kydrix", "lock"), String(pid));
  await (await lockOrThrow()).release();
});

test("readers never see a half-written state", async () => {
  const lock = await lockOrThrow();
  await lock.writeState(STATE);
  for (let round = 0; round < 50; round += 1) {
    const writing = lock.writeState(STATE);
    expect((await readState(projectDir)).ok).toBe(true);
    await writing;
  }
  await lock.release();
});
