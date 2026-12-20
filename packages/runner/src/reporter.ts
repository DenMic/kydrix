import type {
  Reporter,
  TestCase,
  TestError,
  TestResult,
  TestStep,
} from "@playwright/test/reporter";
import {
  FAILURE_ATTACHMENT,
  failureDetailsSchema,
  MISSING_ELEMENT,
  SCREENSHOT_ATTACHMENT,
  type RunMessage,
} from "./messages.js";

function resultOf(error: TestError | undefined): "green" | "red" | "missing-element" {
  if (error === undefined) return "green";
  return error.message?.includes(MISSING_ELEMENT) === true ? "missing-element" : "red";
}

function attemptOf(test: TestCase, { retry }: TestResult) {
  const id = test.annotations.find(({ type }) => type === "kydrix")?.description ?? "";
  return { id, browser: test.parent.project()?.name ?? "", attempt: retry + 1 };
}

function testEnd(test: TestCase, result: TestResult): RunMessage {
  const attachment = (name: string) => result.attachments.find((item) => item.name === name);
  const body = attachment(FAILURE_ATTACHMENT)?.body;
  const end = { type: "test.end", ...attemptOf(test, result) } as const;
  if (body !== undefined) {
    const failure = failureDetailsSchema.parse(JSON.parse(body.toString("utf8")));
    const screenshot = attachment(SCREENSHOT_ATTACHMENT)?.path;
    return { ...end, result: resultOf(result.error), failure, screenshot };
  }
  if (result.status === "passed") return { ...end, result: "green" };
  // Without a failed step the test stopped before or after its steps.
  const message = result.error?.message ?? `The test ended as ${result.status}.`;
  return { type: "run.error", message };
}

/** Sends the progress of the tests to the CLI, the only one that writes events and state. */
class KydrixReporter implements Reporter {
  readonly #sent: Promise<void>[] = [];
  readonly #steps = new Map<TestResult, TestStep[]>();

  #send(message: RunMessage): void {
    const sent = new Promise<void>((resolve, reject) => {
      if (process.send === undefined) throw new Error("Use `kydrix verify` to run these tests.");
      process.send(message, undefined, undefined, (error: Error | null) => {
        if (error === null) resolve();
        else reject(error);
      });
    });
    this.#sent.push(sent);
  }

  onTestBegin(test: TestCase, result: TestResult): void {
    this.#send({ type: "test.start", ...attemptOf(test, result) });
  }

  onStepBegin(test: TestCase, result: TestResult, step: TestStep): void {
    if (step.category !== "test.step") return;
    const steps = [...(this.#steps.get(result) ?? []), step];
    this.#steps.set(result, steps);
    const position = { index: steps.length, text: step.title };
    this.#send({ type: "step.start", ...attemptOf(test, result), ...position });
  }

  onStepEnd(test: TestCase, result: TestResult, step: TestStep): void {
    const index = (this.#steps.get(result) ?? []).indexOf(step) + 1;
    if (index === 0) return;
    const durationMs = Math.max(0, Math.round(step.duration));
    const ended = { index, text: step.title, result: resultOf(step.error), durationMs };
    this.#send({ type: "step.end", ...attemptOf(test, result), ...ended });
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    this.#send(testEnd(test, result));
  }

  onError(error: TestError): void {
    this.#send({ type: "run.error", message: error.message ?? "Playwright stopped." });
  }

  async onEnd(): Promise<void> {
    await Promise.all(this.#sent);
  }

  printsToStdio(): boolean {
    return false;
  }
}

// Playwright requires a default export.
// eslint-disable-next-line no-restricted-syntax
export default KydrixReporter;
