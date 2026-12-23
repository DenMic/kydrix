import { execFile } from "node:child_process";
import { appendFile, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, expect, test } from "vitest";
import { appendEvent, formatTimestamp, readEvents, readRecentEvents } from "./event-log.js";
import { timestampSchema } from "./identifiers.js";
import type { EventInput } from "./event-schema.js";

const EVENT: EventInput = { type: "build.start", run: "r_1", source: "cli", data: {} };
let projectDir: string;

beforeEach(async () => {
  projectDir = await mkdtemp(join(tmpdir(), "kydrix-events-"));
});
afterEach(async () => {
  await rm(projectDir, { recursive: true, force: true, maxRetries: 10 });
});

const logPath = (name = "events.log"): string => join(projectDir, ".kydrix", name);

test("numbers the events and uses the injected time", async () => {
  const now = (): Date => new Date("2026-12-19T08:14:03.218Z");
  await appendEvent(projectDir, EVENT, { now });
  await appendEvent(projectDir, EVENT, { now });
  const { events, problems } = await readEvents(projectDir);
  expect(problems).toEqual([]);
  expect(events.map(({ seq }) => seq)).toEqual([1, 2]);
  expect(new Date(events[0]?.ts ?? "")).toEqual(now());
});

test("writes times with the local offset", () => {
  const date = new Date("2026-07-01T10:00:00.005Z");
  expect(timestampSchema.safeParse(formatTimestamp(date)).success).toBe(true);
  expect(new Date(formatTimestamp(date))).toEqual(date);
});

test("an event that is too large is refused and not written", async () => {
  const data = { agent: "x".repeat(5000) };
  const result = await appendEvent(projectDir, { ...EVENT, type: "agent.stop", data });
  expect(result).toMatchObject({ problem: { code: "EVENT_TOO_LARGE" } });
  expect((await readEvents(projectDir)).events).toEqual([]);
});

test("continues after a line left incomplete by a crash", async () => {
  await appendEvent(projectDir, EVENT);
  await appendFile(logPath(), '{"v":1,"seq":2,"ty');
  await appendEvent(projectDir, EVENT);
  const { events, problems } = await readEvents(projectDir);
  expect(events.map(({ seq }) => seq)).toEqual([1, 2]);
  expect(problems).toMatchObject([{ code: "EVENT_INVALID", line: 2 }]);
});

test("rotation keeps three files and the numbering continues", async () => {
  for (let round = 0; round < 5; round += 1) {
    await appendEvent(projectDir, EVENT, { maxFileBytes: 1 });
  }
  const names = ["events.1.log", "events.2.log", "events.log"];
  expect((await readdir(join(projectDir, ".kydrix"))).toSorted()).toEqual(names);
  const texts = await Promise.all(names.map((name) => readFile(logPath(name), "utf8")));
  expect(texts.map((text) => (JSON.parse(text) as { seq: number }).seq)).toEqual([4, 3, 5]);
});

test("processes that write together never lose, repeat or mix events", async () => {
  const [processes, eventsEach] = [4, 25];
  const script = `
    const { appendEvent } = await import(process.argv[1]);
    for (let i = 0; i < ${String(eventsEach)}; i += 1) {
      await appendEvent(process.argv[2], ${JSON.stringify(EVENT)});
    }`;
  const core = new URL("../dist/index.js", import.meta.url).href;
  const args = ["--input-type=module", "-e", script, core, projectDir];
  await Promise.all(
    Array.from({ length: processes }, () => promisify(execFile)(process.execPath, args)),
  );
  const { events, problems } = await readEvents(projectDir);
  expect(problems).toEqual([]);
  const expected = Array.from({ length: processes * eventsEach }, (_, index) => index + 1);
  expect(events.map(({ seq }) => seq)).toEqual(expected);
}, 30_000);

test("the recent events are the last ones, without a line cut in half", async () => {
  for (let round = 0; round < 5; round += 1) await appendEvent(projectDir, EVENT);
  const lineLength = (await readFile(logPath())).length / 5;
  const recent = await readRecentEvents(projectDir, Math.floor(lineLength * 2.5));
  expect(recent.events.map(({ seq }) => seq)).toEqual([4, 5]);
  expect(recent.damagedLines).toBe(0);
});

test("the recent events count the damaged lines and wait for an incomplete one", async () => {
  expect(await readRecentEvents(projectDir)).toEqual({ events: [], damagedLines: 0 });
  await appendEvent(projectDir, EVENT);
  await appendFile(logPath(), 'damaged\n{"v":1,"seq":2,"ty');
  const { events, damagedLines } = await readRecentEvents(projectDir);
  expect(events).toHaveLength(1);
  expect(damagedLines).toBe(1);
});
