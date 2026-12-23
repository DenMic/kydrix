import type { GateName, Phase, RequirementState, State } from "@kydrix/core";
import type { BoardTest, NextAction, Status } from "./board.js";

export type Judgement = {
  readonly status: Status;
  readonly note: string;
  readonly action?: NextAction;
};

export type Evidence = {
  readonly id: string;
  readonly state: RequirementState;
  readonly lastGate: State["lastGate"];
  readonly documentation: "missing" | "new" | "changed" | "confirmed";
  readonly tests: readonly BoardTest[];
};

const GATES: Readonly<Record<Phase, GateName>> = {
  1: "docs check",
  2: "tests check",
  3: "verify",
  4: "verify",
};

const count = (amount: number, name: string): string =>
  `${String(amount)} ${name}${amount === 1 ? "" : "s"}`;

/** The gate says red or has not run yet since everything was confirmed. */
function waitForGate({ state: { phase }, lastGate }: Evidence): Judgement {
  const gate = GATES[phase];
  const command = `npx kydrix ${gate}`;
  if (lastGate?.name === gate && lastGate.result === "red") {
    return {
      status: "red",
      note: "The gate is red",
      action: { text: "See what is missing", command },
    };
  }
  return {
    status: "yellow",
    note: "Ready for the gate",
    action: { text: "Check the gate", command },
  };
}

function judgeResult({ state: { phase, result }, tests }: Evidence): Judgement {
  if (result === undefined) {
    const action = { text: "Develop it with the agent", command: "/kydrix-next" };
    return { status: "yellow", note: "To develop", action };
  }
  const green = tests.filter((test) => test.result === "green").length;
  const summary = `${String(green)} of ${count(tests.length, "test")} green`;
  if (result === "green") {
    if (phase === 4) return { status: "green", note: summary };
    const action = { text: "Verify it", command: "npx kydrix verify" };
    return { status: "yellow", note: "To verify", action };
  }
  const action = { text: "Fix it with the agent", command: "/kydrix-fix" };
  return result === "flaky"
    ? { status: "yellow", note: "A test is not stable", action }
    : { status: "red", note: summary, action };
}

/**
 * The color of a requirement. The first rule that applies wins: a red result, then what a person
 * must read, then what its phase still needs.
 */
export function judgeRequirement(evidence: Evidence): Judgement {
  const { id, documentation, tests } = evidence;
  const { phase } = evidence.state;
  if (documentation === "missing") {
    const action = { text: "Write it with the agent", command: "/kydrix-new-requirement" };
    return { status: "grey", note: "Not written yet", action };
  }
  const judged = phase > 2 ? judgeResult(evidence) : undefined;
  if (judged?.status === "red") return judged;
  if (documentation !== "confirmed") {
    const note = documentation === "new" ? "To read and confirm" : "Changed, to confirm again";
    const action = { text: "Read it, then confirm it", command: `npx kydrix confirm ${id}` };
    return { status: "yellow", note, action };
  }
  if (phase > 1) {
    if (tests.length === 0) {
      const action = { text: "Write its tests with the agent", command: "/kydrix-next" };
      return { status: "yellow", note: "Tests to write", action };
    }
    const waiting = tests.filter(({ isConfirmed }) => !isConfirmed).map((test) => test.id);
    if (waiting.length > 0) {
      const command = `npx kydrix confirm ${waiting.join(" ")}`;
      const action = { text: "Read the tests, then confirm them", command };
      return { status: "yellow", note: `${count(waiting.length, "test")} to confirm`, action };
    }
  }
  return judged ?? waitForGate(evidence);
}
