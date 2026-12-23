import type { ReactElement } from "react";
import type { NextAction } from "../board.js";
import { CommandLine } from "./command-line.js";
import { RunButton } from "./run-button.js";

export const isConfirmation = ({ args }: NextAction): boolean => args?.[0] === "confirm";

type Props = { readonly action: NextAction };

/**
 * A button for the gates, and a text to copy for the agent. Confirmations are left out: their
 * button is only beside the text to read.
 */
export function NextActionControl({ action }: Props): ReactElement | null {
  const { command, args } = action;
  if (args === undefined) return <CommandLine command={command} />;
  if (isConfirmation(action)) return null;
  return <RunButton args={args}>Run {command.replace("npx ", "")}</RunButton>;
}
