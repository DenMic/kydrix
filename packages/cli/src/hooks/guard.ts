import { readFile } from "node:fs/promises";
import { ifExists, readState, type State } from "@kydrix/core";
import { EXIT, type CommandContext } from "../command.js";
import type { Output } from "../output.js";
import { eventWriter } from "../record-command.js";
import { editedFile, parseHookInput, type HookInput, type ToolInput } from "./hook-input.js";
import { findProjectDir, locate, resolvePath, type Location } from "./locate.js";
import { checkShell } from "./shell-guard.js";
import { findShellWrites } from "./shell-writes.js";
import { checkWrite, type Block } from "./write-rules.js";

const ALLOWED: Output = { exitCode: EXIT.ok, stdout: "", stderr: "" };

const blocked = (message: string): Output => ({
  exitCode: EXIT.blocked,
  stdout: "",
  stderr: `${message}\n`,
});

/** Claude Code shows the request to the person, also when the AI works without asking. */
const ASK_PERSON: Output = {
  exitCode: EXIT.ok,
  stdout: JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "ask",
      permissionDecisionReason:
        "kydrix confirm records that you have read this text and agree with it.",
    },
  }),
  stderr: "",
};

/** The text of the file after the tool has run. */
async function contentAfter(path: string, tool: ToolInput): Promise<string | undefined> {
  const { content, old_string: before, new_string: after, replace_all: isEverywhere } = tool;
  if (content !== undefined || before === undefined || after === undefined) return content;
  const text = (await ifExists(readFile(path, "utf8"))) ?? "";
  // A function, because `$` has a meaning in a replacement text.
  return isEverywhere === true
    ? text.replaceAll(before, () => after)
    : text.replace(before, () => after);
}

async function recordBlock(context: CommandContext, dir: string, block: Block): Promise<void> {
  const { file, phase, reason } = block;
  try {
    const writeEvent = eventWriter(context, dir, "hook");
    await writeEvent({ type: "hook.blocked", data: { file, phase, reason } });
  } catch {
    // The log serves the visual suite. Without it the write must be blocked all the same.
  }
}

async function readProject(dir: string): Promise<State> {
  const state = await readState(dir);
  if (state.ok) return state.value;
  throw new Error(`${state.problem.message} ${state.problem.hint}`);
}

function describe({ file, phase, reason, hint }: Block): string {
  return `Blocked: ${file} cannot be changed in phase ${String(phase)}.\n${reason}\n${hint}`;
}

type Finding = {
  readonly dir: string;
  readonly block?: Block | undefined;
  readonly needsPerson: boolean;
};

async function checkFile(location: Location, path: string, tool: ToolInput): Promise<Finding> {
  const state = await readProject(location.dir);
  const content = await contentAfter(path, tool);
  const block = checkWrite({ ...location, state, content });
  return { dir: location.dir, block, needsPerson: false };
}

async function findBlock(input: HookInput, projectDir: string): Promise<Finding | undefined> {
  const { cwd, tool_input: tool = {}, tool_name: name } = input;
  const file = editedFile(tool);
  if (file !== undefined) {
    const path = resolvePath(cwd, file);
    const location = locate(path);
    if (location === undefined) return undefined;
    return checkFile(location, path, tool);
  }
  if (tool.command === undefined)
    throw new Error("The hook received neither a file nor a command.");
  const folder = resolvePath(cwd, ".");
  // After a `cd` the AI can be outside the project, and still name its files.
  const dir = findProjectDir(folder) ?? findProjectDir(resolvePath(projectDir, "."));
  if (dir === undefined) return undefined;
  const shell = name === "PowerShell" ? "powershell" : "bash";
  const { command } = tool;
  const writes = findShellWrites(command, { shell, cwd: folder });
  const needsPerson = writes.hasConfirmation;
  // Without this, a state that cannot be read would also block `kydrix status`.
  if (writes.targets.length + writes.code.length === 0) return { dir, needsPerson };
  return {
    dir,
    needsPerson,
    block: checkShell({ dir, state: await readProject(dir) }, command, writes),
  };
}

/**
 * Runs before each write of the AI. Exit code 2 blocks the write, and the AI reads the reason.
 * Any other failure would let the write pass, so every error blocks too.
 */
export async function guardHook(context: CommandContext, projectDir: string): Promise<Output> {
  try {
    const found = await findBlock(parseHookInput(await context.readInput()), projectDir);
    if (found === undefined) return ALLOWED;
    const { block, dir, needsPerson } = found;
    if (block === undefined) return needsPerson ? ASK_PERSON : ALLOWED;
    await recordBlock(context, dir, block);
    return blocked(describe(block));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return blocked(
      `Blocked: Kydrix cannot check this write. ${reason}\nRun \`npx kydrix status\`, and tell the person you work with if it fails too.`,
    );
  }
}
