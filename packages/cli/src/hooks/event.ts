import { readFile } from "node:fs/promises";
import { ifExists } from "@kydrix/core";
import type { CommandContext } from "../command.js";
import { eventWriter } from "../record-command.js";
import { declaredRequirements } from "./declared-requirements.js";
import { editedFile, parseHookInput, type HookInput } from "./hook-input.js";
import { findProjectDir, locate, resolvePath } from "./locate.js";

async function recordEdit(context: CommandContext, input: HookInput, file: string): Promise<void> {
  const path = resolvePath(input.cwd, file);
  const location = locate(path);
  if (location === undefined) return;
  const ids = declaredRequirements((await ifExists(readFile(path, "utf8"))) ?? "");
  const [req] = ids;
  const data = { file: location.file, tool: input.tool_name ?? "Edit" };
  // An event belongs to one requirement at most.
  const owner = req !== undefined && ids.length === 1 ? { req } : {};
  const writeEvent = eventWriter(context, location.dir, "agent");
  await writeEvent({ type: "agent.edit", ...owner, data });
}

/** Adds what the AI has just done to the event log, for the visual suite. */
export async function recordAgentEvent(context: CommandContext, projectDir: string): Promise<void> {
  const input = parseHookInput(await context.readInput());
  const file = editedFile(input.tool_input);
  if (file !== undefined) {
    await recordEdit(context, input, file);
    return;
  }
  const dir = findProjectDir(resolvePath(input.cwd, ".")) ?? findProjectDir(projectDir);
  if (dir === undefined) return;
  const data = { agent: input.agent_type ?? "main" };
  await eventWriter(context, dir, "agent")({ type: "agent.stop", data });
}
