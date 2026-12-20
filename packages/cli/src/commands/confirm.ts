import { formatTimestamp, readConfirmations } from "@kydrix/core";
import { EXIT, stopped, type Command, type CommandResult } from "../command.js";
import { confirmRequirement } from "../confirm-requirement.js";
import { confirmTest } from "../confirm-test.js";
import { changeProject, type Project } from "../record-command.js";

const confirmOne = (project: Project, id: string, at: string): Promise<CommandResult> =>
  id.startsWith("T-") ? confirmTest(project, id, at) : confirmRequirement(project, id, at);

/** One after the other, because each confirmation changes the files the next one reads. */
async function confirmAll(
  project: Project,
  [id, ...others]: readonly [string, ...string[]],
  at: string,
): Promise<CommandResult> {
  const result = await confirmOne(project, id, at);
  const [next, ...rest] = others;
  if (result.exitCode !== EXIT.ok || next === undefined) return result;
  const confirmations = await readConfirmations(project.dir);
  if (!confirmations.ok) return stopped(EXIT.usage, confirmations.problem);
  const state = result.state ?? project.state;
  const updated = { ...project, state, confirmations: confirmations.value };
  const following = await confirmAll(updated, [next, ...rest], at);
  return { ...following, lines: [...result.lines, "", ...following.lines] };
}

/** Records that a person has read some requirements or tests and agrees with them. */
export const confirmCommand: Command = {
  name: "confirm",
  usage: "confirm <ID> [<ID> ...]",
  summary: "record that you have read and approved requirements or tests",
  maxArguments: Number.POSITIVE_INFINITY,
  run: (context, { args }) => {
    const [first = "", ...others] = args;
    return changeProject(context, { command: "confirm", args }, (project) =>
      confirmAll(project, [first, ...others], formatTimestamp(context.now())),
    );
  },
};
