import { worstResult, type TestResult, type TestRun } from "@kydrix/core";
import type { RunMessage, TestEnd } from "./messages.js";
import type { TestPlan } from "./plan.js";

/** Passing only after a failure is not green: the test does not always tell the truth. */
export function classifyAttempts(results: readonly TestResult[]): TestResult {
  const last = results.at(-1) ?? "invalid";
  return last === "green" && results.some((result) => result !== "green") ? "flaky" : last;
}

/** Groups the messages of one test into one run for each browser. */
export function collectRuns(
  { id, steps }: TestPlan,
  messages: readonly RunMessage[],
  /** Where the screenshot of a failure was saved, as a path from the project folder. */
  screenshotOf: (end: TestEnd) => string | undefined,
): TestRun[] {
  const ends = messages
    .filter((message) => message.type === "test.end")
    .filter((end) => end.id === id);
  const stepEnds = messages
    .filter((message) => message.type === "step.end")
    .filter((step) => step.id === id);
  return [...new Set(ends.map(({ browser }) => browser))].map((browser) => {
    const attempts = ends.filter((end) => end.browser === browser);
    const last = attempts.at(-1)?.attempt;
    const failed = attempts.find(({ failure }) => failure !== undefined);
    return {
      browser,
      result: classifyAttempts(attempts.map(({ result }) => result)),
      attempts: attempts.length,
      steps: stepEnds
        .filter((step) => step.browser === browser && step.attempt === last)
        .map(({ index, text, result, durationMs }) => {
          return { index, text, line: steps[index - 1]?.line ?? 1, result, durationMs };
        }),
      failure: failed?.failure && { ...failed.failure, screenshot: screenshotOf(failed) },
    };
  });
}

/** The result of a test in all its browsers. */
export function resultOfRuns(runs: readonly TestRun[]): TestResult {
  return worstResult(runs.map(({ result }) => result)) ?? "invalid";
}
