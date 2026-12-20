import { EXIT, type CommandContext } from "../command.js";
import type { Output } from "../output.js";
import { afterEditHook } from "./after-edit.js";
import { describeContext } from "./context.js";
import { recordAgentEvent } from "./event.js";
import { guardHook } from "./guard.js";

type Hook = (context: CommandContext, projectDir: string) => Promise<Output>;

export const HOOK_USAGE = "hook <context|guard|after-edit|event>";

const errorText = (error: unknown): string =>
  `Kydrix: ${error instanceof Error ? error.message : String(error)}\n`;

const HOOKS: ReadonlyMap<string, Hook> = new Map<string, Hook>([
  ["guard", guardHook],
  ["after-edit", afterEditHook],
  [
    "context",
    async (context, projectDir) => {
      const stdout = await describeContext(context, projectDir);
      return { exitCode: EXIT.ok, stdout, stderr: "" };
    },
  ],
  [
    "event",
    async (context, projectDir) => {
      await recordAgentEvent(context, projectDir);
      return { exitCode: EXIT.ok, stdout: "", stderr: "" };
    },
  ],
]);

/**
 * Runs one hook of the agent kit. Its output follows the protocol of Claude Code, so it does not
 * have the shape of the other commands. Undefined means that the hook does not exist.
 */
export async function runHook(
  context: CommandContext,
  [name = "", projectDir = context.cwd]: readonly string[],
): Promise<Output | undefined> {
  const hook = HOOKS.get(name);
  if (hook === undefined) return undefined;
  try {
    return await hook(context, projectDir);
  } catch (error) {
    // Only the guard can stop the AI, and it handles its own errors.
    return { exitCode: EXIT.ok, stdout: "", stderr: errorText(error) };
  }
}
