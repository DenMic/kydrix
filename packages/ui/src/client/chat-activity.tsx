import { useEffect, useState, type ReactElement } from "react";
import { activityOf, formatElapsed } from "./activity.js";
import { useChat } from "./use-chat.js";

const SECOND_MS = 1000;

function Elapsed({ since }: { readonly since: number }): ReactElement {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, SECOND_MS);
    return () => {
      clearInterval(timer);
    };
  }, []);
  return <time className="elapsed">{formatElapsed(now - since)}</time>;
}

/** Always in view above the message, for as long as the agent has something to do. */
export function Activity(): ReactElement | null {
  const { chat } = useChat();
  const { status, startedAt } = chat;
  const activity = activityOf(chat);
  if (activity === undefined) return null;
  return (
    <section className={`activity is-${status}`} aria-label="What the agent is doing">
      <span className="pulse" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <div>
        <strong>
          {status === "waiting" ? "The agent is waiting for you" : "The agent is working"}
        </strong>
        <span className="activity-text" title={activity}>
          {activity}
        </span>
      </div>
      {startedAt !== undefined && <Elapsed since={startedAt} />}
    </section>
  );
}
