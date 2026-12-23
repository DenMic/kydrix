import type { ReactElement, ReactNode } from "react";
import { useCommands } from "./use-commands.js";

type Props = {
  readonly args: readonly string[];
  readonly onStart?: () => void;
  readonly children: ReactNode;
};

/** Starts a command. Disabled while another one runs, because each one locks the project. */
export function RunButton({ args, onStart, children }: Props): ReactElement {
  const { run, running } = useCommands();
  const isRunning = running === `kydrix ${args.join(" ")}`;
  return (
    <button
      type="button"
      className="primary"
      disabled={running !== undefined}
      onClick={() => {
        void run(args);
        onStart?.();
      }}
    >
      {isRunning ? "Running…" : children}
    </button>
  );
}
