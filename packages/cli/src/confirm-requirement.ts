import { blockText, readDocs, withRequirement, type Requirement } from "@kydrix/core";
import { EXIT, stopped, type CommandResult } from "./command.js";
import type { Project } from "./record-command.js";

function describe({ id, title, story, criteria }: Requirement): string[] {
  const items = criteria.map(
    (criterion, index) => `  ${String(index + 1)}. ${blockText(criterion)}`,
  );
  return [`${id} ${title}`, "", `  ${blockText(story)}`, "", ...items];
}

async function save(
  { state, confirmations, lock, writeEvent }: Project,
  requirement: Requirement,
  at: string,
): Promise<CommandResult> {
  const { id, hash } = requirement;
  const current = state.requirements[id];
  const isChanged = confirmations.requirements[id]?.hash !== hash;
  const oldTests = isChanged ? (current?.tests ?? []) : [];
  // A different text makes the tests and the code of the requirement out of date.
  const next =
    current === undefined || isChanged
      ? withRequirement(state, id, { phase: 1, tests: current?.tests ?? [] })
      : state;
  // State first: if the command stops halfway, the requirement still needs its confirmation.
  await lock.writeState(next);
  await lock.writeConfirmations({
    ...confirmations,
    requirements: { ...confirmations.requirements, [id]: { hash, at } },
    tests: Object.fromEntries(
      Object.entries(confirmations.tests).filter(([test]) => !oldTests.includes(test)),
    ),
  });
  const isReopened = isChanged && current !== undefined && current.phase > 1;
  if (isReopened) {
    const data = { from: current.phase, to: 1, reason: "the requirement changed" } as const;
    await writeEvent({ type: "requirement.phase", req: id, data });
  }
  const notes = [
    ...(isReopened ? ["The text changed, so the requirement is back in phase 1."] : []),
    ...(oldTests.length > 0 ? [`Its tests must be confirmed again: ${oldTests.join(", ")}.`] : []),
  ];
  const lines = ["Confirmed:", "", ...describe(requirement), ...(notes.length > 0 ? [""] : [])];
  return {
    exitCode: EXIT.ok,
    lines: [...lines, ...notes],
    state: next,
    nextStep: "kydrix docs check",
  };
}

/** Records that a person has read a requirement and agrees with it. */
export async function confirmRequirement(
  project: Project,
  id: string,
  at: string,
): Promise<CommandResult> {
  const { requirements } = await readDocs(project.dir);
  const found = requirements.filter((requirement) => requirement.id === id);
  const [requirement] = found;
  if (requirement === undefined || found.length > 1 || requirement.isRetired) {
    return stopped(EXIT.usage, {
      code: "DOCS_UNKNOWN_REQUIREMENT",
      file: "docs/requirements",
      message: `"${id}" is not one active requirement of the documentation.`,
      hint: "Use an identifier such as REQ-CONT-01, and run `kydrix docs check` to find errors.",
    });
  }
  return save(project, requirement, at);
}
