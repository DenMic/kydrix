import { expect, test } from "vitest";
import type { BoardRequirement, BoardTest } from "../board.js";
import {
  addTopic,
  requirementsIn,
  requirementTopic,
  testTopic,
  withCommand,
} from "./chat-context.js";

const login: BoardTest = {
  id: "T-CONT-01",
  title: "It sends",
  file: "contacts.md",
  line: 1,
  isConfirmed: true,
  steps: [],
};
const contact: BoardRequirement = {
  id: "REQ-CONT-01",
  title: "Sending a message",
  phase: 3,
  status: "red",
  note: "1 of 1 tests red",
  story: "",
  criteria: [],
  tests: [login],
  isAgentWorking: false,
};

test("tells the agent what a card and a red test are about", () => {
  expect(requirementTopic(contact)).toEqual({
    label: "REQ-CONT-01",
    detail: "“Sending a message” is in Development. 1 of 1 tests red.",
  });
  const failure = { message: "No text.", found: "Nothing", browser: "chromium" };
  expect(testTopic({ ...login, failure })).toEqual({
    label: "T-CONT-01 red",
    detail: "“It sends” fails. No text.\nFound instead, in chromium: Nothing",
  });
});

test("the same card is in the message only once", () => {
  const topic = { label: "REQ-CONT-01", detail: "new" };
  expect(addTopic([{ label: "REQ-CONT-01", detail: "old" }], topic)).toEqual([topic]);
});

test("a command goes before the text, and takes the place of another command", () => {
  expect(withCommand("", "/kydrix-next")).toBe("/kydrix-next ");
  expect(withCommand("a page with the prices", "/kydrix-new-requirement")).toBe(
    "/kydrix-new-requirement a page with the prices",
  );
  expect(withCommand("/kydrix-next ", "/kydrix-status")).toBe("/kydrix-status ");
});

test("finds what a person has to read before they confirm", () => {
  expect(requirementsIn("npx kydrix confirm T-CONT-01", [contact])).toEqual([contact]);
  expect(requirementsIn("npx kydrix confirm REQ-CONT-01", [contact])).toEqual([contact]);
  expect(requirementsIn("npx kydrix confirm REQ-CONT-010", [contact])).toEqual([]);
});
