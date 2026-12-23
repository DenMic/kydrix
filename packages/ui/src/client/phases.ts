import type { Phase } from "@kydrix/core";

type PhaseText = {
  readonly name: string;
  readonly about: string;
  readonly gate: string;
  readonly args?: readonly string[];
};

export const PHASES: readonly Phase[] = [1, 2, 3, 4];

export const PHASE_TEXTS: Readonly<Record<Phase, PhaseText>> = {
  1: {
    name: "Documentation",
    about: "What the site must do, in plain words.",
    gate: "kydrix docs check",
    args: ["docs", "check"],
  },
  2: {
    name: "Lexical tests",
    about: "Each criterion becomes a test you can read.",
    gate: "kydrix tests check",
    args: ["tests", "check"],
  },
  3: {
    name: "Development",
    about: "The code that makes the tests pass.",
    gate: "kydrix verify",
    args: ["verify"],
  },
  4: {
    name: "Verification",
    about: "Every test passed in a real browser.",
    gate: "kydrix report",
  },
};
