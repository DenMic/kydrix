import { parseArgs } from "node:util";
import { EXIT, stopped, type Command, type CommandContext, type CommandResult } from "./command.js";
import { buildCommand } from "./commands/build.js";
import { confirmCommand } from "./commands/confirm.js";
import { devCommand } from "./commands/dev.js";
import { docsCheckCommand } from "./commands/docs-check.js";
import { initCommand } from "./commands/init.js";
import { reportCommand } from "./commands/report.js";
import { reopenCommand } from "./commands/reopen.js";
import { statusCommand } from "./commands/status.js";
import { uiCommand } from "./commands/ui.js";
import { verifyCommand } from "./commands/verify.js";
import { testsCheckCommand } from "./commands/tests-check.js";
import { HOOK_USAGE, runHook } from "./hooks/run-hook.js";
import { formatJson, formatText, type Output } from "./output.js";
import { CLI_VERSION } from "./version.js";

const COMMANDS: readonly Command[] = [
  initCommand,
  statusCommand,
  docsCheckCommand,
  testsCheckCommand,
  devCommand,
  buildCommand,
  verifyCommand,
  reportCommand,
  uiCommand,
  confirmCommand,
  reopenCommand,
];

function helpText(): string {
  const all = [...COMMANDS, { usage: HOOK_USAGE, summary: "used by the kit for AI agents" }];
  const width = Math.max(...all.map(({ usage }) => usage.length));
  const commands = all.map(({ usage, summary }) => `  ${usage.padEnd(width)}  ${summary}`);
  return [
    "Usage: kydrix <command> [options]",
    "",
    "Commands:",
    ...commands,
    "",
    "Options:",
    "  --json     print the result as JSON",
    "  --help     show this text",
    "  --version  show the version",
  ].join("\n");
}

function usageError(message: string, usage = "<command>"): CommandResult {
  return stopped(EXIT.usage, {
    code: "USAGE_INVALID",
    file: "kydrix",
    message,
    hint: `Usage: kydrix ${usage}. Run \`kydrix --help\` for the full list.`,
  });
}

function internalError(error: unknown): CommandResult {
  return stopped(EXIT.internal, {
    code: "INTERNAL_ERROR",
    file: "kydrix",
    message: error instanceof Error ? (error.stack ?? error.message) : String(error),
    hint: "This is a bug in Kydrix: report it at https://github.com/DenMic/kydrix/issues.",
  });
}

async function runCommand(
  command: Command,
  argv: readonly string[],
  context: CommandContext,
): Promise<CommandResult> {
  let parsed;
  try {
    parsed = parseArgs({
      args: [...argv],
      allowPositionals: true,
      options: { json: { type: "boolean" }, ...command.options },
    });
  } catch (error) {
    if (error instanceof TypeError) return usageError(error.message, command.usage);
    throw error;
  }
  const { positionals: args, values } = parsed;
  if (args.length > command.maxArguments) return usageError("Too many arguments.", command.usage);
  return command.run(context, { args, options: values });
}

/** Runs one command line. The only place that decides what is printed and the exit code. */
export async function main(argv: readonly string[], context: CommandContext): Promise<Output> {
  const [first = "--help"] = argv;
  if (first === "--version") return { exitCode: EXIT.ok, stdout: `${CLI_VERSION}\n`, stderr: "" };
  if (first === "--help" || argv.includes("--help")) {
    return { exitCode: EXIT.ok, stdout: `${helpText()}\n`, stderr: "" };
  }
  if (first === "hook") {
    const output = await runHook(context, argv.slice(1));
    if (output !== undefined) return output;
  }
  const start = context.now().getTime();
  // Some names have two words, such as "docs check".
  const command = COMMANDS.find(({ name }) =>
    name.split(" ").every((word, index) => argv[index] === word),
  );
  const result =
    command === undefined
      ? usageError(`Unknown command "${first}".`, first === "hook" ? HOOK_USAGE : undefined)
      : await runCommand(command, argv.slice(command.name.split(" ").length), context).catch(
          internalError,
        );
  const { exitCode } = result;
  if (argv.includes("--json")) {
    const durationMs = context.now().getTime() - start;
    return {
      exitCode,
      stdout: formatJson(result, { command: command?.name ?? first, durationMs }),
      stderr: "",
    };
  }
  const text = formatText(result);
  return exitCode === EXIT.ok
    ? { exitCode, stdout: text, stderr: "" }
    : { exitCode, stdout: "", stderr: text };
}
