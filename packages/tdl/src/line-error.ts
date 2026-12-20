import type { Problem } from "@kydrix/core";
import type { Position } from "./ast.js";

export type Finding = Position & Pick<Problem, "code" | "message" | "hint">;

/** Stops the reading of one line. The parser records it and goes on with the next line. */
export class LineError extends Error {
  readonly finding: Finding;

  constructor(finding: Finding) {
    super(finding.message);
    this.finding = finding;
  }
}

export function syntaxError({ line, column }: Position, message: string, hint: string): LineError {
  return new LineError({ code: "TDL_SYNTAX", line, column, message, hint });
}
