import type { ServerResponse } from "node:http";
import type { Chat } from "./agent/chat.js";
import type { BoardMessage } from "./board.js";
import { projectSignature } from "./project-signature.js";

const POLL_MS = 300;
const MINUTE_MS = 60_000;

export type BoardSource = {
  readonly dir: string;
  readonly readBoard: () => Promise<BoardMessage>;
};

function unexpected(error: unknown): BoardMessage {
  const problem = {
    code: "INTERNAL_ERROR",
    file: "kydrix ui",
    message: error instanceof Error ? error.message : String(error),
    hint: "If it does not go away, report it at https://github.com/DenMic/kydrix/issues.",
  } as const;
  return { kind: "problem", problem };
}

/** Keeps the open pages up to date. With no page open it does not touch the disk. */
export class BoardStream {
  readonly #source: BoardSource;
  readonly #pages = new Set<ServerResponse>();
  #isPolling = false;
  #timer: NodeJS.Timeout | undefined;
  #signature: string | undefined;
  #latest: string | undefined;
  #chat: string | undefined;

  constructor(source: BoardSource) {
    this.#source = source;
  }

  /** Sends the board now, and again at every change, until the page closes. */
  add(response: ServerResponse): void {
    response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" });
    response.flushHeaders();
    if (this.#latest !== undefined) response.write(this.#latest);
    if (this.#chat !== undefined) response.write(this.#chat);
    this.#pages.add(response);
    response.once("close", () => this.#pages.delete(response));
    if (this.#isPolling) return;
    this.#isPolling = true;
    void this.#poll();
  }

  /** Sends the chat on the same connection, because a browser opens only a few of them. */
  sendChat(chat: Chat): void {
    this.#chat = `event: chat\ndata: ${JSON.stringify(chat)}\n\n`;
    for (const page of this.#pages) page.write(this.#chat);
  }

  close(): void {
    clearTimeout(this.#timer);
    for (const page of this.#pages) page.end();
    this.#pages.clear();
  }

  #send(message: BoardMessage): void {
    const data = `data: ${JSON.stringify(message)}\n\n`;
    if (data === this.#latest) return;
    this.#latest = data;
    for (const page of this.#pages) page.write(data);
  }

  async #refresh(): Promise<void> {
    // The minute is part of it, because an interrupted agent leaves no trace in the files.
    const minute = String(Math.floor(Date.now() / MINUTE_MS));
    const signature = `${minute}\n${await projectSignature(this.#source.dir)}`;
    if (signature === this.#signature) return;
    this.#send(await this.#source.readBoard());
    this.#signature = signature;
  }

  async #poll(): Promise<void> {
    try {
      await this.#refresh();
    } catch (error) {
      // The page stays open and shows the error, and the next round tries again.
      this.#send(unexpected(error));
    }
    this.#isPolling = this.#pages.size > 0;
    if (this.#isPolling) this.#timer = setTimeout(() => void this.#poll(), POLL_MS);
  }
}
