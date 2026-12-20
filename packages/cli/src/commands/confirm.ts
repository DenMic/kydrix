import {
  blockText,
  formatTimestamp,
  readDocs,
  withRequirement,
  type Requirement,
} from "@kydrix/core";
import { EXIT, stopped, type Command, type CommandResult } from "../command.js";
import { changeProject, type Project } from "../record-command.js";

function describe({ id, title, story, criteria }: Requirement): string[] {
  const items = criteria.map(
    (criterion, index) => `  ${String(index + 1)}. ${blockText(criterion)}`,
  );
  return [`${id} ${title}`, "", `  ${blockText(story)}`, "", ...items];
}

async function confirmRequirement(
  { state, confirmations, lock, writeEvent }: Project,
  requirement: Requirement,
  at: string,
): Promise<CommandResult> {
  const { id, hash } = requirement;
  const current = state.requirements[id];
  const isChanged = confirmations.requirements[id]?.hash !== hash;
  // A different text makes the tests and the code of the requirement out of date.
  const next =
    current === undefined || isChanged
      ? withRequirement(state, id, { phase: 1, tests: current?.tests ?? [] })
      : state;
  const requirements = { ...confirmations.requirements, [id]: { hash, at } };
  // State first: if the command stops halfway, the requirement still needs its confirmation.
  await lock.writeState(next);
  await lock.writeConfirmations({ ...confirmations, requirements });
  const isReopened = isChanged && current !== undefined && current.phase > 1;
  if (isReopened) {
    const data = { from: current.phase, to: 1, reason: "the requirement changed" } as const;
    await writeEvent({ type: "requirement.phase", req: id, data });
  }
  const note = isReopened ? ["", "The text changed, so the requirement is back in phase 1."] : [];
  const lines = ["Confirmed:", "", ...describe(requirement), ...note];
  return { exitCode: EXIT.ok, lines, state: next, nextStep: "kydrix docs check" };
}

/** Records that a person has read a requirement and agrees with it. */
export const confirmCommand: Command = {
  name: "confirm",
  usage: "confirm <ID>",
  summary: "record that you have read and approved a requirement",
  maxArguments: 1,
  run: (context, { args }) =>
    changeProject(context, { command: "confirm", args }, async (project) => {
      const [id = ""] = args;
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
      return confirmRequirement(project, requirement, formatTimestamp(context.now()));
    }),
};
