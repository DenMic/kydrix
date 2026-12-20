import { readFile } from "node:fs/promises";
import {
  ifExists,
  projectFiles,
  readDocs,
  readState,
  reportSchema,
  type State,
} from "@kydrix/core";
import type { CommandContext } from "../command.js";
import { currentRequirement, describeRequirement, isFinished, PHASES } from "../project-summary.js";
import { parseHookInput } from "./hook-input.js";
import { findProjectDir, resolvePath } from "./locate.js";

/** The tests of the last run that are not green. A report that cannot be read has none. */
async function failedSteps(dir: string): Promise<string[]> {
  const text = await ifExists(readFile(projectFiles(dir).reportData, "utf8"));
  if (text === undefined) return [];
  const report = reportSchema.safeParse(JSON.parse(text));
  if (!report.success) return [];
  return report.data.tests.flatMap(({ id, result, runs }) => {
    const step = runs.find(({ failure }) => failure !== undefined)?.failure?.step;
    if (result === "green") return [];
    return [step === undefined ? `${id} ${result}` : `${id} ${result} at step ${String(step)}`];
  });
}

function writableFolders({ requirements, phase }: State): string {
  const phases = new Set([phase, ...Object.values(requirements).map((own) => own.phase)]);
  const folders = [...phases].toSorted().flatMap((own) => {
    const { folder } = PHASES[own];
    const ids = Object.keys(requirements).filter((id) => requirements[id]?.phase === own);
    return folder === undefined
      ? []
      : [ids.length === 0 ? folder : `${folder} for ${ids.join(", ")}`];
  });
  return folders.length === 0 ? "nothing: every requirement is in phase 4" : folders.join("; ");
}

async function describeProject(dir: string): Promise<string[]> {
  const read = await readState(dir);
  if (!read.ok) return [`Kydrix: ${read.problem.message}`, "Run `npx kydrix status`."];
  const state = read.value;
  const { phase, lastGate } = state;
  const current = currentRequirement(state, await readDocs(dir));
  const failed = await failedSteps(dir);
  return [
    `Kydrix: the project is in phase ${String(phase)} of 4, ${PHASES[phase].title.toLowerCase()}.`,
    ...(current === undefined ? [] : [`Work on: ${describeRequirement(state, current)}`]),
    `You can write in: ${writableFolders(state)}`,
    ...(lastGate === undefined
      ? []
      : [`Last gate: ${lastGate.name}, ${lastGate.result}, ${lastGate.at}`]),
    ...(failed.length === 0 ? [] : [`Tests not green in the last run: ${failed.join(", ")}`]),
    isFinished(state)
      ? "Every requirement is green. For something new, propose /kydrix-new-requirement."
      : `Next step: npx ${PHASES[phase].gate}`,
  ];
}

/** What the AI must know when a session starts. Claude Code adds this text to the conversation. */
export async function describeContext(
  context: CommandContext,
  projectDir: string,
): Promise<string> {
  const { cwd } = parseHookInput(await context.readInput());
  const dir = findProjectDir(resolvePath(cwd, ".")) ?? findProjectDir(projectDir);
  return dir === undefined ? "" : `${(await describeProject(dir)).join("\n")}\n`;
}
