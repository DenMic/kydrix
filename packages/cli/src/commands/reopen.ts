import { requirementIdSchema, withRequirement } from "@kydrix/core";
import { EXIT, stopped, type Command, type CommandResult } from "../command.js";
import { changeProject, type Project } from "../record-command.js";

/** Phase 1 starts again for a requirement that nobody has written yet. */
async function openNew(
  { state, confirmations, lock, writeEvent }: Project,
  id: string,
): Promise<CommandResult> {
  const isTaken = id in state.requirements || id in confirmations.requirements;
  if (isTaken || !requirementIdSchema.safeParse(id).success) {
    return stopped(EXIT.usage, {
      code: "USAGE_INVALID",
      file: "kydrix reopen",
      message: isTaken ? `${id} already exists.` : `"${id}" is not a valid identifier.`,
      hint: "Use the next free number of the area, for example REQ-CONT-02.",
    });
  }
  const next = withRequirement(state, id, { phase: 1, tests: [] });
  await lock.writeState(next);
  const data = { from: 1, to: 1, reason: "new requirement" } as const;
  await writeEvent({ type: "requirement.phase", req: id, data });
  const file = `docs/requirements/${id.replace(/-\d+$/, "")}.md`;
  const lines = [`${id} is open in phase 1.`, `Write it in ${file}.`];
  return { exitCode: EXIT.ok, lines, state: next, nextStep: "kydrix docs check" };
}

/** Takes one requirement back to phase 1. The others stay where they are. */
export const reopenCommand: Command = {
  name: "reopen",
  usage: "reopen <ID> [--new]",
  summary: "take a requirement back to phase 1, or open a new one",
  options: { new: { type: "boolean" } },
  maxArguments: 1,
  run: (context, { args, options }) =>
    changeProject(context, { command: "reopen", args }, async (project) => {
      const { state, lock, writeEvent } = project;
      const [id = ""] = args;
      if (options.new === true) return openNew(project, id);
      const requirement = state.requirements[id];
      if (requirement === undefined) {
        return stopped(EXIT.usage, {
          code: "DOCS_UNKNOWN_REQUIREMENT",
          file: ".kydrix/state.json",
          message: `"${id}" is not a requirement of this project.`,
          hint: "Run `kydrix status` to see the identifiers.",
        });
      }
      const { phase: from, tests } = requirement;
      const nextStep = "kydrix docs check";
      if (from === 1) {
        return { exitCode: EXIT.ok, lines: [`${id} is already in phase 1.`], state, nextStep };
      }
      const next = withRequirement(state, id, { phase: 1, tests });
      await lock.writeState(next);
      const data = { from, to: 1, reason: "reopened" } as const;
      await writeEvent({ type: "requirement.phase", req: id, data });
      const lines = [
        `${id} is back in phase 1.`,
        `Change it in docs/requirements/, then run \`kydrix confirm ${id}\`.`,
      ];
      return { exitCode: EXIT.ok, lines, state: next, nextStep };
    }),
};
