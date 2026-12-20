import { withRequirement, type Confirmations, type State } from "@kydrix/core";
import { readTests, TESTS_DIR, type Test } from "@kydrix/tdl";
import { EXIT, stopped, type CommandResult } from "./command.js";
import type { Project } from "./record-command.js";

const NEXT_STEP = "kydrix tests check";

/** The requirements already in development that a changed test takes back to phase 2. */
function affectedBy(id: string, test: Test | undefined, { requirements }: State): string[] {
  const covered = test?.covers.map(({ requirement }) => requirement) ?? [];
  return Object.entries(requirements)
    .filter(([req, { phase, tests }]) => phase > 2 && (tests.includes(id) || covered.includes(req)))
    .map(([req]) => req);
}

async function save(
  { state, lock, writeEvent }: Project,
  confirmations: Confirmations,
  reopened: readonly string[],
): Promise<State> {
  const next = reopened.reduce((current, req) => {
    const tests = current.requirements[req]?.tests ?? [];
    return withRequirement(current, req, { phase: 2, tests });
  }, state);
  // State first: if the command stops halfway, the test still needs its confirmation.
  await lock.writeState(next);
  await lock.writeConfirmations(confirmations);
  for (const req of reopened) {
    const from = state.requirements[req]?.phase ?? 3;
    const data = { from, to: 2, reason: "a test changed" } as const;
    await writeEvent({ type: "requirement.phase", req, data });
  }
  return next;
}

/** Records that a person has read a test, or that a removed test is no longer needed. */
export async function confirmTest(
  project: Project,
  id: string,
  at: string,
): Promise<CommandResult> {
  const { dir, settings, confirmations, state } = project;
  const { tests, problems } = await readTests(dir, settings.test.language);
  const found = tests.filter((test) => test.id === id);
  const [test] = found;
  const confirmed = confirmations.tests[id];
  if (found.length > 1 || (test === undefined && confirmed === undefined)) {
    return stopped(EXIT.usage, {
      code: "TDL_UNKNOWN_TEST",
      file: TESTS_DIR,
      message: `"${id}" is not one test of the project.`,
      hint: "Use an identifier such as T-CONT-01, and run `kydrix tests check` to find errors.",
    });
  }
  // A removed test could also be one whose first line has an error.
  const errors = problems.filter(({ file }) => test === undefined || file === test.file);
  if (errors.length > 0) {
    const lines = [`${id} cannot be confirmed until its file is correct.`];
    return { exitCode: EXIT.red, lines, errors, state, nextStep: NEXT_STEP };
  }
  const others = Object.entries(confirmations.tests).filter(([key]) => key !== id);
  const entries = test === undefined ? others : [...others, [id, { hash: test.hash, at }] as const];
  const reopened = confirmed?.hash === test?.hash ? [] : affectedBy(id, test, state);
  const updated = { ...confirmations, tests: Object.fromEntries(entries) };
  const next = await save(project, updated, reopened);
  const lines = [
    ...(test === undefined
      ? [`Confirmed: ${id} is no longer needed.`]
      : [
          "Confirmed:",
          "",
          ...test.source.map((line, index) => (index === 0 ? line : `  ${line}`)),
        ]),
    ...(reopened.length > 0 ? ["", `Back in phase 2: ${reopened.join(", ")}.`] : []),
  ];
  return { exitCode: EXIT.ok, lines, state: next, nextStep: NEXT_STEP };
}
