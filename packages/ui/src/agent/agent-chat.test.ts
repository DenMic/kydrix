import { mkdtemp, rm } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AgentChat } from "./agent-chat.js";
import type { ChatEntry, ChatRequest } from "./chat.js";
import { installFakeClaude } from "./fake-claude.js";
import { answerPermission } from "./permission-server.js";

let dir: string;
let chat: AgentChat;
let server: Server;

const open = (): Promise<AgentChat> => {
  const address = server.address();
  const port = typeof address === "object" ? String(address?.port) : "";
  const permissions = { url: `http://127.0.0.1:${port}/`, token: "agent" };
  return AgentChat.open({ dir, permissions: () => permissions, onChange: () => undefined });
};
const message = (text: string): ChatRequest => ({
  type: "send",
  text,
  context: [],
  canEdit: false,
});
const until = (check: () => boolean): Promise<void> =>
  vi.waitFor(
    () => {
      expect(check()).toBe(true);
    },
    { timeout: 10_000, interval: 10 },
  );
const last = (): ChatEntry | undefined => chat.chat.entries.at(-1);

async function converse(request: ChatRequest): Promise<void> {
  expect(chat.handle(request)).toBe(true);
  await until(() => chat.chat.status === "idle");
}

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "kydrix-chat-"));
  await installFakeClaude(join(dir, "bin"));
  vi.stubEnv(
    "PATH",
    `${join(dir, "bin")}${process.platform === "win32" ? ";" : ":"}${process.env["PATH"] ?? ""}`,
  );
  server = createServer((request, response) => {
    void answerPermission(request, response, (asked, signal) => chat.ask(asked, signal));
  });
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  chat = await open();
});
afterEach(async () => {
  await chat.close();
  server.closeAllConnections();
  server.close();
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true, maxRetries: 10 });
});

test("sends the message with what it is about, and shows the answer", async () => {
  const context = [{ label: "REQ-CONT-01", detail: "It is red." }];
  await converse({ type: "send", text: "--help me", context, canEdit: true });
  expect(chat.chat.entries).toMatchObject([
    { kind: "person", text: "--help me", context: ["REQ-CONT-01"] },
    {
      kind: "agent",
      text: "The mode is **acceptEdits**. I received:\n\n--help me\n\nAbout REQ-CONT-01:\nIt is red.",
    },
  ]);
});

test.each([
  [true, "allow", "allowed", "done"],
  [false, "deny", "denied", "failed"],
])("only the person allows a command: %s", async (isAllowed, behavior, answer, status) => {
  chat.handle(message("confirm it"));
  await until(() => chat.chat.status === "waiting");
  expect(chat.handle(message("another"))).toBe(false);
  const question = last();
  expect(question).toMatchObject({
    text: "Confirm what you have read",
    detail: "npx kydrix confirm REQ-CONT-01",
  });
  expect(chat.handle({ type: "answer", id: question?.id ?? "", isAllowed })).toBe(true);
  await until(() => chat.chat.status === "idle");
  expect(chat.chat.entries).toMatchObject([
    { kind: "person" },
    { kind: "step", status },
    { kind: "permission", answer },
    { kind: "agent", text: `The answer is ${behavior}.` },
  ]);
  // The same question cannot have a second answer.
  expect(chat.handle({ type: "answer", id: question?.id ?? "", isAllowed: true })).toBe(false);
});

test("a stopped agent leaves the chat ready, also while it waits for a permission", async () => {
  chat.handle(message("wait"));
  await until(() => last()?.kind === "agent" && last()?.text === "I wait.");
  chat.handle({ type: "stop" });
  await until(() => chat.chat.status === "idle");
  expect(last()).toMatchObject({ kind: "problem", text: "Stopped." });

  chat.handle(message("confirm it"));
  await until(() => chat.chat.status === "waiting");
  chat.handle({ type: "stop" });
  await until(() => chat.chat.status === "idle");
  expect(chat.chat.entries).toContainEqual(expect.objectContaining({ answer: "expired" }));
});

test("says what to do when Claude Code cannot answer", async () => {
  await converse(message("fail"));
  expect(chat.chat.entries).toHaveLength(2);
  expect(last()).toMatchObject({ kind: "problem", text: "Not logged in" });
  expect(last()).toHaveProperty("hint", expect.stringContaining("run `claude` and sign in"));
  await converse(message("crash"));
  expect(last()).toMatchObject({ kind: "problem", text: "It cannot start." });
});

test("the conversations stay after the board closes, and a new one can start", async () => {
  await converse(message("first"));
  await chat.close();
  chat = await open();
  expect(chat.chat.entries).toHaveLength(2);
  chat.handle({ type: "reset" });
  expect(chat.chat).toMatchObject({ entries: [], past: [{ title: "first" }] });
  await converse(message("second"));
  const [first] = chat.chat.past;
  expect(chat.handle({ type: "open", id: first?.id ?? "" })).toBe(true);
  expect(chat.chat).toMatchObject({
    entries: [{ text: "first" }, {}],
    past: [{ title: "second" }],
  });
  expect(chat.handle({ type: "open", id: "unknown" })).toBe(false);
});
