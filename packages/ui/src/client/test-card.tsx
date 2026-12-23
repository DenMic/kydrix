import type { ReactElement } from "react";
import type { BoardTest } from "../board.js";
import { StatusDot, statusOf } from "./status-dot.js";

const RESULTS = {
  green: "green",
  red: "red",
  "missing-element": "red: an element is missing",
  invalid: "not valid",
  flaky: "not stable: it both failed and passed",
} as const;

type Props = { readonly test: BoardTest; readonly token: string };

/** A test as it is written, with the sentence that failed and what the page showed instead. */
export function TestCard({ test, token }: Props): ReactElement {
  const { id, title, isConfirmed, result, steps, failure } = test;
  const outcome = result === undefined ? "not run yet" : RESULTS[result];
  const isOpen = !isConfirmed || (result !== undefined && result !== "green");
  return (
    <details className="test" open={isOpen}>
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
      {failure !== undefined && (
        <div className="failure">
          <p>{failure.message}</p>
          <p className="muted">
            Found instead, in {failure.browser}: {failure.found}
          </p>
          {failure.screenshot !== undefined && (
            <img
              src={`./project/screenshot?${new URLSearchParams({ token, file: failure.screenshot }).toString()}`}
              alt={`The page when ${id} failed`}
            />
          )}
        </div>
      )}
    </details>
  );
}
