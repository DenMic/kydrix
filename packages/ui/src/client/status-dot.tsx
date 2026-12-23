import type { TestResult } from "@kydrix/core";
import type { ReactElement } from "react";
import type { Status } from "../board.js";

export const STATUS_NAMES: Readonly<Record<Status, string>> = {
  green: "Passed",
  yellow: "In progress or waiting for you",
  red: "To fix",
  grey: "Not started",
};

export function statusOf(result: TestResult | undefined): Status {
  if (result === undefined) return "grey";
  if (result === "green") return "green";
  return result === "flaky" ? "yellow" : "red";
}

type Props = {
  readonly status: Status;
  /** Says the status aloud. Leave it out where a text beside the dot already does. */
  readonly isAlone?: boolean;
};

/** The shape changes with the color, for those who do not tell the colors apart. */
export function StatusDot({ status, isAlone = false }: Props): ReactElement {
  const label = isAlone
    ? { role: "img", "aria-label": STATUS_NAMES[status], title: STATUS_NAMES[status] }
    : { "aria-hidden": true };
  return <span className={`dot dot-${status}`} {...label} />;
}
