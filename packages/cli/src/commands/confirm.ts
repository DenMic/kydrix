import { formatTimestamp } from "@kydrix/core";
import type { Command } from "../command.js";
import { confirmRequirement } from "../confirm-requirement.js";
import { confirmTest } from "../confirm-test.js";
import { changeProject } from "../record-command.js";

/** Records that a person has read a requirement or a test and agrees with it. */
export const confirmCommand: Command = {
  name: "confirm",
  usage: "confirm <ID>",
  summary: "record that you have read and approved a requirement or a test",
  maxArguments: 1,
  run: (context, { args }) =>
    changeProject(context, { command: "confirm", args }, (project) => {
      const [id = ""] = args;
      const at = formatTimestamp(context.now());
      return id.startsWith("T-")
        ? confirmTest(project, id, at)
        : confirmRequirement(project, id, at);
    }),
};
