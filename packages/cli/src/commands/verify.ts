import {
  formatTimestamp,
  withRequirement,
  worstResult,
  type Phase,
  type State,
  type TestReport,
} from "@kydrix/core";
import {
  EXIT,
  stopped,
  type Command,
  type CommandContext,
  type CommandResult,
} from "../command.js";
import { changeProject, type Project } from "../record-command.js";

const GATE = "verify";

type Move = { readonly req: string; readonly from: Phase; readonly to: Phase };

/** Green requirements reach phase 4. One that was there and is not green goes back to phase 3. */
function applyResults(
  state: State,
  ids: readonly string[],
  tests: readonly TestReport[],
): { readonly next: State; readonly moves: readonly Move[] } {
  const moves: Move[] = [];
  const next = ids.reduce((current, req) => {
    const requirement = state.requirements[req];
    const own = tests.filter(({ covers }) => covers.some((covered) => covered.requirement === req));
    const result = worstResult(own.map((test) => test.result));
    if (requirement === undefined || result === undefined) return current;
    const phase = result === "green" ? 4 : 3;
    if (phase !== requirement.phase) moves.push({ req, from: requirement.phase, to: phase });
    return withRequirement(current, req, { ...requirement, phase, result });
  }, state);
  return { next, moves };
}

function findRequirements(
  { requirements }: State,
  req: string | boolean | undefined,
): readonly string[] {
  return Object.entries(requirements)
    .filter(([id, { phase }]) => phase > 2 && (req === undefined || id === req))
    .map(([id]) => id);
}

function summary(tests: readonly TestReport[], moves: readonly Move[]): string[] {
  if (tests.length === 0) return ["The tests did not run."];
  const green = tests.filter(({ result }) => result === "green").length;
  const named = (text: string, to: Phase): string[] => {
    const ids = moves.filter((move) => move.to === to).map(({ req }) => req);
    return ids.length === 0 ? [] : [`${text}: ${ids.join(", ")}.`];
  };
  return [
    `${String(green)} of ${String(tests.length)} tests are green.`,
    ...named("Moved to phase 4", 4),
    ...named("Back to phase 3", 3),
    "Report: .kydrix/report/index.html",
  ];
}

async function verifyProject(
  { now }: CommandContext,
  project: Project,
  ids: readonly string[],
): Promise<CommandResult> {
  const { lock, writeEvent, state } = project;
  const start = now().getTime();
  await writeEvent({ type: "gate.start", data: { gate: GATE } });
  // Loaded here, because the other commands do not need Playwright.
  const { verifyTests } = await import("../verify-tests.js");
  const { writeReport } = await import("../write-report.js");
  const { docs, tests, problems, nextStep } = await verifyTests(project, ids);
  const at = formatTimestamp(now());
  if (tests.length > 0) {
    const durationMs = now().getTime() - start;
    await writeReport(project, docs, { at, durationMs, tests: [...tests] });
  }
  const { next, moves } = applyResults(state, ids, tests);
  const result = problems.length === 0 ? "green" : "red";
  const saved: State = { ...next, lastGate: { name: GATE, result, at } };
  await lock.writeState(saved);
  for (const { req, from, to } of moves) {
    const reason = to === 4 ? "every test is green" : "a test is not green any more";
    await writeEvent({ type: "requirement.phase", req, data: { from, to, reason } });
  }
  await writeEvent({ type: "gate.end", data: { gate: GATE, result, errors: problems.length } });
  const lines = summary(tests, moves);
  if (result === "green") return { exitCode: EXIT.ok, lines, state: saved };
  return { exitCode: EXIT.red, lines, errors: problems, state: saved, nextStep };
}

/** Much faster when a test fails, but a flaky test looks red. */
function withoutRetries(project: Project): Project {
  const { settings } = project;
  return { ...project, settings: { ...settings, test: { ...settings.test, retries: 0 } } };
}

/** The gate of phase 3: it runs the lexical tests in a real browser. */
export const verifyCommand: Command = {
  name: GATE,
  usage: "verify [--req <id>] [--no-retries]",
  summary: "run the lexical tests and move green requirements to phase 4",
  options: { req: { type: "string" }, "no-retries": { type: "boolean" } },
  maxArguments: 0,
  run: (context, { options }) => {
    const { req } = options;
    const isOnce = options["no-retries"] === true;
    const args = [
      ...(typeof req === "string" ? ["--req", req] : []),
      ...(isOnce ? ["--no-retries"] : []),
    ];
    return changeProject(context, { command: GATE, args }, (opened) => {
      const project = isOnce ? withoutRetries(opened) : opened;
      const ids = findRequirements(project.state, req);
      if (ids.length > 0) return verifyProject(context, project, ids);
      const subject = typeof req === "string" ? req : "No requirement";
      const problem = {
        code: "PHASE_NOT_REACHED",
        file: ".kydrix/state.json",
        message: `${subject} has ${typeof req === "string" ? "not " : ""}reached phase 3 yet.`,
        hint: "Complete the lexical tests first, with `kydrix tests check`.",
      } as const;
      return Promise.resolve(stopped(EXIT.blocked, problem));
    });
  },
};
