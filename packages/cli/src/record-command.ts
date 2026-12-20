import {
  appendEvent,
  lockProject,
  readConfirmations,
  readState,
  type Confirmations,
  type EventInput,
  type KydrixSettings,
  type ProjectLock,
  type State,
} from "@kydrix/core";
import { EXIT, stopped, type CommandContext, type CommandResult } from "./command.js";
import { loadConfig } from "./load-config.js";

type WithoutRun<E> = E extends unknown ? Omit<E, "run" | "source"> : never;

export type Session = {
  readonly lock: ProjectLock;
  readonly writeEvent: (event: WithoutRun<EventInput>) => Promise<void>;
};

export type Project = Session & {
  readonly dir: string;
  readonly settings: KydrixSettings;
  readonly state: State;
  readonly confirmations: Confirmations;
};

type Invocation = {
  readonly dir: string;
  readonly command: string;
  readonly args: readonly string[];
};

const MAX_ERROR_LENGTH = 500;

/** Writes the events of one command, which share the same run. */
export function eventWriter(
  context: CommandContext,
  dir: string,
  source: EventInput["source"] = "cli",
): Session["writeEvent"] {
  const run = context.newRunId();
  return async (event) => {
    const written = await appendEvent(dir, { ...event, run, source }, { now: context.now });
    if (!written.ok) throw new Error(written.problem.message);
  };
}

/** Runs a command that writes: it holds the project lock and records start and end in the log. */
export async function recordCommand(
  context: CommandContext,
  { dir, command, args }: Invocation,
  work: (session: Session) => Promise<CommandResult>,
): Promise<CommandResult> {
  const { now } = context;
  const locked = await lockProject(dir);
  if (!locked.ok) return stopped(EXIT.busy, locked.problem);
  const lock = locked.value;
  const writeEvent = eventWriter(context, dir);
  const start = now().getTime();
  const end = (exitCode: number): Promise<void> => {
    const durationMs = now().getTime() - start;
    return writeEvent({ type: "command.end", data: { command, exitCode, durationMs } });
  };
  try {
    await writeEvent({ type: "command.start", data: { command, args: [...args] } });
    try {
      const result = await work({ lock, writeEvent });
      await end(result.exitCode);
      return result;
    } catch (error) {
      const message = String(error).slice(0, MAX_ERROR_LENGTH);
      await writeEvent({ type: "error", data: { code: "INTERNAL_ERROR", message } });
      await end(EXIT.internal);
      throw error;
    }
  } finally {
    await lock.release();
  }
}

/** Like recordCommand, for a project that already exists: it also loads its files. */
export async function changeProject(
  context: CommandContext,
  { command, args }: Omit<Invocation, "dir">,
  work: (project: Project) => Promise<CommandResult>,
): Promise<CommandResult> {
  const dir = context.cwd;
  // Checked before taking the lock, which would create .kydrix/ in a folder that is not a project.
  const before = await readState(dir);
  if (!before.ok) return stopped(EXIT.usage, before.problem);
  const settings = await loadConfig(dir);
  if (!settings.ok) return stopped(EXIT.usage, settings.problem);
  return recordCommand(context, { dir, command, args }, async (session) => {
    const state = await readState(dir);
    if (!state.ok) return stopped(EXIT.usage, state.problem);
    const confirmations = await readConfirmations(dir);
    if (!confirmations.ok) return stopped(EXIT.usage, confirmations.problem);
    const files = { state: state.value, confirmations: confirmations.value };
    return work({ ...session, ...files, dir, settings: settings.value });
  });
}
