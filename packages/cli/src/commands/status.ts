import { readDocs, readState, type State } from "@kydrix/core";
import { EXIT, stopped, type Command } from "../command.js";
import { loadConfig } from "../load-config.js";
import { currentRequirement, describeRequirement, isFinished, PHASES } from "../project-summary.js";

function requirementLines({ requirements }: State): string[] {
  const entries = Object.entries(requirements);
  if (entries.length === 0) return ["No requirements yet. Describe them in docs/requirements/."];
  const width = Math.max(...entries.map(([id]) => id.length));
  return entries.map(([id, { phase, result }]) => {
    const step = `phase ${String(phase)}, ${PHASES[phase].title.toLowerCase()}`;
    return `  ${id.padEnd(width)}  ${step}${result === undefined ? "" : `, ${result}`}`;
  });
}

/** Shows the phase of the project and of each requirement. It writes nothing. */
export const statusCommand: Command = {
  name: "status",
  usage: "status",
  summary: "show the phase, the requirements and the next step",
  maxArguments: 0,
  run: async ({ cwd }) => {
    const state = await readState(cwd);
    if (!state.ok) return stopped(EXIT.usage, state.problem);
    const config = await loadConfig(cwd);
    if (!config.ok) return stopped(EXIT.usage, config.problem);
    const { phase } = state.value;
    const { title, gate } = PHASES[phase];
    const current = currentRequirement(state.value, await readDocs(cwd));
    return {
      exitCode: EXIT.ok,
      lines: [
        `${config.value.name}: phase ${String(phase)} of 4, ${title.toLowerCase()}`,
        "",
        ...requirementLines(state.value),
        ...(current === undefined
          ? []
          : ["", `Work on: ${describeRequirement(state.value, current)}`]),
      ],
      state: state.value,
      ...(isFinished(state.value) ? {} : { nextStep: gate }),
    };
  },
};
