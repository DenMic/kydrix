import type { GateName, Phase, RequirementState, State } from "@kydrix/core";
import type { BoardTest, NextAction, Status } from "./board.js";

const kydrix = (text: string, ...args: readonly string[]): NextAction => ({
  text,
  command: `npx kydrix ${args.join(" ")}`,
  args,
});

/** The code can be ready without the agent, so the gate is always there to try. */
const withAgent = (text: string, command: string): NextAction => ({
  text,
  command,
  args: ["verify"],
});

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
  const args = gate.split(" ");
  if (lastGate?.name === gate && lastGate.result === "red") {
    const action = kydrix("See what is missing", ...args);
    return { status: "red", note: "The gate is red", action };
  }
  const action = kydrix("Check the gate", ...args);
  return { status: "yellow", note: "Ready for the gate", action };
}

function judgeResult({ state: { phase, result }, tests }: Evidence): Judgement {
  if (result === undefined) {
    const action = withAgent("Develop it with the agent, then verify it", "/kydrix-next");
    return { status: "yellow", note: "To develop", action };
  }
  const green = tests.filter((test) => test.result === "green").length;
  const summary = `${String(green)} of ${count(tests.length, "test")} green`;
  if (result === "green") {
    if (phase === 4) return { status: "green", note: summary };
    const action = kydrix("Verify it", "verify");
    return { status: "yellow", note: "To verify", action };
  }
  const action = withAgent("Fix it with the agent, then verify it", "/kydrix-fix");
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
    const action = kydrix("Read it, then confirm it", "confirm", id);
    return { status: "yellow", note, action };
  }
  if (phase > 1) {
    if (tests.length === 0) {
      const action = { text: "Write its tests with the agent", command: "/kydrix-next" };
      return { status: "yellow", note: "Tests to write", action };
    }
    const waiting = tests.filter(({ isConfirmed }) => !isConfirmed).map((test) => test.id);
    if (waiting.length > 0) {
      const action = kydrix("Read the tests, then confirm them", "confirm", ...waiting);
      return { status: "yellow", note: `${count(waiting.length, "test")} to confirm`, action };
    }
  }
  return judged ?? waitForGate(evidence);
}
