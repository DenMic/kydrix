import { withRequirement } from "@kydrix/core";
import { EXIT, stopped, type Command } from "../command.js";
import { changeProject } from "../record-command.js";

/** Takes one requirement back to phase 1. The others stay where they are. */
export const reopenCommand: Command = {
  name: "reopen",
  usage: "reopen <ID>",
  summary: "take a requirement back to phase 1, to change it",
  maxArguments: 1,
  run: (context, { args }) =>
    changeProject(context, { command: "reopen", args }, async ({ state, lock, writeEvent }) => {
      const [id = ""] = args;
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
