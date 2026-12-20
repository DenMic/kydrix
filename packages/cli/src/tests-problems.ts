import type { Confirmations, Docs, Problem } from "@kydrix/core";
import { checkTests, TESTS_DIR, type ParsedTests, type Test } from "@kydrix/tdl";

function confirmationProblem({ id, hash, file, line }: Test, { tests }: Confirmations): Problem[] {
  const confirmed = tests[id];
  if (confirmed?.hash === hash) return [];
  const hint = `Read it, then confirm it with \`kydrix confirm ${id}\`.`;
  if (confirmed === undefined) {
    const message = `${id} has not been confirmed yet.`;
    return [{ code: "TDL_NOT_CONFIRMED", file, line, message, hint }];
  }
  const message = `${id} changed after it was confirmed.`;
  return [{ code: "TDL_CHANGED_AFTER_CONFIRM", file, line, message, hint }];
}

function removedTests(tests: readonly Test[], confirmations: Confirmations): Problem[] {
  return Object.keys(confirmations.tests)
    .filter((id) => !tests.some((test) => test.id === id))
    .map((id) => ({
      code: "TDL_TEST_REMOVED",
      file: TESTS_DIR,
      message: `${id} was confirmed, but it has disappeared.`,
      hint: `Restore it. If it is no longer needed, confirm that with \`kydrix confirm ${id}\`.`,
    }));
}

/** Errors in the tests come first, then what a person must read and confirm. */
export function findTestsProblems(
  { tests, problems }: ParsedTests,
  docs: Docs,
  {
    confirmations,
    toCover,
  }: {
    readonly confirmations: Confirmations;
    readonly toCover: readonly string[];
  },
): Problem[] {
  // Without a correct syntax the other checks would report errors that are not real.
  if (problems.length > 0) return [...problems];
  const found = [...checkTests(tests, docs, { toCover }), ...removedTests(tests, confirmations)];
  if (found.length > 0) return found;
  return tests.flatMap((test) => confirmationProblem(test, confirmations));
}
