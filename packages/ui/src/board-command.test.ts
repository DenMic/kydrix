import { expect, test } from "vitest";
import { isBoardCommand } from "./board-command.js";

test.each([
  [["docs", "check"]],
  [["tests", "check"]],
  [["verify"]],
  [["confirm", "REQ-CONT-01"]],
  [["confirm", "T-CONT-01", "T-CONT-02"]],
  [["reopen", "REQ-CONT-01"]],
])("the board can run %j", (args) => {
  expect(isBoardCommand(args)).toBe(true);
});

test.each([
  [undefined],
  ["verify"],
  [[]],
  [["init", "."]],
  [["docs"]],
  [["docs", "check", "--json"]],
  [["verify", "--no-retries"]],
  [["confirm"]],
  [["confirm", "--help"]],
  [["confirm", "REQ-CONT-01", "; rm -rf ."]],
  [["reopen", "REQ-CONT-01", "--new"]],
  [["reopen", "T-CONT-01"]],
  [["reopen", ["REQ-CONT-01"]]],
])("the board cannot run %j", (args) => {
  expect(isBoardCommand(args)).toBe(false);
});
