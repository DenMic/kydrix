import type { Chat, ChatMessage, ChatRequest, PastChat, SavedChat } from "./chat.js";
import { readChats, writeChat } from "./chat-file.js";
import { Conversation } from "./conversation.js";
import { describeTool } from "./describe-tool.js";
import { findClaude, type Program } from "./find-claude.js";
import type { AskPerson } from "./permission-server.js";
import type { AgentUpdate } from "./read-agent-line.js";
import { runAgent, type AgentRun } from "./run-agent.js";

/** The text of the agent comes in small pieces: the page does not need each of them. */
const PUBLISH_MS = 50;

export type AgentChatOptions = {
  readonly dir: string;
  readonly permissions: () => { readonly url: string; readonly token: string };
  readonly onChange: (chat: Chat) => void;
};

const MAX_TITLE = 60;

const MISSING = {
  text: "Claude Code is not installed on this computer.",
  hint: "Install it from https://code.claude.com, then send the message again.",
} as const;

function failure(error: string): { readonly text: string; readonly hint: string } {
  const isSignedOut = /log(ged)? ?in|authenticat|api key/i.test(error);
  if (isSignedOut) {
    const hint = "Open a terminal, run `claude` and sign in. Then send the message again.";
    return { text: error, hint };
  }
  if (/\blimit\b/i.test(error)) {
    return { text: error, hint: "It is a limit of your Claude account. Try again later." };
  }
  return { text: error, hint: "Send the message again, or start a new chat." };
}

/** The message, with what it is about after it, because a command must come first. */
const toPrompt = ({ text, context }: ChatMessage): string =>
  [text, ...context.map(({ label, detail }) => `About ${label}:\n${detail}`)].join("\n\n");

function toPast({ id, entries }: SavedChat): PastChat {
  const first = entries.find(({ kind }) => kind === "person")?.text ?? "Chat";
  return { id, title: first.length > MAX_TITLE ? `${first.slice(0, MAX_TITLE)}…` : first };
}

/** The conversation between the person at the board and the Claude Code of their computer. */
export class AgentChat {
  readonly #options: AgentChatOptions;
  readonly #questions = new Map<string, (isAllowed: boolean) => void>();
  #saved: readonly SavedChat[];
  #conversation: Conversation;
  #run: AgentRun | undefined;
  #isBusy = false;
  #startedAt = 0;
  /** Ends when the last message has its answer, and the conversation is saved. */
  #sending: Promise<void> | undefined;
  #isStopped = false;
  #timer: NodeJS.Timeout | undefined;

  private constructor(options: AgentChatOptions, saved: readonly SavedChat[]) {
    this.#options = options;
    this.#saved = saved;
    this.#conversation = new Conversation(options.dir, saved[0]);
  }

  /** Goes on from the last conversation of the project. */
  static async open(options: AgentChatOptions): Promise<AgentChat> {
    return new AgentChat(options, await readChats(options.dir));
  }

  get chat(): Chat {
    const { id, entries, isWaiting } = this.#conversation;
    const past = this.#saved.filter((saved) => saved.id !== id).map(toPast);
    if (!this.#isBusy) return { status: "idle", entries, past };
    const status = isWaiting ? "waiting" : "working";
    return { status, startedAt: this.#startedAt, entries, past };
  }

  /** False when the chat cannot do it now. */
  handle(request: ChatRequest): boolean {
    switch (request.type) {
      case "send":
        if (this.#isBusy) return false;
        this.#isBusy = true;
        this.#startedAt = Date.now();
        this.#sending = this.#send(request);
        return true;
      case "answer": {
        const resolve = this.#questions.get(request.id);
        resolve?.(request.isAllowed);
        return resolve !== undefined;
      }
      case "stop":
        this.#stop();
        return true;
      case "reset":
        return this.#show(undefined);
      case "open": {
        const saved = this.#saved.find(({ id }) => id === request.id);
        return saved !== undefined && this.#show(saved);
      }
    }
  }

  /** Shows the question in the chat and waits for the person. */
  readonly ask: AskPerson = ({ tool, input }, signal) => {
    if (!this.#isBusy || signal.aborted) return Promise.resolve(false);
    const described = describeTool(tool, input, this.#options.dir);
    const id = this.#conversation.add({ kind: "permission", ...described });
    this.#publish();
    return new Promise((resolve) => {
      const settle = (answer: "allowed" | "denied" | "expired"): void => {
        if (!this.#questions.delete(id)) return;
        this.#conversation.answer(id, answer);
        this.#publish();
        resolve(answer === "allowed");
      };
      this.#questions.set(id, (isAllowed) => {
        settle(isAllowed ? "allowed" : "denied");
      });
      signal.addEventListener("abort", () => {
        settle("expired");
      });
    });
  };

  #show(saved: SavedChat | undefined): boolean {
    if (this.#isBusy) return false;
    this.#conversation = new Conversation(this.#options.dir, saved);
    this.#publish();
    return true;
  }

  /** Stops the agent, before the board closes. */
  async close(): Promise<void> {
    this.#stop();
    await this.#sending;
    clearTimeout(this.#timer);
  }

  #stop(): void {
    this.#isStopped = true;
    this.#run?.stop();
  }

  async #send(message: ChatMessage): Promise<void> {
    const conversation = this.#conversation;
    this.#isStopped = false;
    const context = message.context.map(({ label }) => label);
    conversation.add({ kind: "person", text: message.text, context });
    this.#publish();
    try {
      await this.#converse(message, conversation);
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      conversation.fail(failure(text));
    }
    this.#run = undefined;
    conversation.close();
    await this.#save(conversation.toSaved());
    this.#isBusy = false;
    this.#publish();
  }

  async #converse(message: ChatMessage, conversation: Conversation): Promise<void> {
    const program = await findClaude(process.env);
    if (program === undefined) {
      conversation.fail(MISSING);
      return;
    }
    const error = this.#isStopped ? undefined : await this.#runAgent(message, program);
    if (this.#isStopped) conversation.fail({ text: "Stopped.", hint: "The agent waits for you." });
    else if (error !== undefined) conversation.fail(failure(error));
  }

  /** Follows the agent to its end. The text says what went wrong, if something did. */
  async #runAgent(message: ChatMessage, program: Program): Promise<string | undefined> {
    const conversation = this.#conversation;
    const { dir, permissions } = this.#options;
    const { session } = conversation;
    const starts = new Set<string>();
    const ends: Extract<AgentUpdate, { readonly type: "end" }>[] = [];
    this.#run = runAgent({
      program,
      dir,
      session,
      prompt: toPrompt(message),
      canEdit: message.canEdit,
      permissions: permissions(),
      onUpdate: (update) => {
        if (update.type === "session") starts.add(update.id);
        if (update.type === "end") ends.push(update);
        conversation.update(update);
        this.#publish();
      },
    });
    const { exitCode, stderr } = await this.#run.finished;
    if (starts.size === 0) conversation.forgetSession();
    const end = ends.at(-1);
    if (end !== undefined) return end.error;
    // The warnings about the settings come before it.
    const [error] = /^Error: .*/ms.exec(stderr) ?? [stderr];
    return error || `Claude Code ended with the code ${String(exitCode)}.`;
  }

  async #save(saved: SavedChat): Promise<void> {
    this.#saved = [saved, ...this.#saved.filter(({ id }) => id !== saved.id)];
    try {
      await writeChat(this.#options.dir, saved);
    } catch {
      // The conversation stays on the page. It only does not survive the end of the board.
    }
  }

  #publish(): void {
    this.#timer ??= setTimeout(() => {
      this.#timer = undefined;
      this.#options.onChange(this.chat);
    }, PUBLISH_MS);
  }
}
