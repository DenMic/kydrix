import { eventSchema, stateSchema, type KydrixEvent, type Report } from "@kydrix/core";
import { describe, expect, test } from "vitest";
import type { BoardRequirement } from "./board.js";
import { toBoard, type BoardInput, type LexicalTest } from "./to-board.js";

const ID = "REQ-CONT-01";
const NOW = new Date("2026-12-23T10:00:00Z");
const hash = (letter: string): string => letter.repeat(64);

const written = {
  id: ID,
  title: "Sending a message",
  priority: "medium",
  story: [{ text: "As a visitor", number: 2 }],
  criteria: [[{ text: "  A valid message is saved", number: 4 }]],
  isRetired: false,
  hash: hash("a"),
  file: "docs/requirements/REQ-CONT.md",
  line: 1,
} as const;

const lexicalTest: LexicalTest = {
  id: "T-CONT-01",
  title: "Sending",
  file: "tests/lexical/contacts.tdl",
  line: 1,
  hash: hash("b"),
  covers: [{ requirement: ID }],
  steps: [{ text: 'I open the page "Contacts"' }, { text: 'I see the text "Thanks"' }],
};

const at = "2026-12-23T10:00:00.000+01:00";
const confirmations: BoardInput["confirmations"] = {
  version: 1,
  requirements: { [ID]: { hash: written.hash, at } },
  tests: { "T-CONT-01": { hash: lexicalTest.hash, at } },
};
const nothingConfirmed = { version: 1, requirements: {}, tests: {} } as const;

type Fields = Omit<Partial<BoardInput>, "state"> & {
  readonly phase?: 1 | 2 | 3 | 4;
  readonly result?: "green" | "red" | "flaky";
  readonly gate?: { readonly name: "docs check" | "tests check"; readonly result: "red" | "green" };
};

function input({ phase = 1, result, gate, ...fields }: Fields = {}): BoardInput {
  const requirement = { phase, tests: [], ...(result === undefined ? {} : { result }) };
  return {
    project: "contacts",
    state: stateSchema.parse({
      version: 1,
      phase,
      requirements: { [ID]: requirement },
      ...(gate === undefined ? {} : { lastGate: { ...gate, at } }),
    }),
    docs: { terms: [], pages: [], requirements: [written], problems: [] },
    confirmations,
    tests: [lexicalTest],
    report: undefined,
    events: [],
    damagedLines: 0,
    current: ID,
    now: NOW,
    ...fields,
  };
}

function only(fields: Fields): BoardRequirement {
  const [requirement] = toBoard(input(fields)).requirements;
  if (requirement === undefined) throw new Error("The board has no requirement.");
  return requirement;
}

let seq = 0;
function event(fields: object, minutesAgo = 0): KydrixEvent {
  seq += 1;
  const ts = new Date(NOW.getTime() - minutesAgo * 60_000).toISOString();
  return eventSchema.parse({ v: 1, seq, ts, run: "r_1", source: "cli", ...fields });
}

describe("the color of a requirement", () => {
  const noDocs = { terms: [], pages: [], requirements: [], problems: [] };
  test.each<[string, Fields, string, string | undefined]>([
    ["not written", { docs: noDocs }, "grey", "/kydrix-new-requirement"],
    ["to read", { confirmations: nothingConfirmed }, "yellow", `npx kydrix confirm ${ID}`],
    ["confirmed", {}, "yellow", "npx kydrix docs check"],
    ["stopped by its gate", { gate: { name: "docs check", result: "red" } }, "red", undefined],
    ["without tests", { phase: 2, tests: [] }, "yellow", "/kydrix-next"],
    [
      "with tests to read",
      { phase: 2, confirmations: { ...confirmations, tests: {} } },
      "yellow",
      "npx kydrix confirm T-CONT-01",
    ],
    ["with confirmed tests", { phase: 2 }, "yellow", "npx kydrix tests check"],
    ["to develop", { phase: 3 }, "yellow", "/kydrix-next"],
    ["with a red test", { phase: 3, result: "red" }, "red", "/kydrix-fix"],
    ["with an unstable test", { phase: 3, result: "flaky" }, "yellow", "/kydrix-fix"],
    ["verified", { phase: 4, result: "green" }, "green", undefined],
    [
      "changed after it was verified",
      { phase: 4, result: "green", tests: [{ ...lexicalTest, hash: hash("c") }] },
      "yellow",
      "npx kydrix confirm T-CONT-01",
    ],
  ])("%s", (_, fields, status, command) => {
    const requirement = only(fields);
    expect(requirement.status).toBe(status);
    if (command !== undefined) expect(requirement.action?.command).toBe(command);
  });

  test("a red gate of another phase does not count", () => {
    expect(only({ gate: { name: "tests check", result: "red" } }).status).toBe("yellow");
  });
});

test("in development the gate can always be tried, because the code could be ready", () => {
  expect(only({ phase: 3 }).action?.args).toEqual(["verify"]);
  expect(only({ phase: 3, result: "red" }).action?.args).toEqual(["verify"]);
});

test("a phase has the worst color of its requirements, or grey without any", () => {
  const { phases } = toBoard(input({ phase: 3, result: "red" }));
  expect(phases.map(({ status }) => status)).toEqual(["grey", "grey", "red", "grey"]);
});

test("a requirement written but unknown to the state starts in phase 1", () => {
  const empty = stateSchema.parse({ version: 1, phase: 1, requirements: {} });
  const board = toBoard({ ...input(), state: empty, current: undefined });
  expect(board.requirements).toMatchObject([{ id: ID, phase: 1, title: "Sending a message" }]);
  expect(board.current).toBe(ID);
});

test("a retired requirement is not on the board", () => {
  const docs = { ...input().docs, requirements: [{ ...written, isRetired: true }] };
  const empty = stateSchema.parse({ version: 1, phase: 1, requirements: {} });
  expect(toBoard({ ...input({ docs }), state: empty }).requirements).toEqual([]);
});

test("a red test shows the sentence that failed and what the page had instead", () => {
  const failure = { step: 2, message: "The text is not there.", found: "An empty page" };
  const steps = lexicalTest.steps.map(({ text }, index) => {
    const result = index === 1 ? ("red" as const) : ("green" as const);
    return { index: index + 1, text, line: index + 2, result, durationMs: 5 };
  });
  const run = { browser: "chromium", result: "red" as const, attempts: 1, steps, failure };
  const { id, title, file, line } = lexicalTest;
  const covers = [{ requirement: ID, criterion: 1 }];
  const reported = { id, title, file, line, covers, result: "red" as const, runs: [run] };
  const report: Report = { version: 1, at, durationMs: 9, tests: [reported], requirements: [] };
  expect(only({ phase: 3, result: "red", report }).tests).toMatchObject([
    {
      result: "red",
      steps: [{ result: "green" }, { result: "red" }],
      failure: { browser: "chromium", message: "The text is not there.", found: "An empty page" },
    },
  ]);
});

describe("work in progress", () => {
  const edit = { type: "agent.edit", req: ID, data: { file: "app/a.ts", tool: "Edit" } };
  const stop = { type: "agent.stop", data: { agent: "main" } };
  const start = { type: "gate.start", data: { gate: "verify" } };
  const end = { type: "gate.end", data: { gate: "verify", result: "green", errors: 0 } };

  test("the agent works on the requirement of its last edit, until it stops", () => {
    expect(only({ events: [event(edit)] }).isAgentWorking).toBe(true);
    expect(only({ events: [event(edit), event(stop)] }).isAgentWorking).toBe(false);
  });

  test("an agent that has been silent for long is not working", () => {
    expect(only({ events: [event(edit, 11)] }).isAgentWorking).toBe(false);
  });

  test("a gate runs from its start to its end", () => {
    const running = (events: KydrixEvent[]): boolean[] =>
      toBoard(input({ events })).phases.map(({ isRunning }) => isRunning);
    expect(running([event(start)])).toEqual([false, false, true, false]);
    expect(running([event(start), event(end)])).not.toContain(true);
    expect(running([event(start, 11)])).not.toContain(true);
  });
});

test("the history has the most recent first, without the noise", () => {
  const events = [
    event({ type: "command.start", data: { command: "reopen", args: [ID] } }),
    event({
      type: "requirement.phase",
      req: ID,
      data: { from: 4, to: 1, reason: "reopened" },
    }),
    event({
      type: "test.end",
      test: "T-CONT-01",
      data: { browser: "chromium", attempt: 1, result: "red" },
    }),
  ];
  expect(toBoard(input({ events })).history).toMatchObject([
    { text: "T-CONT-01 is red in chromium", status: "red", requirements: [ID] },
    { text: "REQ-CONT-01 moved to Documentation: reopened", requirements: [ID] },
  ]);
});
