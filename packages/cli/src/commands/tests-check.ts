import { formatTimestamp, readDocs, withRequirement, type State } from "@kydrix/core";
import { readTests, type Test } from "@kydrix/tdl";
import {
  EXIT,
  stopped,
  type Command,
  type CommandContext,
  type CommandResult,
} from "../command.js";
import { findDocsProblems } from "../docs-problems.js";
import { changeProject, type Project } from "../record-command.js";
import { findRedTests } from "../red-tests.js";
import { findTestsProblems } from "../tests-problems.js";

const GATE = "tests check";

type Advance = { readonly next: State; readonly advanced: readonly string[] };

/** Green gate: requirements in phase 2 move to phase 3, and every one gets its list of tests. */
function advance(state: State, tests: readonly Test[], red: readonly string[]): Advance {
  const ready = Object.entries(state.requirements).filter(([, { phase }]) => phase > 1);
  const next = ready.reduce((current, [id, requirement]) => {
    const own = tests
      .filter(({ covers }) => covers.some((covered) => covered.requirement === id))
      .map((test) => test.id);
    if (requirement.phase > 2) {
      return withRequirement(current, id, { ...requirement, tests: own });
    }
    // "red" is written only when it is certain for every test of the requirement.
    const result = own.every((test) => red.includes(test)) ? { result: "red" as const } : {};
    return withRequirement(current, id, { phase: 3, tests: own, ...result });
  }, state);
  return { next, advanced: ready.filter(([, { phase }]) => phase === 2).map(([id]) => id) };
}

function summary(tests: readonly Test[], red: readonly string[], advanced: readonly string[]) {
  const unknown = tests.map(({ id }) => id).filter((id) => !red.includes(id));
  return [
    "The lexical tests are ready.",
    ...(red.length === 0 ? [] : [`Red, as expected before development: ${red.join(", ")}.`]),
    ...(unknown.length === 0
      ? []
      : [`Not run yet, because the app already has what they use: ${unknown.join(", ")}.`]),
    `Moved to phase 3: ${advanced.length === 0 ? "nothing new" : advanced.join(", ")}.`,
  ];
}

async function checkProject({ now }: CommandContext, project: Project): Promise<CommandResult> {
  const { dir, lock, writeEvent, state, settings, confirmations } = project;
  const toCover = Object.entries(state.requirements)
    .filter(([, { phase }]) => phase > 1)
    .map(([id]) => id);
  if (toCover.length === 0) {
    return stopped(EXIT.blocked, {
      code: "PHASE_NOT_REACHED",
      file: ".kydrix/state.json",
      message: "No requirement has reached phase 2 yet.",
      hint: "Complete the documentation first, with `kydrix docs check`.",
    });
  }
  await writeEvent({ type: "gate.start", data: { gate: GATE } });
  const [docs, parsed] = await Promise.all([readDocs(dir), readTests(dir, settings.test.language)]);
  const docsErrors = findDocsProblems(docs, project, (id) => toCover.includes(id));
  const errors =
    docsErrors.length > 0
      ? docsErrors
      : findTestsProblems(parsed, docs, { confirmations, toCover });
  const result = errors.length === 0 ? "green" : "red";
  const red = result === "green" ? await findRedTests(dir, parsed.tests, docs.terms) : [];
  const { next, advanced } =
    result === "green" ? advance(state, parsed.tests, red) : { next: state, advanced: [] };
  const saved: State = { ...next, lastGate: { name: GATE, result, at: formatTimestamp(now()) } };
  await lock.writeState(saved);
  for (const req of advanced) {
    const data = { from: 2, to: 3, reason: "tests check is green" } as const;
    await writeEvent({ type: "requirement.phase", req, data });
  }
  await writeEvent({ type: "gate.end", data: { gate: GATE, result, errors: errors.length } });
  if (result === "red") {
    const count = errors.length === 1 ? "1 problem" : `${String(errors.length)} problems`;
    const lines = [`The lexical tests are not ready: ${count}.`];
    const nextStep = `kydrix ${docsErrors.length > 0 ? "docs check" : GATE}`;
    return { exitCode: EXIT.red, lines, errors, state: saved, nextStep };
  }
  const lines = summary(parsed.tests, red, advanced);
  return { exitCode: EXIT.ok, lines, state: saved, nextStep: "kydrix verify" };
}

/** The gate of phase 2. */
export const testsCheckCommand: Command = {
  name: GATE,
  usage: GATE,
  summary: "check the lexical tests and move their requirements to phase 3",
  maxArguments: 0,
  run: (context) =>
    changeProject(context, { command: GATE, args: [] }, (project) =>
      checkProject(context, project),
    ),
};
