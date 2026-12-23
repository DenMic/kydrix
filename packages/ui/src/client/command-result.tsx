import type { ReactElement } from "react";
import { StatusDot } from "./status-dot.js";
import { useCommands } from "./use-commands.js";

/** What the command in progress is, and then how it ended. */
export function CommandResult(): ReactElement {
  const { running, finished, dismiss } = useCommands();
  return (
    <div role="status">
      {running !== undefined && (
        <div className="notice is-calm">
          <StatusDot status="yellow" />
          <strong>
            Running <code>{running}</code>…
          </strong>
        </div>
      )}
      {finished !== undefined && (
        <div className={`notice${finished.isGreen ? " is-calm" : ""}`}>
          <StatusDot status={finished.isGreen ? "green" : "red"} />
          <strong>
            <code>{finished.command}</code> {finished.isGreen ? "is done." : "found problems."}
          </strong>
          <button type="button" className="outlined" onClick={dismiss}>
            Close result
          </button>
          {finished.problems.length > 0 && (
            <ul className="problems">
              {finished.problems.map(({ file, line, message, hint }, index) => (
                <li key={index}>
                  <code>{line === undefined ? file : `${file}:${String(line)}`}</code>
                  <p>{message}</p>
                  <p className="muted">{hint}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
