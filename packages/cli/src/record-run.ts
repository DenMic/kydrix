import { copyFile, mkdir, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { projectFiles } from "@kydrix/core";
import type { RunMessage, TestEnd, TestPlan } from "@kydrix/runner";
import type { Project } from "./record-command.js";

/** Name of the screenshot of a failed attempt, or undefined when the attempt has none. */
export function screenshotPath(end: TestEnd): string | undefined {
  const { id, browser, attempt, failure, screenshot } = end;
  if (failure === undefined || screenshot === undefined) return undefined;
  const name = `${id}-step-${String(failure.step)}-${browser}-${String(attempt)}.png`;
  return `.kydrix/report/${name}`;
}

/** Removes the screenshots of the previous run, which the new report would not mention. */
export async function prepareReport(dir: string): Promise<void> {
  const { report } = projectFiles(dir);
  await mkdir(report, { recursive: true });
  const images = (await readdir(report)).filter((name) => /^T-.*\.png$/.test(name));
  await Promise.all(images.map((name) => rm(join(report, name))));
}

type Recorder = {
  readonly messages: readonly RunMessage[];
  readonly onMessage: (message: RunMessage) => void;
  /** Resolves when every message received so far is in the log. */
  readonly written: () => Promise<void>;
};

type AttemptMessage = Exclude<RunMessage, { type: "run.error" }>;

function toEvent(
  message: AttemptMessage,
  plans: readonly TestPlan[],
): Parameters<Project["writeEvent"]>[0] {
  const { id: test, browser, attempt } = message;
  if (message.type === "test.start")
    return { type: message.type, test, data: { browser, attempt } };
  if (message.type === "test.end") {
    const data = { browser, attempt, result: message.result, screenshot: screenshotPath(message) };
    return { type: message.type, test, data };
  }
  const { index, text } = message;
  const plan = plans.find(({ id }) => id === test);
  const line = plan?.steps[index - 1]?.line ?? 1;
  const step = { index, text, pos: `${plan?.file ?? ""}:${String(line)}` };
  if (message.type === "step.start") return { type: message.type, test, data: step };
  const { result, durationMs } = message;
  return { type: message.type, test, data: { ...step, result, durationMs } };
}

/** Writes what happens in the browser to the event log, one message after the other. */
export function recordRun(
  { dir, writeEvent }: Pick<Project, "dir" | "writeEvent">,
  plans: readonly TestPlan[],
): Recorder {
  const messages: RunMessage[] = [];
  let last = Promise.resolve();

  async function write(message: AttemptMessage): Promise<void> {
    if (message.type === "test.end" && message.screenshot !== undefined) {
      const path = screenshotPath(message);
      if (path !== undefined) await copyFile(message.screenshot, join(dir, path));
    }
    await writeEvent(toEvent(message, plans));
  }

  const onMessage = (message: RunMessage): void => {
    messages.push(message);
    if (message.type === "run.error") return;
    last = last.then(() => write(message));
    // written() reports the error; this only tells Node that somebody will.
    last.catch(() => undefined);
  };
  return { messages, onMessage, written: () => last };
}
