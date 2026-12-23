import {
  blockText,
  type Confirmations,
  type Docs,
  type GateName,
  type KydrixEvent,
  type Phase,
  type Report,
  type RequirementState,
  type State,
} from "@kydrix/core";
import type {
  Board,
  BoardPhase,
  BoardRequirement,
  BoardTest,
  HistoryEntry,
  Status,
} from "./board.js";
import { describeEvent } from "./describe-event.js";
import { judgeRequirement } from "./judge-requirement.js";

/** A lexical test as the parser of the .tdl files gives it. */
export type LexicalTest = {
  readonly id: string;
  readonly title: string;
  readonly file: string;
  readonly line: number;
  readonly hash: string;
  readonly covers: readonly { readonly requirement: string }[];
  readonly steps: readonly { readonly text: string }[];
};

export type BoardInput = {
  readonly project: string;
  readonly state: State;
  readonly docs: Docs;
  readonly confirmations: Confirmations;
  readonly tests: readonly LexicalTest[];
  readonly report: Report | undefined;
  /** The oldest first. */
  readonly events: readonly KydrixEvent[];
  readonly damagedLines: number;
  readonly current: string | undefined;
  readonly now: Date;
};

const PHASES: readonly Phase[] = [1, 2, 3, 4];
const MAX_HISTORY = 200;
/** After this time without news, an agent or a gate was interrupted without saying so. */
const SILENCE_MS = 10 * 60_000;

const GATE_PHASES: Readonly<Record<GateName, Phase>> = {
  "docs check": 1,
  "tests check": 2,
  build: 3,
  verify: 3,
};

function toTest(test: LexicalTest, { confirmations, report }: BoardInput): BoardTest {
  const { id, title, file, line, hash } = test;
  const isConfirmed = confirmations.tests[id]?.hash === hash;
  const reported = report?.tests.find((candidate) => candidate.id === id);
  const run = reported?.runs.find(({ result }) => result === reported.result);
  const steps = test.steps.map(({ text }, index) => {
    const ran = run?.steps.find((step) => step.index === index + 1 && step.text === text);
    return ran === undefined ? { text } : { text, result: ran.result };
  });
  const base = { id, title, file, line, isConfirmed, steps };
  if (reported === undefined) return base;
  if (run?.failure === undefined) return { ...base, result: reported.result };
  const { message, found, screenshot } = run.failure;
  const failure = {
    browser: run.browser,
    message,
    found,
    ...(screenshot === undefined ? {} : { screenshot }),
  };
  return { ...base, result: reported.result, failure };
}

const isRecent = ({ ts }: KydrixEvent, now: Date): boolean =>
  now.getTime() - Date.parse(ts) < SILENCE_MS;

/** The requirement the agent is changing: the one of its last edit, until it stops. */
function requirementInProgress({ events, now }: BoardInput): string | undefined {
  const last = events.findLast(({ type }) => type === "agent.edit" || type === "agent.stop");
  return last?.type === "agent.edit" && isRecent(last, now) ? last.req : undefined;
}

function runningGate({ events, now }: BoardInput): GateName | undefined {
  const start = events.findLast((event) => event.type === "gate.start");
  if (start === undefined || !isRecent(start, now)) return undefined;
  const hasEnded = events.some(
    ({ type, run, seq }) =>
      run === start.run && seq > start.seq && (type === "gate.end" || type === "command.end"),
  );
  return hasEnded ? undefined : start.data.gate;
}

function toRequirement(id: string, input: BoardInput): BoardRequirement {
  const { state, docs, confirmations } = input;
  const own: RequirementState = state.requirements[id] ?? { phase: 1, tests: [] };
  const written = docs.requirements.find((requirement) => requirement.id === id);
  const tests = input.tests
    .filter(({ covers }) => covers.some(({ requirement }) => requirement === id))
    .map((test) => toTest(test, input));
  const confirmed = confirmations.requirements[id]?.hash;
  const documentation =
    written === undefined
      ? "missing"
      : confirmed === undefined
        ? "new"
        : confirmed === written.hash
          ? "confirmed"
          : "changed";
  return {
    id,
    title: written?.title ?? "New requirement",
    phase: own.phase,
    story: written === undefined ? "" : blockText(written.story),
    criteria: written?.criteria.map(blockText) ?? [],
    tests,
    isAgentWorking: requirementInProgress(input) === id,
    ...judgeRequirement({ id, state: own, lastGate: state.lastGate, documentation, tests }),
  };
}

/** The worst color among the requirements of the phase. */
function phaseStatus(requirements: readonly BoardRequirement[]): Status {
  const colors = requirements.map(({ status }) => status);
  const worst = (["red", "yellow", "green"] as const).find((color) => colors.includes(color));
  return worst ?? "grey";
}

function toHistory(
  events: readonly KydrixEvent[],
  requirements: readonly BoardRequirement[],
): HistoryEntry[] {
  const entries = events.flatMap((event): HistoryEntry[] => {
    const description = describeEvent(event);
    if (description === undefined) return [];
    const { seq, ts: at, type, source, req, test } = event;
    const covered = requirements.filter(({ tests }) => tests.some(({ id }) => id === test));
    const ids = req === undefined ? covered.map(({ id }) => id) : [req];
    return [{ seq, at, type, source, requirements: ids, ...description }];
  });
  return entries.slice(-MAX_HISTORY).toReversed();
}

/** Turns the files of a project into what the page shows. It reads and writes nothing. */
export function toBoard(input: BoardInput): Board {
  const { project, state, docs, events, damagedLines, current } = input;
  const active = docs.requirements.filter(({ isRetired }) => !isRetired).map(({ id }) => id);
  const ids = [...new Set([...active, ...Object.keys(state.requirements)])].toSorted();
  const requirements = ids.map((id) => toRequirement(id, input));
  const gate = runningGate(input);
  // The state does not know yet a requirement that was only written.
  const next = current ?? requirements.find(({ status }) => status !== "green")?.id;
  const phases = PHASES.map((phase): BoardPhase => {
    const own = requirements.filter((requirement) => requirement.phase === phase);
    const isRunning = gate !== undefined && GATE_PHASES[gate] === phase;
    return { phase, status: phaseStatus(own), isRunning };
  });
  return {
    project,
    phases,
    requirements,
    history: toHistory(events, requirements),
    damagedLines,
    ...(next === undefined ? {} : { current: next }),
  };
}
