import type { ErrorCode, Problem, TestReport, TestResult } from "@kydrix/core";
import { findImplementations } from "@kydrix/vite-plugin";

const CODES = {
  red: "RUN_ASSERTION_FAILED",
  "missing-element": "RUN_MISSING_ELEMENT",
  flaky: "RUN_FLAKY",
} as const satisfies Partial<Record<TestResult, ErrorCode>>;

const HINTS: Readonly<Record<keyof typeof CODES, string>> = {
  red: "Correct the code of the requirement in app/, then run `kydrix verify` again.",
  "missing-element":
    "Add the element, or its data-kydrix attribute, in app/, then run `kydrix verify` again.",
  flaky: "Tell the person you work with. Find what changes between two runs; never skip the test.",
};

async function describeFailure(dir: string, test: TestReport): Promise<Problem[]> {
  const { id, title, file, result, covers, runs } = test;
  const run = runs.find((candidate) => candidate.result === result);
  if (result === "green" || result === "invalid" || run?.failure === undefined) return [];
  const { step, message, found, screenshot } = run.failure;
  const requirements = [...new Set(covers.map(({ requirement }) => requirement))];
  const criteria = covers.map(
    ({ requirement, criterion }) => `${requirement}.${String(criterion)}`,
  );
  const files = await findImplementations(dir, requirements);
  // In a flaky test the last attempt is green, and has the same steps.
  const failed = run.steps.find(({ index }) => index === step);
  const lines = [
    `${id} "${title}" (${criteria.join(", ")}): ${result} in ${run.browser}.`,
    `Step ${String(step)}: ${failed?.text ?? ""}`,
    message,
    `Found instead: ${found}`,
    `Files involved: ${files.length === 0 ? "none yet" : files.join(", ")}`,
    ...(screenshot === undefined ? [] : [`Screenshot: ${screenshot}`]),
  ];
  const line = failed?.line ?? test.line;
  return [{ code: CODES[result], file, line, message: lines.join("\n  "), hint: HINTS[result] }];
}

/** One problem for each test that is not green, complete enough to be given to an AI. */
export async function failedTests(dir: string, tests: readonly TestReport[]): Promise<Problem[]> {
  const problems = await Promise.all(tests.map((test) => describeFailure(dir, test)));
  return problems.flat();
}
