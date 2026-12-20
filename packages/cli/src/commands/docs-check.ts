import {
  checkDocs,
  formatTimestamp,
  readDocs,
  withRequirement,
  type Confirmations,
  type Docs,
  type Problem,
  type Requirement,
  type State,
} from "@kydrix/core";
import { EXIT, type Command, type CommandContext, type CommandResult } from "../command.js";
import { changeProject, type Project } from "../record-command.js";

const GATE = "docs check";

function confirmationProblem(
  { id, hash, file, line }: Requirement,
  { requirements }: Confirmations,
): Problem[] {
  const confirmed = requirements[id];
  if (confirmed?.hash === hash) return [];
  const hint = `Read it, then confirm it with \`kydrix confirm ${id}\`.`;
  if (confirmed === undefined) {
    const message = `${id} has not been confirmed yet.`;
    return [{ code: "DOCS_NOT_CONFIRMED", file, line, message, hint }];
  }
  const message = `${id} changed after it was confirmed.`;
  return [{ code: "DOCS_CHANGED_AFTER_CONFIRM", file, line, message, hint }];
}

/** Errors in the text come first: confirming a requirement that must still change is useless. */
function findProblems(docs: Docs, { state, confirmations, settings }: Project): Problem[] {
  const ids = [...Object.keys(state.requirements), ...Object.keys(confirmations.requirements)];
  const knownIds = [...new Set(ids)].toSorted();
  const problems = checkDocs(docs, { knownIds, siteLanguage: settings.siteLanguage });
  if (problems.length > 0) return problems;
  return docs.requirements
    .filter(({ isRetired }) => !isRetired)
    .flatMap((requirement) => confirmationProblem(requirement, confirmations));
}

/** Green gate: requirements in phase 1 move to phase 2, retired ones leave the state. */
function advance(state: State, { requirements }: Docs): { next: State; advanced: string[] } {
  const phaseOf = (id: string): number => state.requirements[id]?.phase ?? 1;
  const active = requirements.filter(({ isRetired }) => !isRetired);
  const advanced = active.map(({ id }) => id).filter((id) => phaseOf(id) === 1);
  const withoutRetired = requirements
    .filter(({ isRetired }) => isRetired)
    .reduce((current, { id }) => withRequirement(current, id, undefined), state);
  const next = advanced.reduce((current, id) => {
    const tests = current.requirements[id]?.tests ?? [];
    return withRequirement(current, id, { phase: 2, tests });
  }, withoutRetired);
  return { next, advanced };
}

async function checkProject({ now }: CommandContext, project: Project): Promise<CommandResult> {
  const { dir, lock, writeEvent } = project;
  await writeEvent({ type: "gate.start", data: { gate: GATE } });
  const docs = await readDocs(dir);
  const errors = findProblems(docs, project);
  const result = errors.length === 0 ? "green" : "red";
  const { next, advanced } =
    result === "green" ? advance(project.state, docs) : { next: project.state, advanced: [] };
  const state: State = { ...next, lastGate: { name: GATE, result, at: formatTimestamp(now()) } };
  await lock.writeState(state);
  for (const req of advanced) {
    const data = { from: 1, to: 2, reason: "docs check is green" } as const;
    await writeEvent({ type: "requirement.phase", req, data });
  }
  await writeEvent({ type: "gate.end", data: { gate: GATE, result, errors: errors.length } });
  if (result === "red") {
    const count = errors.length === 1 ? "1 problem" : `${String(errors.length)} problems`;
    const lines = [`The documentation is not ready: ${count}.`];
    return { exitCode: EXIT.red, lines, errors, state, nextStep: "kydrix docs check" };
  }
  const moved = advanced.length === 0 ? "nothing new" : advanced.join(", ");
  const lines = ["The documentation is ready.", `Moved to phase 2: ${moved}.`];
  return { exitCode: EXIT.ok, lines, state, nextStep: "kydrix tests check" };
}

/** The gate of phase 1. */
export const docsCheckCommand: Command = {
  name: GATE,
  usage: GATE,
  summary: "check the documentation and move its requirements to phase 2",
  maxArguments: 0,
  run: (context) =>
    changeProject(context, { command: GATE, args: [] }, (project) =>
      checkProject(context, project),
    ),
};
