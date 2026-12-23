import { z } from "zod";

const text = z.string();

/** One thing in the conversation, from the oldest. */
const entrySchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("person"), id: text, text, context: z.array(text) }),
  z.object({ kind: z.literal("agent"), id: text, text }),
  z.object({
    kind: z.literal("step"),
    id: text,
    text,
    /** The agent of the kit that did it. Absent for the main one. */
    agent: text.optional(),
    status: z.enum(["running", "done", "failed"]),
  }),
  z.object({
    kind: z.literal("permission"),
    id: text,
    /** What the agent wants to do, in a few words. */
    text,
    /** The whole command, or the change to the file. */
    detail: text,
    /** Expired: the agent stopped waiting before the person answered. */
    answer: z.enum(["allowed", "denied", "expired"]).optional(),
  }),
  z.object({ kind: z.literal("problem"), id: text, text, hint: text }),
]);

export type ChatEntry = z.infer<typeof entrySchema>;

/** A conversation as it is kept between two starts of the board. */
export const savedChatSchema = z.object({
  version: z.literal(1),
  id: z.uuid(),
  /** When it changed the last time, in milliseconds. */
  changedAt: z.number(),
  /** The name Claude Code gives to the conversation. Absent before its first answer. */
  session: text.optional(),
  entries: z.array(entrySchema),
});

export type SavedChat = z.infer<typeof savedChatSchema>;

/** An older conversation, to go back to. */
export type PastChat = { readonly id: string; readonly title: string };

export type Chat = {
  /** Waiting: the agent needs an answer from the person to go on. */
  readonly status: "idle" | "working" | "waiting";
  /** When the agent received the last message, in milliseconds. Absent when it is idle. */
  readonly startedAt?: number;
  readonly entries: readonly ChatEntry[];
  /** The other conversations started from the board, from the newest. */
  readonly past: readonly PastChat[];
};

const MAX_TEXT = 20_000;

/** What the page can ask to the chat. */
export const chatRequestSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("send"),
    text: text.trim().min(1).max(MAX_TEXT),
    /** The requirements and the tests the message is about. */
    context: z.array(z.object({ label: text.max(200), detail: text.max(MAX_TEXT) })).max(20),
    /** True when the agent can change files without asking. The guard of the kit still applies. */
    canEdit: z.boolean(),
  }),
  z.object({ type: z.literal("answer"), id: text, isAllowed: z.boolean() }),
  z.object({ type: z.literal("stop") }),
  z.object({ type: z.literal("reset") }),
  /** Goes back to an older conversation. */
  z.object({ type: z.literal("open"), id: text }),
]);

export type ChatRequest = z.infer<typeof chatRequestSchema>;
export type ChatMessage = Extract<ChatRequest, { readonly type: "send" }>;
