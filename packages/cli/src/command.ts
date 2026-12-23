import type { Problem, State } from "@kydrix/core";

/** Exit codes shared by every command. */
export const EXIT = { ok: 0, red: 1, blocked: 2, usage: 3, busy: 4, internal: 5 } as const;
export type ExitCode = (typeof EXIT)[keyof typeof EXIT];

/** Everything a command takes from the outside world, so tests can control it. */
export type CommandContext = {
  readonly cwd: string;
  readonly now: () => Date;
  readonly newRunId: () => string;
  /** Everything on the standard input. Only the hooks read it. */
  readonly readInput: () => Promise<string>;
  /** Shows a line at once. Only for commands that keep running: the others return their lines. */
  readonly print: (line: string) => void;
};

export type CommandResult = {
  readonly exitCode: ExitCode;
  /** Lines for people. Programs read the other fields through --json. */
  readonly lines: readonly string[];
  readonly errors?: readonly Problem[];
  readonly state?: State;
  /** The command to run next, written in full. */
  readonly nextStep?: string;
};

export type Command = {
  readonly name: string;
  readonly usage: string;
  readonly summary: string;
  readonly options?: Readonly<Record<string, { readonly type: "string" | "boolean" }>>;
  readonly maxArguments: number;
  readonly run: (context: CommandContext, input: CommandInput) => Promise<CommandResult>;
};

export type CommandInput = {
  readonly args: readonly string[];
  readonly options: Readonly<Record<string, string | boolean | undefined>>;
};

/** The result of a command stopped by one expected error. */
export function stopped(exitCode: ExitCode, problem: Problem): CommandResult {
  return { exitCode, lines: [], errors: [problem] };
}
