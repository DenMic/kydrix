import { EXIT, type CommandResult } from "./command.js";
import type { Problem } from "@kydrix/core";

export type Output = {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
};

type Run = { readonly command: string; readonly durationMs: number };

function formatProblem({ code, file, line, column, message, hint }: Problem): string {
  const position = [file, line, column].filter((part) => part !== undefined).join(":");
  return `${code}  ${position}\n  ${message}\n  ${hint}`;
}

/** Text for people: the lines of the command, its errors and the next step. */
export function formatText({ lines, errors = [], nextStep }: CommandResult): string {
  const blocks = [
    lines.join("\n"),
    ...errors.map(formatProblem),
    nextStep === undefined ? "" : `Next step: ${nextStep}`,
  ];
  return `${blocks.filter((block) => block !== "").join("\n\n")}\n`;
}

/** The same envelope for every command, on one JSON object. */
export function formatJson(result: CommandResult, { command, durationMs }: Run): string {
  const { exitCode, errors = [], state, nextStep } = result;
  const envelope = {
    command,
    result: exitCode === EXIT.ok ? "green" : "red",
    exitCode,
    durationMs,
    errors,
    state,
    nextStep,
  };
  return `${JSON.stringify(envelope, null, 2)}\n`;
}
