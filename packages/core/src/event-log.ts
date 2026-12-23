import { appendFile, mkdir, open, readFile, rename, rm } from "node:fs/promises";
import { eventSchema, EVENT_VERSION, type EventInput, type KydrixEvent } from "./event-schema.js";
import { acquireFileLock } from "./file-lock.js";
import { ifExists, retryTransient } from "./file-system.js";
import { projectFiles } from "./project-files.js";
import { fail, ok, parseJson, type Problem, type Result } from "./result.js";

const EVENTS_FILE = ".kydrix/events.log";
const MAX_LINE_BYTES = 4096;
const DEFAULT_MAX_FILE_BYTES = 10 * 1024 * 1024;
const LOCK_WAIT_MS = 10_000;

export type EventLogOptions = {
  readonly now?: () => Date;
  readonly maxFileBytes?: number;
};

export type EventLogContent = {
  readonly events: readonly KydrixEvent[];
  readonly problems: readonly Problem[];
};

function rotatedPath(path: string, age: number): string {
  return path.replace(/\.log$/, `.${String(age)}.log`);
}

/** Formats a date as local time with its offset, as in 2026-12-19T09:14:03.218+01:00. */
export function formatTimestamp(date: Date): string {
  const offset = -date.getTimezoneOffset();
  const local = new Date(date.getTime() + offset * 60_000).toISOString().slice(0, -1);
  const pad = (value: number): string => String(Math.floor(value)).padStart(2, "0");
  return `${local}${offset < 0 ? "-" : "+"}${pad(Math.abs(offset) / 60)}:${pad(Math.abs(offset) % 60)}`;
}

/** Checks one line of the log. */
export function parseEventLine(line: string, lineNumber: number): Result<KydrixEvent> {
  const parsed = parseJson(line, eventSchema);
  if (parsed.ok) return ok(parsed.value);
  return fail({
    code: "EVENT_INVALID",
    file: EVENTS_FILE,
    line: lineNumber,
    message: `The event is not valid: ${parsed.reason}.`,
    hint: "Only the CLI writes this file. The line is ignored; the state is not affected.",
  });
}

type Tail = { readonly lastSeq: number; readonly endsWithNewline: boolean; readonly size: number };

/** Reads only the end of the file: every line is short, so the last valid event is there. */
async function readTail(path: string): Promise<Tail | undefined> {
  const file = await ifExists(retryTransient(() => open(path, "r")));
  if (file === undefined) return undefined;
  try {
    const { size } = await file.stat();
    const length = Math.min(size, MAX_LINE_BYTES * 3);
    const buffer = Buffer.alloc(length);
    await file.read(buffer, 0, length, size - length);
    const text = buffer.toString("utf8");
    const last = text
      .split("\n")
      .toReversed()
      .map((line) => parseJson(line, eventSchema))
      .find((parsed) => parsed.ok);
    return {
      lastSeq: last?.value.seq ?? 0,
      endsWithNewline: size === 0 || text.endsWith("\n"),
      size,
    };
  } finally {
    await file.close();
  }
}

async function rotate(path: string): Promise<void> {
  const [first, second] = [rotatedPath(path, 1), rotatedPath(path, 2)];
  await rm(second, { force: true });
  await ifExists(retryTransient(() => rename(first, second)));
  await retryTransient(() => rename(path, first));
}

function serialize(event: KydrixEvent): Result<string> {
  const line = `${JSON.stringify(eventSchema.parse(event))}\n`;
  if (Buffer.byteLength(line) <= MAX_LINE_BYTES) return ok(line);
  return fail({
    code: "EVENT_TOO_LARGE",
    file: EVENTS_FILE,
    message: `The ${event.type} event is longer than ${String(MAX_LINE_BYTES)} bytes.`,
    hint: "Write the long text in the report and put only its path in the event.",
  });
}

/**
 * Adds one event to the log and gives it the next sequence number. Commands and hooks can call it
 * at the same time: they take turns through a short lock, separate from the project lock.
 */
export async function appendEvent(
  projectDir: string,
  input: EventInput,
  options: EventLogOptions = {},
): Promise<Result<KydrixEvent>> {
  const { now = () => new Date(), maxFileBytes = DEFAULT_MAX_FILE_BYTES } = options;
  const files = projectFiles(projectDir);
  await mkdir(files.directory, { recursive: true });
  const lock = await acquireFileLock(files.eventsLock, LOCK_WAIT_MS);
  if (lock === undefined) throw new Error("The event log stayed locked for too long.");
  try {
    const tail = await readTail(files.events);
    const previous = tail ?? (await readTail(rotatedPath(files.events, 1)));
    const seq = (previous?.lastSeq ?? 0) + 1;
    const event = { v: EVENT_VERSION, seq, ts: formatTimestamp(now()), ...input } as KydrixEvent;
    const line = serialize(event);
    if (!line.ok) return line;
    if (tail !== undefined && tail.size >= maxFileBytes) await rotate(files.events);
    // After a crash the file can end with half a line: start a new one to keep this event readable.
    else if (tail?.endsWithNewline === false) await appendFile(files.events, "\n");
    await appendFile(files.events, line.value);
    return ok(event);
  } finally {
    await lock.release();
  }
}

/** Reads the current log. Damaged lines are reported, not fatal. */
export async function readEvents(projectDir: string): Promise<EventLogContent> {
  const path = projectFiles(projectDir).events;
  const text = (await ifExists(retryTransient(() => readFile(path, "utf8")))) ?? "";
  const results = text
    .split("\n")
    .map((line, index) => ({ line, number: index + 1 }))
    .filter(({ line }) => line !== "")
    .map(({ line, number }) => parseEventLine(line, number));
  return {
    events: results.flatMap((result) => (result.ok ? [result.value] : [])),
    problems: results.flatMap((result) => (result.ok ? [] : [result.problem])),
  };
}

export type RecentEvents = {
  /** The oldest first. */
  readonly events: readonly KydrixEvent[];
  readonly damagedLines: number;
};

const RECENT_BYTES = 512 * 1024;

/** Reads only the end of the log, for programs that read it again at every change. */
export async function readRecentEvents(
  projectDir: string,
  maxBytes: number = RECENT_BYTES,
): Promise<RecentEvents> {
  const path = projectFiles(projectDir).events;
  const file = await ifExists(retryTransient(() => open(path, "r")));
  if (file === undefined) return { events: [], damagedLines: 0 };
  try {
    const { size } = await file.stat();
    const length = Math.min(size, maxBytes);
    const buffer = Buffer.alloc(length);
    await file.read(buffer, 0, length, size - length);
    const lines = buffer.toString("utf8").split("\n");
    // The first line can be cut in half, and the last one can still be on its way.
    const complete = lines.slice(length < size ? 1 : 0, -1).filter((line) => line !== "");
    const parsed = complete.map((line) => parseJson(line, eventSchema));
    const events = parsed.flatMap((result) => (result.ok ? [result.value] : []));
    return { events, damagedLines: parsed.length - events.length };
  } finally {
    await file.close();
  }
}
