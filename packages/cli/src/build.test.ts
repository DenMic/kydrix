import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readEvents, type Problem } from "@kydrix/core";
import { afterEach, beforeEach, expect, test } from "vitest";
import { main } from "./main.js";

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
  cwd = join(await mkdtemp(join(tmpdir(), "kydrix-build-cli-")), "site");
  await mkdir(cwd);
  await run("init .");
});
afterEach(async () => {
  await rm(join(cwd, ".."), { recursive: true, force: true, maxRetries: 10 });
});

test("build stops at the first errors in the source and records the result", async () => {
  await mkdir(join(cwd, "app", "components"), { recursive: true });
  await writeFile(join(cwd, "app", "components", "menu.tsx"), "export const menu = 1;\n");
  expect(await run("build")).toMatchObject({
    exitCode: 1,
    errors: [{ code: "BUILD_MISSING_IMPLEMENTS", file: "app/components/menu.tsx" }],
  });
  const { events } = await readEvents(cwd);
  expect(events.slice(-4).map(({ type }) => type)).toEqual([
    "command.start",
    "build.start",
    "build.end",
    "command.end",
  ]);
});
