import { spawn } from "node:child_process";
import { once } from "node:events";
import { text } from "node:stream/consumers";
import { fileURLToPath } from "node:url";
import type { Problem } from "@kydrix/core";
import type { CommandOutcome } from "@kydrix/ui";
import { EXIT } from "./command.js";

const BIN = fileURLToPath(new URL("./bin.js", import.meta.url));
const MAX_MESSAGE_LENGTH = 500;

function interrupted(args: readonly string[], message: string): CommandOutcome {
  const command = `kydrix ${args.join(" ")}`;
  const problem = {
    code: "INTERNAL_ERROR",
    file: command,
    message: message.trim().slice(0, MAX_MESSAGE_LENGTH) || "The command stopped halfway.",
    hint: `Run \`npx ${command}\` in the terminal to see what happens.`,
  } as const;
  return { isGreen: false, problems: [problem] };
}

/** Runs a command as in the terminal, in a process of its own, with the same lock and events. */
export async function runForBoard(
  dir: string,
  args: readonly string[],
  signal: AbortSignal,
): Promise<CommandOutcome> {
  const child = spawn(process.execPath, [BIN, ...args, "--json"], {
    cwd: dir,
    signal,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  try {
    const [stdout, stderr] = await Promise.all([
      text(child.stdout),
      text(child.stderr),
      once(child, "close"),
    ]);
    if (!stdout.startsWith("{")) return interrupted(args, stderr);
    // The command is part of the same package, so both sides share the type.
    const { errors } = JSON.parse(stdout) as { readonly errors: readonly Problem[] };
    return { isGreen: child.exitCode === EXIT.ok, problems: errors };
  } catch (error) {
    return interrupted(args, error instanceof Error ? error.message : String(error));
  }
}
