import type { BoardRequirement, BoardTest } from "../board.js";
import { PHASE_TEXTS } from "./phases.js";

/** Something the next message is about, as the agent will read it. */
export type Topic = { readonly label: string; readonly detail: string };

export function requirementTopic({ id, title, phase, note }: BoardRequirement): Topic {
  return { label: id, detail: `“${title}” is in ${PHASE_TEXTS[phase].name}. ${note}.` };
}

export function testTopic({ id, title, failure }: BoardTest): Topic {
  if (failure === undefined) return { label: id, detail: `“${title}”.` };
  const { message, found, browser } = failure;
  return {
    label: `${id} red`,
    detail: `“${title}” fails. ${message}\nFound instead, in ${browser}: ${found}`,
  };
}

export const addTopic = (topics: readonly Topic[], topic: Topic): readonly Topic[] => [
  ...topics.filter(({ label }) => label !== topic.label),
  topic,
];

/** Puts a command before the text, in place of the one that was there. */
export function withCommand(draft: string, command: string): string {
  const rest = draft.startsWith("/") ? "" : draft.trim();
  return `${command} ${rest}`;
}

/** The requirements a command is about, so a person can read them before they answer. */
export function requirementsIn(
  command: string,
  requirements: readonly BoardRequirement[],
): readonly BoardRequirement[] {
  const ids = new Set(command.match(/\b(?:REQ|T)-[A-Z0-9]+-\d+\b/g));
  return requirements.filter(
    ({ id, tests }) => ids.has(id) || tests.some((test) => ids.has(test.id)),
  );
}
