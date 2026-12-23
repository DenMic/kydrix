import { useEffect, useState, type ReactElement } from "react";
import type { BoardRequirement, HistoryEntry } from "../board.js";
import { CommandLine } from "./command-line.js";
import { HistoryLine } from "./history.js";
import { PHASE_TEXTS } from "./phases.js";
import { StatusDot } from "./status-dot.js";
import { TestCard } from "./test-card.js";

const TABS = ["Summary", "Tests", "History"] as const;
type Tab = (typeof TABS)[number];

type Props = {
  readonly requirement: BoardRequirement;
  readonly history: readonly HistoryEntry[];
  readonly token: string;
  readonly onClose: () => void;
};

function Summary({ story, criteria }: BoardRequirement): ReactElement {
  if (criteria.length === 0) return <p className="muted">It is not written yet.</p>;
  return (
    <>
      <p>{story}</p>
      <h3>Acceptance criteria</h3>
      <ol className="criteria">
        {criteria.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ol>
    </>
  );
}

function TabContent({
  tab,
  requirement,
  history,
  token,
}: Props & { readonly tab: Tab }): ReactElement {
  const { id, tests } = requirement;
  switch (tab) {
    case "Summary":
      return <Summary {...requirement} />;
    case "Tests":
      if (tests.length === 0) {
        return <p className="muted">No tests yet. They come after the requirement is confirmed.</p>;
      }
      return (
        <>
          {tests.map((test) => (
            <TestCard key={test.id} test={test} token={token} />
          ))}
        </>
      );
    case "History":
      return (
        <ol className="own-history">
          {history
            .filter(({ requirements }) => requirements.includes(id))
            .map((entry) => (
              <li key={entry.seq}>
                <HistoryLine entry={entry} />
              </li>
            ))}
        </ol>
      );
  }
}

function useEscape(onEscape: () => void): void {
  useEffect(() => {
    const listen = ({ key }: KeyboardEvent): void => {
      if (key === "Escape") onEscape();
    };
    window.addEventListener("keydown", listen);
    return () => {
      window.removeEventListener("keydown", listen);
    };
  }, [onEscape]);
}

/** Everything about one requirement, beside the board. */
export function Details(props: Props): ReactElement {
  const { requirement, onClose } = props;
  const { id, title, phase, status, note, action, tests } = requirement;
  const [tab, setTab] = useState<Tab>(phase > 1 && tests.length > 0 ? "Tests" : "Summary");
  useEscape(onClose);
  return (
    <aside className="details" aria-label={title}>
      <div className="details-top">
        <StatusDot status={status} isAlone />
        <span className="card-id">{id}</span>
        <span className="muted">in {PHASE_TEXTS[phase].name}</span>
        <button type="button" className="outlined" onClick={onClose} autoFocus>
          Close
        </button>
      </div>
      <h2>{title}</h2>
      <div className="next-action">
        <strong>{action?.text ?? note}</strong>
        {action !== undefined && <CommandLine command={action.command} />}
      </div>
      <div className="segments" role="group" aria-label="Details">
        {TABS.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={tab === name}
            onClick={() => {
              setTab(name);
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="details-content">
        <TabContent {...props} tab={tab} />
      </div>
    </aside>
  );
}
