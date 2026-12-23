import { expect, test } from "vitest";
import type { Chat, ChatEntry } from "../agent/chat.js";
import { activityOf, formatElapsed, pageTitle } from "./activity.js";

const chat = (status: Chat["status"], ...entries: ChatEntry[]): Chat => ({
  status,
  entries,
  past: [],
});
const person: ChatEntry = { kind: "person", id: "1", text: "Go", context: [] };
const step: ChatEntry = { kind: "step", id: "2", text: "Read a.ts", status: "running" };

test("says what the agent does, at every moment", () => {
  expect(activityOf(chat("idle", person))).toBeUndefined();
  expect(activityOf(chat("working", person))).toBe("Thinking…");
  expect(activityOf(chat("working", person, { kind: "agent", id: "3", text: "I" }))).toBe(
    "Writing…",
  );
  expect(activityOf(chat("working", person, step))).toBe("Read a.ts");
  expect(activityOf(chat("working", { ...step, agent: "kydrix-developer" }))).toBe(
    "kydrix-developer: Read a.ts",
  );
  expect(activityOf(chat("working", { ...step, status: "done" }))).toBe("Thinking…");
  expect(activityOf(chat("waiting", step))).toBe("It needs your answer to go on.");
});

test("shows for how long, also when the clock moves back", () => {
  expect(formatElapsed(65_400)).toBe("1:05");
  expect(formatElapsed(-10)).toBe("0:00");
});

test("the title of the tab changes only while the agent is busy", () => {
  expect(pageTitle(chat("idle"), "contacts")).toBe("contacts");
  expect(pageTitle(chat("waiting"), "contacts")).toBe("(!) Agent waiting for you | contacts");
});
