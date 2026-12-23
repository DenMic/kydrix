import type { Phase, Problem, TestResult } from "@kydrix/core";

/** Green: passed. Yellow: in progress, or waiting for a person. Red: to fix. Grey: not started. */
export type Status = "green" | "yellow" | "red" | "grey";

/** What a person can do now, and the command that does it. */
export type NextAction = {
  readonly text: string;
  /** For the terminal, or for the agent when it starts with a slash. */
  readonly command: string;
  /** What the board can run by itself, also after the work of the agent. */
  readonly args?: readonly string[];
};

/** What a command started from the board answered. */
export type CommandOutcome = { readonly isGreen: boolean; readonly problems: readonly Problem[] };

export type BoardStep = { readonly text: string; readonly result?: TestResult };

export type BoardFailure = {
  readonly browser: string;
  readonly message: string;
  readonly found: string;
  /** Path from the project folder. */
  readonly screenshot?: string;
};

export type BoardTest = {
  readonly id: string;
  readonly title: string;
  readonly file: string;
  readonly line: number;
  readonly isConfirmed: boolean;
  /** Absent until the test has run. */
  readonly result?: TestResult;
  readonly steps: readonly BoardStep[];
  readonly failure?: BoardFailure;
};

export type BoardRequirement = {
  readonly id: string;
  readonly title: string;
  readonly phase: Phase;
  readonly status: Status;
  /** Why the status has that color, in a few words. */
  readonly note: string;
  readonly story: string;
  readonly criteria: readonly string[];
  readonly tests: readonly BoardTest[];
  readonly isAgentWorking: boolean;
  readonly action?: NextAction;
};

export type BoardPhase = {
  readonly phase: Phase;
  readonly status: Status;
  /** True while the gate of the phase is being checked. */
  readonly isRunning: boolean;
};

export type HistoryEntry = {
  readonly seq: number;
  /** Local time of the project, with its offset. */
  readonly at: string;
  readonly type: string;
  readonly status: Status;
  readonly text: string;
  readonly source: "cli" | "hook" | "agent";
  readonly requirements: readonly string[];
};

/** Everything the page shows. The server sends it again, whole, at every change. */
export type Board = {
  readonly project: string;
  readonly phases: readonly BoardPhase[];
  readonly requirements: readonly BoardRequirement[];
  /** The requirement to work on now. Absent when everything is verified, or nothing exists yet. */
  readonly current?: string;
  /** The most recent first. */
  readonly history: readonly HistoryEntry[];
  /** Lines of the event log that could not be read. */
  readonly damagedLines: number;
};

export type BoardMessage =
  | { readonly kind: "board"; readonly board: Board }
  | { readonly kind: "problem"; readonly problem: Problem };
