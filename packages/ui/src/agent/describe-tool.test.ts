import { join, resolve } from "node:path";
import { expect, test } from "vitest";
import { describeTool } from "./describe-tool.js";

const dir = resolve("project");

test("shows the changes to a file, with its place in the project", () => {
  const input = { file_path: join(dir, "a.ts"), old_string: "one\ntwo", new_string: "three" };
  expect(describeTool("Edit", input, dir)).toEqual({
    text: "Change a.ts",
    detail: "- one\n- two\n+ three",
  });
});

test("a person sees the whole command they allow, and not all of a long file", () => {
  const long = "x".repeat(10_000);
  expect(describeTool("Bash", { command: long }, dir).detail).toBe(long);
  expect(describeTool("Write", { content: long }, dir).detail.length).toBeLessThan(7000);
});

test("describes also the tools it does not know", () => {
  expect(describeTool("mcp__mail__send", { to: "Ada" }, dir)).toEqual({
    text: "Use mcp__mail__send",
    detail: '{\n  "to": "Ada"\n}',
  });
  expect(describeTool("Bash", "not an object", dir).detail).toBe("");
});
