import { readState, type Phase, type State } from "@kydrix/core";
import { EXIT, stopped, type Command } from "../command.js";
import { loadConfig } from "../load-config.js";

const PHASES: Readonly<Record<Phase, { readonly title: string; readonly gate: string }>> = {
  1: { title: "Documentation", gate: "kydrix docs check" },
  2: { title: "Lexical tests", gate: "kydrix tests check" },
  3: { title: "Development", gate: "kydrix verify" },
  4: { title: "Verification", gate: "kydrix verify" },
};

function isFinished({ phase, requirements }: State): boolean {
  return phase === 4 && Object.values(requirements).every(({ result }) => result === "green");
}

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
    return {
      exitCode: EXIT.ok,
      lines: [
        `${config.value.name}: phase ${String(phase)} of 4, ${title.toLowerCase()}`,
        "",
        ...requirementLines(state.value),
      ],
      state: state.value,
      ...(isFinished(state.value) ? {} : { nextStep: gate }),
    };
  },
};
