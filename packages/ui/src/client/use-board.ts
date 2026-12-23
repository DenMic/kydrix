import type { Problem } from "@kydrix/core";
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import type { Chat } from "../agent/chat.js";
import type { Board, BoardMessage } from "../board.js";
import { EMPTY_CHAT } from "./use-chat.js";

export type Connection = {
  /** The last board received. It stays on screen when something goes wrong. */
  readonly board?: Board;
  readonly problem?: Problem;
  readonly isConnected: boolean;
};

const phasesOf = (board: Board | undefined): string =>
  board?.requirements.map(({ id, phase }) => `${id}:${String(phase)}`).join() ?? "";

/** Makes the cards travel to their new phase, where the browser can and the person wants it. */
function update(hasMoves: boolean, change: () => void): void {
  const isStill = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!hasMoves || isStill || !("startViewTransition" in document)) change();
  else
    document.startViewTransition(() => {
      flushSync(change);
    });
}

/** Follows the project through the server of `kydrix ui`. */
export function useBoard(token: string): readonly [Connection, Chat] {
  const [connection, setConnection] = useState<Connection>({ isConnected: true });
  const [chat, setChat] = useState(EMPTY_CHAT);
  useEffect(() => {
    const source = new EventSource(`./project/board?token=${encodeURIComponent(token)}`);
    let latest: Board | undefined;
    source.onmessage = ({ data }: MessageEvent<string>) => {
      // The server is part of the same package, so both sides share the type.
      const message = JSON.parse(data) as BoardMessage;
      if (message.kind === "problem") {
        const { problem } = message;
        setConnection((before) => ({ ...before, problem, isConnected: true }));
        return;
      }
      const { board } = message;
      const hasMoves = latest !== undefined && phasesOf(latest) !== phasesOf(board);
      latest = board;
      update(hasMoves, () => {
        setConnection({ board, isConnected: true });
      });
    };
    source.addEventListener("chat", ({ data }: MessageEvent<string>) => {
      setChat(JSON.parse(data) as Chat);
    });
    // The browser tries again by itself, unless the server refused the token.
    source.onerror = () => {
      setConnection((before) => ({ ...before, isConnected: false }));
    };
    return () => {
      source.close();
    };
  }, [token]);
  return [connection, chat];
}
