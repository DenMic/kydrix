import { testIdSchema, testResultSchema } from "@kydrix/core";
import { z } from "zod";

const attempt = { id: testIdSchema, browser: z.string(), attempt: z.int().min(1) };
const step = { index: z.int().min(1), text: z.string() };

export const failureDetailsSchema = z.object({
  step: z.int().min(1),
  message: z.string(),
  found: z.string(),
});
export type FailureDetails = z.infer<typeof failureDetailsSchema>;

const testEndSchema = z.object({
  type: z.literal("test.end"),
  ...attempt,
  result: testResultSchema,
  failure: failureDetailsSchema.optional(),
  /** Absolute path of the image Playwright saved. */
  screenshot: z.string().optional(),
});
export type TestEnd = z.infer<typeof testEndSchema>;

/** What the Playwright process tells the CLI while the tests run. */
export const runMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("test.start"), ...attempt }),
  z.object({ type: z.literal("step.start"), ...attempt, ...step }),
  z.object({
    type: z.literal("step.end"),
    ...attempt,
    ...step,
    result: testResultSchema,
    durationMs: z.int().min(0),
  }),
  testEndSchema,
  /** The test could not run at all: this says nothing about the app. */
  z.object({ type: z.literal("run.error"), message: z.string() }),
]);
export type RunMessage = z.infer<typeof runMessageSchema>;

/** Starts the message of every error about an element that is not in the page. */
export const MISSING_ELEMENT = "Missing element:";
/** Starts the message of the error when the app of a worker does not start. */
export const APP_NOT_STARTED = "The app did not start:";
/** Names of the attachments of a failed test. */
export const FAILURE_ATTACHMENT = "kydrix-failure";
export const SCREENSHOT_ATTACHMENT = "kydrix-screenshot";
