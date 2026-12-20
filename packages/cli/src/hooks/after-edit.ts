import { readFile } from "node:fs/promises";
import { ifExists, readState } from "@kydrix/core";
import { EXIT, type CommandContext, type CommandResult } from "../command.js";
import { verifyCommand } from "../commands/verify.js";
import { formatText, type Output } from "../output.js";
import { declaredRequirements } from "./declared-requirements.js";
import { editedFile, parseHookInput } from "./hook-input.js";
import { locate, resolvePath } from "./locate.js";

const SILENT: Output = { exitCode: EXIT.ok, stdout: "", stderr: "" };

/** Files directly in app/ belong to the whole site, so they implement no single requirement. */
const IMPLEMENTATION = /^app\/.+\/[^/]+\.tsx?$/;

const tell = (message: string): Output => ({
  exitCode: EXIT.blocked,
  stdout: "",
  stderr: message,
});

function addContext(additionalContext: string): Output {
  const hookSpecificOutput = { hookEventName: "PostToolUse", additionalContext };
  return { exitCode: EXIT.ok, stdout: JSON.stringify({ hookSpecificOutput }), stderr: "" };
}

/** One run for each requirement, one after the other, because each one needs the project lock. */
async function verifyAll(
  context: CommandContext,
  dir: string,
  ids: readonly string[],
): Promise<readonly CommandResult[]> {
  const results: CommandResult[] = [];
  for (const req of ids) {
    // Failures are normal while the AI works, so here they are not repeated.
    const input = { args: [], options: { req, "no-retries": true } };
    results.push(await verifyCommand.run({ ...context, cwd: dir }, input));
  }
  return results;
}

/** Runs the tests of the file the AI has just changed, and gives it the result. */
export async function afterEditHook(context: CommandContext): Promise<Output> {
  const input = parseHookInput(await context.readInput());
  const file = editedFile(input.tool_input);
  if (file === undefined) return SILENT;
  const path = resolvePath(input.cwd, file);
  const location = locate(path);
  if (location === undefined || !IMPLEMENTATION.test(location.file)) return SILENT;
  const declared = declaredRequirements((await ifExists(readFile(path, "utf8"))) ?? "");
  if (declared.length === 0) {
    return tell(
      `${location.file} does not declare the requirements it implements.\nAdd implements: ["REQ-CONT-01"] to page() or action(), or the comment // implements: REQ-CONT-01.\n`,
    );
  }
  const state = await readState(location.dir);
  if (!state.ok) return tell(`${state.problem.message}\n${state.problem.hint}\n`);
  const { requirements } = state.value;
  const ids = declared.filter((id) => (requirements[id]?.phase ?? 1) > 2);
  const results = await verifyAll(context, location.dir, ids);
  const texts = results.map((result, index) => `${ids[index] ?? ""}: ${formatText(result)}`);
  const isGreen = results.every(({ exitCode }) => exitCode === EXIT.ok);
  if (results.length === 0) return SILENT;
  return isGreen ? addContext(texts.join("\n")) : tell(texts.join("\n"));
}
