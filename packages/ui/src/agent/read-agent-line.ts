import { z } from "zod";

/** What a line of Claude Code changes in the conversation. */
export type AgentUpdate =
  | { readonly type: "session"; readonly id: string }
  /** A piece of the message being written. */
  | { readonly type: "delta"; readonly text: string }
  /** A whole message. It takes the place of its pieces. */
  | { readonly type: "message"; readonly text: string }
  | {
      readonly type: "tool";
      readonly id: string;
      readonly name: string;
      readonly input: unknown;
      /** The use of the tool that started the agent, when it is not the main one. */
      readonly owner?: string;
    }
  | { readonly type: "tool-end"; readonly id: string; readonly isFailed: boolean }
  | { readonly type: "end"; readonly error?: string };

const blockSchema = z.union([
  z.object({ type: z.literal("text"), text: z.string() }),
  z.object({ type: z.literal("tool_use"), id: z.string(), name: z.string(), input: z.unknown() }),
  z.object({
    type: z.literal("tool_result"),
    tool_use_id: z.string(),
    is_error: z.boolean().optional(),
  }),
  // Thinking, images and what future versions add.
  z.object({ type: z.string() }).transform(() => undefined),
]);

const parent = z.string().nullish();
const message = z.object({ content: z.union([z.string(), z.array(blockSchema)]) });

const lineSchema = z.union([
  z.object({ type: z.literal("system"), subtype: z.literal("init"), session_id: z.string() }),
  z.object({
    type: z.literal("stream_event"),
    parent_tool_use_id: parent,
    event: z.object({
      type: z.literal("content_block_delta"),
      delta: z.object({ type: z.literal("text_delta"), text: z.string() }),
    }),
  }),
  z.object({ type: z.enum(["assistant", "user"]), parent_tool_use_id: parent, message }),
  z.object({
    type: z.literal("result"),
    is_error: z.boolean(),
    result: z.string().optional(),
    errors: z.array(z.string()).optional(),
  }),
]);

type Message = Extract<z.infer<typeof lineSchema>, { readonly type: "assistant" | "user" }>;

function readMessage({ type, parent_tool_use_id: owner, message }: Message): AgentUpdate[] {
  const { content } = message;
  if (typeof content === "string") return [];
  // The agents the main one asks for help show what they do, and not what they say.
  const isSpoken = type === "assistant" && typeof owner !== "string";
  const by = typeof owner === "string" ? { owner } : {};
  return content.flatMap((block): AgentUpdate[] => {
    switch (block?.type) {
      case undefined:
        return [];
      case "text":
        return isSpoken ? [{ type: "message", text: block.text }] : [];
      case "tool_use":
        return [{ type: "tool", id: block.id, name: block.name, input: block.input, ...by }];
      case "tool_result":
        return [{ type: "tool-end", id: block.tool_use_id, isFailed: block.is_error === true }];
    }
  });
}

/** Reads a line of `--output-format stream-json`. What it does not know changes nothing. */
export function readAgentLine(line: string): readonly AgentUpdate[] {
  let json: unknown;
  try {
    json = JSON.parse(line);
  } catch {
    return [];
  }
  const parsed = lineSchema.safeParse(json);
  if (!parsed.success) return [];
  const { data } = parsed;
  switch (data.type) {
    case "system":
      return [{ type: "session", id: data.session_id }];
    case "stream_event":
      if (typeof data.parent_tool_use_id === "string") return [];
      return [{ type: "delta", text: data.event.delta.text }];
    case "assistant":
    case "user":
      return readMessage(data);
    case "result": {
      if (!data.is_error) return [{ type: "end" }];
      const error = data.errors?.join("\n") ?? data.result;
      return [{ type: "end", error: error ?? "The agent stopped because of an error." }];
    }
  }
}
