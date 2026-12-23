import { expect, test } from "vitest";
import { Conversation } from "./conversation.js";
import { readAgentLine } from "./read-agent-line.js";

const line = (value: unknown): string => JSON.stringify(value);
const says = (content: unknown, owner?: string): string =>
  line({ type: "assistant", parent_tool_use_id: owner ?? null, message: { content } });

test("reads the lines of Claude Code, and ignores the ones it does not know", () => {
  expect(readAgentLine("not JSON")).toEqual([]);
  expect(readAgentLine(line({ type: "new", subtype: "thing" }))).toEqual([]);
  expect(readAgentLine(line({ type: "system", subtype: "init", session_id: "s" }))).toEqual([
    { type: "session", id: "s" },
  ]);
  const thinking = { type: "thinking", thinking: "Hmm" };
  expect(readAgentLine(says([thinking, { type: "text", text: "Hi" }]))).toEqual([
    { type: "message", text: "Hi" },
  ]);
  expect(readAgentLine(line({ type: "result", is_error: true, errors: ["One", "Two"] }))).toEqual([
    { type: "end", error: "One\nTwo" },
  ]);
});

test("the steps of the agents of the kit carry their name, and their words stay out", () => {
  const conversation = new Conversation("/project");
  const start = { subagent_type: "kydrix-developer", prompt: "Write it" };
  const lines = [
    says([{ type: "tool_use", id: "1", name: "Agent", input: start }]),
    says([{ type: "text", text: "I start" }], "1"),
    says([{ type: "tool_use", id: "2", name: "Edit", input: { file_path: "app/a.ts" } }], "1"),
    line({
      type: "user",
      message: { content: [{ type: "tool_result", tool_use_id: "2", is_error: true }] },
    }),
  ];
  for (const update of lines.flatMap(readAgentLine)) conversation.update(update);
  expect(conversation.entries).toEqual([
    { kind: "step", id: "1", text: "Ask kydrix-developer", status: "running" },
    {
      kind: "step",
      id: "2",
      text: "Change app/a.ts",
      status: "failed",
      agent: "kydrix-developer",
    },
  ]);
});
