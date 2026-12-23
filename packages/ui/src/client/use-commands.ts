import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { CommandOutcome } from "../board.js";

export type FinishedCommand = CommandOutcome & { readonly command: string };

export type Commands = {
  readonly run: (args: readonly string[]) => Promise<void>;
  /** The command in progress. One at a time, because each one locks the project. */
  readonly running?: string;
  readonly finished?: FinishedCommand;
  readonly dismiss: () => void;
};

const nothing = (): void => undefined;

export const CommandsContext = createContext<Commands>({
  run: () => Promise.resolve(),
  dismiss: nothing,
});

export const useCommands = (): Commands => useContext(CommandsContext);

async function send(token: string, args: readonly string[]): Promise<CommandOutcome> {
  try {
    const response = await fetch(`./project/command?token=${encodeURIComponent(token)}`, {
      method: "POST",
      body: JSON.stringify(args),
    });
    if (!response.ok) throw new Error(await response.text());
    // The server is part of the same package, so both sides share the type.
    return (await response.json()) as CommandOutcome;
  } catch (error) {
    const problem = {
      code: "INTERNAL_ERROR",
      file: `kydrix ${args.join(" ")}`,
      message: `The board has no answer: ${error instanceof Error ? error.message : String(error)}`,
      hint: "Check that `npx kydrix ui` is still running in the terminal.",
    } as const;
    return { isGreen: false, problems: [problem] };
  }
}

/** Runs the commands of the board through the server of `kydrix ui`. */
export function useCommandRunner(token: string): Commands {
  const [running, setRunning] = useState<string>();
  const [finished, setFinished] = useState<FinishedCommand>();
  const run = useCallback(
    async (args: readonly string[]): Promise<void> => {
      const command = `kydrix ${args.join(" ")}`;
      setFinished(undefined);
      setRunning(command);
      const outcome = await send(token, args);
      setRunning(undefined);
      setFinished({ ...outcome, command });
    },
    [token],
  );
  const dismiss = useCallback(() => {
    setFinished(undefined);
  }, []);
  return useMemo(
    () => ({
      run,
      dismiss,
      ...(running === undefined ? {} : { running }),
      ...(finished === undefined ? {} : { finished }),
    }),
    [run, dismiss, running, finished],
  );
}
