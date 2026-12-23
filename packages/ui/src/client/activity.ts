import type { Chat } from "../agent/chat.js";

/** What the agent is doing now, in a few words. Undefined when it does nothing. */
export function activityOf({ status, entries }: Chat): string | undefined {
  if (status === "idle") return undefined;
  if (status === "waiting") return "It needs your answer to go on.";
  const step = entries.findLast((entry) => entry.kind === "step" && entry.status === "running");
  if (step?.kind === "step") {
    return step.agent === undefined ? step.text : `${step.agent}: ${step.text}`;
  }
  return entries.at(-1)?.kind === "agent" ? "Writing…" : "Thinking…";
}

/** Minutes and seconds, for example 1:05. */
export function formatElapsed(milliseconds: number): string {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  return `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, "0")}`;
}

/** The title of the browser tab, for a person who is looking at another one. */
export function pageTitle({ status }: Chat, project: string): string {
  switch (status) {
    case "idle":
      return project;
    case "working":
      return `… Agent working | ${project}`;
    case "waiting":
      return `(!) Agent waiting for you | ${project}`;
  }
}
