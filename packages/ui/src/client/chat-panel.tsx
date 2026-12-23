import { useEffect, useLayoutEffect, useRef, type DragEvent, type ReactElement } from "react";
import type { Board } from "../board.js";
import { pageTitle } from "./activity.js";
import { Activity } from "./chat-activity.js";
import { testTopic } from "./chat-context.js";
import { Composer } from "./chat-composer.js";
import { ChatEdge } from "./chat-edge.js";
import { Entry } from "./chat-entry.js";
import { TEST_DRAG } from "./test-card.js";
import { useChat } from "./use-chat.js";

const NEAR_PX = 80;
const STATES = { idle: "ready", working: "working…", waiting: "waiting for you" } as const;

type Props = {
  readonly board: Board;
  readonly onOpen: (id: string) => void;
};

function OlderChats(): ReactElement | undefined {
  const { chat, request } = useChat();
  const { status, past } = chat;
  if (past.length === 0) return undefined;
  return (
    <select
      aria-label="Older chats"
      value=""
      disabled={status !== "idle"}
      onChange={({ target }) => void request({ type: "open", id: target.value })}
    >
      <option value="">Older chats</option>
      {past.map(({ id, title }) => (
        <option key={id} value={id}>
          {title}
        </option>
      ))}
    </select>
  );
}

function Header(): ReactElement {
  const { chat, request, show } = useChat();
  const { status, entries } = chat;
  const isBusy = status !== "idle";
  return (
    <header>
      <h2>Agent</h2>
      <span className={`agent-state is-${status}`} aria-live="polite">
        {STATES[status]}
      </span>
      <OlderChats />
      <button
        type="button"
        className="outlined"
        disabled={isBusy || entries.length === 0}
        onClick={() => void request({ type: "reset" })}
      >
        New chat
      </button>
      <button
        type="button"
        className="outlined"
        aria-label="Hide chat"
        title="Hide chat"
        onClick={() => {
          show(false);
        }}
      >
        »
      </button>
    </header>
  );
}

/** What stays of a hidden chat. It still says when the agent works or needs the person. */
function Strip(): ReactElement {
  const { chat, show } = useChat();
  const { status } = chat;
  return (
    <button
      type="button"
      className={`chat-strip is-${status}`}
      onClick={() => {
        show(true);
      }}
    >
      <span aria-hidden="true">«</span> Show chat
      {status !== "idle" && <span className={`agent-state is-${status}`}>{STATES[status]}</span>}
    </button>
  );
}

/** The messages, from the oldest. It follows the last one, unless a person scrolled back. */
function Entries({ board, onOpen }: Props): ReactElement {
  const { entries } = useChat().chat;
  const list = useRef<HTMLDivElement>(null);
  const isAtEnd = useRef(true);
  useLayoutEffect(() => {
    if (isAtEnd.current) list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [entries]);
  return (
    <div
      ref={list}
      className="entries"
      role="log"
      aria-label="Conversation"
      onScroll={({ currentTarget: { scrollHeight, scrollTop, clientHeight } }) => {
        isAtEnd.current = scrollHeight - scrollTop - clientHeight < NEAR_PX;
      }}
    >
      {entries.length === 0 && (
        <p className="muted">
          Write what you want for your site. The agent works in this project with the Claude Code of
          this computer, and the board follows it.
        </p>
      )}
      {entries.map((entry) => (
        <Entry key={entry.id} entry={entry} requirements={board.requirements} onOpen={onOpen} />
      ))}
    </div>
  );
}

/** The conversation with the agent, beside the board. */
export function ChatPanel({ board, onOpen }: Props): ReactElement {
  const { chat, held, isOpen, prepare } = useChat();
  const title = pageTitle(chat, board.project);
  useEffect(() => {
    document.title = title;
  }, [title]);
  const drop = (event: DragEvent): void => {
    const id = event.dataTransfer.getData(TEST_DRAG);
    const test = board.requirements.flatMap(({ tests }) => tests).find((own) => own.id === id);
    if (test === undefined) return;
    event.preventDefault();
    prepare(undefined, testTopic(test));
  };
  return (
    <aside
      className={`chat${held === undefined ? "" : " is-target"}`}
      aria-label="Agent"
      data-chat
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes(TEST_DRAG)) event.preventDefault();
      }}
      onDrop={drop}
    >
      {isOpen ? (
        <>
          <ChatEdge />
          <Header />
          <Entries board={board} onOpen={onOpen} />
          {held !== undefined && <p className="drop-hint">Drop to talk about {held}</p>}
          <Activity />
          <Composer />
        </>
      ) : (
        <Strip />
      )}
    </aside>
  );
}
