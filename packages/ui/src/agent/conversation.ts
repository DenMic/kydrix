import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { ChatEntry, SavedChat } from "./chat.js";
import { describeTool } from "./describe-tool.js";
import type { AgentUpdate } from "./read-agent-line.js";

const MAX_ENTRIES = 400;
const helperSchema = z.object({ subagent_type: z.string() });

type Without<E> = E extends unknown ? Omit<E, "id"> : never;

/** The entries of a conversation, and how the lines of the agent change them. */
export class Conversation {
  readonly id: string;
  readonly #dir: string;
  #entries: readonly ChatEntry[];
  #session: string | undefined;
  /** The agents the main one started, by the use of the tool that started them. */
  readonly #helpers = new Map<string, string>();
  /** The message the agent is writing now. */
  #draft: string | undefined;

  constructor(dir: string, saved?: SavedChat) {
    this.#dir = dir;
    this.id = saved?.id ?? randomUUID();
    this.#session = saved?.session;
    this.#entries = saved?.entries ?? [];
    this.close();
  }

  get entries(): readonly ChatEntry[] {
    return this.#entries;
  }

  get session(): string | undefined {
    return this.#session;
  }

  get isWaiting(): boolean {
    return this.#entries.some((entry) => entry.kind === "permission" && entry.answer === undefined);
  }

  toSaved(): SavedChat {
    const session = this.#session === undefined ? {} : { session: this.#session };
    const { id } = this;
    return { version: 1, id, changedAt: Date.now(), ...session, entries: [...this.#entries] };
  }

  add(entry: Without<ChatEntry>, id: string = randomUUID()): string {
    this.#draft = undefined;
    this.#entries = [...this.#entries, { ...entry, id }].slice(-MAX_ENTRIES);
    return id;
  }

  /** Says what went wrong. Claude Code also says it as a message, which is not needed twice. */
  fail(problem: { readonly text: string; readonly hint: string }): void {
    const last = this.#entries.at(-1);
    if (last?.kind === "agent" && last.text === problem.text) {
      this.#entries = this.#entries.slice(0, -1);
    }
    this.add({ kind: "problem", ...problem });
  }

  /** The next message starts a new conversation, for example when the old one is lost. */
  forgetSession(): void {
    this.#session = undefined;
  }

  answer(id: string, answer: "allowed" | "denied" | "expired"): void {
    this.#change(id, (entry) => (entry.kind === "permission" ? { ...entry, answer } : entry));
  }

  update(update: AgentUpdate): void {
    switch (update.type) {
      case "session":
        this.#session = update.id;
        return;
      case "delta":
        this.#draft ??= this.#addDraft();
        this.#change(this.#draft, (entry) => ({ ...entry, text: entry.text + update.text }));
        return;
      case "message":
        this.#draft ??= this.#addDraft();
        this.#change(this.#draft, (entry) => ({ ...entry, text: update.text }));
        this.#draft = undefined;
        return;
      case "tool":
        this.#addStep(update);
        return;
      case "tool-end":
        this.#change(update.id, (entry) =>
          entry.kind === "step" ? { ...entry, status: update.isFailed ? "failed" : "done" } : entry,
        );
        return;
      case "end":
        return;
    }
  }

  /** Nothing goes on any more: no step runs, and no question waits for an answer. */
  close(): void {
    this.#draft = undefined;
    this.#entries = this.#entries.map((entry) => {
      if (entry.kind === "step" && entry.status === "running")
        return { ...entry, status: "failed" };
      if (entry.kind === "permission") return { ...entry, answer: entry.answer ?? "expired" };
      return entry;
    });
  }

  #addStep({ id, name, input, owner }: Extract<AgentUpdate, { readonly type: "tool" }>): void {
    const { text, detail } = describeTool(name, input, this.#dir);
    const isCommand = name === "Bash" || name === "PowerShell";
    const helper = helperSchema.safeParse(input).data?.subagent_type;
    if (helper !== undefined) this.#helpers.set(id, helper);
    const agent = owner === undefined ? undefined : this.#helpers.get(owner);
    const by = agent === undefined ? {} : { agent };
    this.add(
      { kind: "step", text: isCommand ? `Run ${detail}` : text, status: "running", ...by },
      id,
    );
  }

  #addDraft(): string {
    return this.add({ kind: "agent", text: "" });
  }

  #change(id: string, change: (entry: ChatEntry) => ChatEntry): void {
    this.#entries = this.#entries.map((entry) => (entry.id === id ? change(entry) : entry));
  }
}
