import { z } from "zod";
import {
  requirementIdSchema,
  testIdSchema,
  testResultSchema,
  timestampSchema,
  type TestResult,
} from "./identifiers.js";

const text = z.string().min(1);
const position = z.int().min(1);
const duration = z.int().min(0);

const stepReportSchema = z.strictObject({
  index: position,
  /** The sentence of the test. */
  text,
  line: position,
  result: testResultSchema,
  durationMs: duration,
});

const failureSchema = z.strictObject({
  /** Number of the step that failed. */
  step: position,
  message: text,
  /** What the page showed instead. */
  found: z.string(),
  /** Path from the project folder. */
  screenshot: text.optional(),
});

/** The run of one test in one browser, with all its attempts. */
const testRunSchema = z.strictObject({
  browser: text,
  result: testResultSchema,
  attempts: position,
  /** The steps of the last attempt. It stops at the first one that fails. */
  steps: z.array(stepReportSchema),
  /** The first failure, also when a later attempt passed. */
  failure: failureSchema.optional(),
});
export type TestRun = z.infer<typeof testRunSchema>;

const testReportSchema = z.strictObject({
  id: testIdSchema,
  title: text,
  file: text,
  line: position,
  covers: z.array(z.strictObject({ requirement: requirementIdSchema, criterion: position })),
  result: testResultSchema,
  runs: z.array(testRunSchema),
});
export type TestReport = z.infer<typeof testReportSchema>;

const requirementReportSchema = z.strictObject({
  id: requirementIdSchema,
  title: z.string(),
  criteria: z.array(
    z.strictObject({
      number: position,
      text,
      tests: z.array(testIdSchema),
      /** Absent when its tests were not part of this run. */
      result: testResultSchema.optional(),
    }),
  ),
});

/** Shape of .kydrix/report/latest.json: the last run of the tests and the coverage. */
export const reportSchema = z.strictObject({
  version: z.literal(1),
  at: timestampSchema,
  durationMs: duration,
  tests: z.array(testReportSchema),
  requirements: z.array(requirementReportSchema),
});
export type Report = z.infer<typeof reportSchema>;

/** From the best to the worst. Only green opens the gate. */
const SEVERITY: readonly TestResult[] = ["green", "flaky", "red", "missing-element", "invalid"];

/** The result of a group of tests is that of its worst one. */
export function worstResult(results: readonly TestResult[]): TestResult | undefined {
  return results.toSorted((a, b) => SEVERITY.indexOf(b) - SEVERITY.indexOf(a))[0];
}
