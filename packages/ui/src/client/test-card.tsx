import type { ReactElement } from "react";
import type { BoardTest } from "../board.js";
import { testTopic } from "./chat-context.js";
import { StatusDot, statusOf } from "./status-dot.js";
import { useChat } from "./use-chat.js";

const RESULTS = {
  green: "green",
  red: "red",
  "missing-element": "red: an element is missing",
  invalid: "not valid",
  flaky: "not stable: it both failed and passed",
} as const;

/** The kind of data a dragged test carries: its ID. */
export const TEST_DRAG = "application/x-kydrix-test";

type Props = { readonly test: BoardTest; readonly token: string };

/** What failed, what the page showed instead, and a way to have it fixed. */
function Failure({ test, token }: Props): ReactElement | null {
  const { prepare } = useChat();
  const { id, failure } = test;
  if (failure === undefined) return null;
  const { message, browser, found, screenshot } = failure;
  return (
    <div className="failure">
      <p>{message}</p>
      <p className="muted">
        Found instead, in {browser}: {found}
      </p>
      <button
        type="button"
        className="outlined"
        onClick={() => {
          prepare(`/kydrix-fix ${id}`, testTopic(test));
        }}
      >
        Ask the agent to fix it
      </button>
      {screenshot !== undefined && (
        <img
          src={`./project/screenshot?${new URLSearchParams({ token, file: screenshot }).toString()}`}
          alt={`The page when ${id} failed`}
        />
      )}
    </div>
  );
}

/** A test as it is written, with the sentence that failed and what the page showed instead. */
export function TestCard({ test, token }: Props): ReactElement {
  const { id, title, isConfirmed, result, steps } = test;
  const outcome = result === undefined ? "not run yet" : RESULTS[result];
  const isOpen = !isConfirmed || (result !== undefined && result !== "green");
  return (
    <details
      className="test"
      open={isOpen}
      draggable
      onDragStart={({ dataTransfer }) => {
        dataTransfer.setData(TEST_DRAG, id);
      }}
    >
      <summary>
        <StatusDot status={isConfirmed ? statusOf(result) : "yellow"} />
        <span>
          <strong>{title}</strong>
          <span className="card-id">
            {id} · {isConfirmed ? outcome : "to confirm"}
          </span>
        </span>
      </summary>
      <ol className="steps">
        {steps.map((step, index) => (
          <li key={index} className={`step-${statusOf(step.result)}`}>
            {step.text}
          </li>
        ))}
      </ol>
      <Failure test={test} token={token} />
    </details>
  );
}
