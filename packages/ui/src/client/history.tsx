import { useState, type ReactElement } from "react";
import type { HistoryEntry } from "../board.js";
import { StatusDot } from "./status-dot.js";

/** The hour as it was in the project, and the day when it is not today. */
function time(at: string): string {
  const [day = "", hour = ""] = at.split("T");
  const now = new Date();
  const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-");
  return day === today ? hour.slice(0, 5) : `${day.slice(5)} ${hour.slice(0, 5)}`;
}

export function HistoryLine({ entry }: { readonly entry: HistoryEntry }): ReactElement {
  return (
    <>
      <time dateTime={entry.at}>{time(entry.at)}</time>
      <StatusDot status={entry.status} />
      <span className="history-text">{entry.text}</span>
    </>
  );
}

type Props = {
  readonly history: readonly HistoryEntry[];
  readonly damagedLines: number;
};

/** The last thing that happened, and on request everything before it. */
export function History({ history, damagedLines }: Props): ReactElement {
  const [isOpen, setIsOpen] = useState(false);
  const [last] = history;
  return (
    <footer className="history">
      {isOpen && (
        <ol aria-label="History">
          {history.map((entry) => (
            <li key={entry.seq}>
              <HistoryLine entry={entry} />
              <span className="muted">{entry.source}</span>
            </li>
          ))}
          {history.length === 0 && <li>Nothing has happened yet.</li>}
        </ol>
      )}
      <div className="history-bar">
        <button
          type="button"
          className="outlined"
          aria-expanded={isOpen}
          onClick={() => {
            setIsOpen(!isOpen);
          }}
        >
          {isOpen ? "Close history" : "History"}
        </button>
        {last !== undefined && <HistoryLine entry={last} />}
        {damagedLines > 0 && (
          <span className="muted">
            {damagedLines} damaged {damagedLines === 1 ? "line" : "lines"} skipped in events.log
          </span>
        )}
      </div>
    </footer>
  );
}
