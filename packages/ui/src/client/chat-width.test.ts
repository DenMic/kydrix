import { expect, test } from "vitest";
import { clampWidth, DEFAULT_WIDTH, MAX_WIDTH, MIN_WIDTH, parseWidth } from "./chat-width.js";

test("the chat is never too narrow to write in, nor wider than its limit", () => {
  expect(clampWidth(500.4)).toBe(500);
  expect(clampWidth(10)).toBe(MIN_WIDTH);
  expect(clampWidth(5000)).toBe(MAX_WIDTH);
});

test.each([null, "", "wide", "NaN"])(
  "without a valid saved width it starts as usual: %s",
  (text) => {
    expect(parseWidth(text)).toBe(DEFAULT_WIDTH);
  },
);

test("reads the saved width again", () => {
  expect(parseWidth("480")).toBe(480);
  expect(parseWidth("1")).toBe(MIN_WIDTH);
});
