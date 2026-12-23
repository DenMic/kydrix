import type { ReactElement } from "react";
import type { NextAction } from "../board.js";
import { CommandLine } from "./command-line.js";
import { RunButton } from "./run-button.js";

export const isConfirmation = ({ args }: NextAction): boolean => args?.[0] === "confirm";

type Props = { readonly action: NextAction };

/** The text to copy for the agent, if it is its turn, and a button for the gate. */
export function NextActionControl({ action }: Props): ReactElement {
  const { command, args } = action;
  return (
    <>
      {command.startsWith("/") && <CommandLine command={command} />}
      {args !== undefined && !isConfirmation(action) && (
        <RunButton args={args}>Run kydrix {args.join(" ")}</RunButton>
      )}
    </>
  );
}
