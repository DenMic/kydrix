import { useEffect, useState, type ReactElement } from "react";
import type { BoardRequirement, HistoryEntry } from "../board.js";
import { requirementTopic } from "./chat-context.js";
import { CommandLine } from "./command-line.js";
import { HistoryLine } from "./history.js";
import { isConfirmation } from "./next-action-control.js";
import { PHASE_TEXTS } from "./phases.js";
import { RunButton } from "./run-button.js";
import { StatusDot } from "./status-dot.js";
import { TestCard } from "./test-card.js";
import { useChat } from "./use-chat.js";

const TABS = ["Summary", "Tests", "History"] as const;
type Tab = (typeof TABS)[number];

type Props = {
  readonly requirement: BoardRequirement;
  readonly history: readonly HistoryEntry[];
  readonly token: string;
  readonly onReopen: (id: string) => void;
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
      // A dialog over the board closes first.
      const isCovered = document.querySelector("dialog[open]") !== null;
      if (key === "Escape" && !isCovered) onEscape();
    };
    window.addEventListener("keydown", listen);
    return () => {
      window.removeEventListener("keydown", listen);
    };
  }, [onEscape]);
}

/** Opens the chat on this requirement, with the command for its next step. */
function AskAgent(requirement: BoardRequirement): ReactElement {
  const { prepare } = useChat();
  const command = requirement.action?.command;
  return (
    <button
      type="button"
      className="outlined"
      onClick={() => {
        prepare(
          command?.startsWith("/") === true ? command : undefined,
          requirementTopic(requirement),
        );
      }}
    >
      Ask the agent
    </button>
  );
}

/** What to do now, and the buttons for what the board can do by itself. */
function Actions({ requirement, onReopen }: Props): ReactElement {
  const { id, phase, note, action } = requirement;
  const args = action?.args;
  return (
    <div className="next-action">
      <strong>{action?.text ?? note}</strong>
      {action !== undefined && <CommandLine command={action.command} />}
      <div className="buttons">
        {action !== undefined && args !== undefined && (
          <RunButton args={args}>
            {!isConfirmation(action)
              ? `Run kydrix ${args.join(" ")}`
              : args.length > 2
                ? "I read them, confirm"
                : "I read it, confirm"}
          </RunButton>
        )}
        {phase > 1 && (
          <button
            type="button"
            className="outlined"
            onClick={() => {
              onReopen(id);
            }}
          >
            Reopen
          </button>
        )}
        <AskAgent {...requirement} />
      </div>
    </div>
  );
}

/** The text to confirm comes first, then the tests as soon as there are some. */
function firstTab({ id, phase, action, tests }: BoardRequirement): Tab {
  const isToRead = action?.args?.includes(id) === true && isConfirmation(action);
  return phase > 1 && tests.length > 0 && !isToRead ? "Tests" : "Summary";
}

/** Everything about one requirement, beside the board. */
export function Details(props: Props): ReactElement {
  const { requirement, onClose } = props;
  const { id, title, phase, status } = requirement;
  const [tab, setTab] = useState(() => firstTab(requirement));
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
      <Actions {...props} />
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
