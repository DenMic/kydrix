import type { ReactElement } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { ChatEntry } from "../agent/chat.js";
import type { BoardRequirement } from "../board.js";
import { Permission } from "./chat-permission.js";
import { StatusDot } from "./status-dot.js";

const STEP_STATUS = { running: "yellow", done: "green", failed: "red" } as const;

type Props = {
  readonly requirements: readonly BoardRequirement[];
  readonly onOpen: (id: string) => void;
};

function Step({
  status,
  agent,
  text,
}: Extract<ChatEntry, { readonly kind: "step" }>): ReactElement {
  return (
    <p className={`chat-step is-${status}`} title={text}>
      <StatusDot status={STEP_STATUS[status]} isAlone />
      <span className="step-text">
        {agent !== undefined && <span className="card-id">{agent} </span>}
        {text}
      </span>
    </p>
  );
}

/** One thing in the conversation: a message, a step of the agent, a question or a problem. */
export function Entry({ entry, ...props }: Props & { readonly entry: ChatEntry }): ReactElement {
  switch (entry.kind) {
    case "person":
      return (
        <div className="from-person">
          {entry.context.map((label) => (
            <span key={label} className="topic">
              {label}
            </span>
          ))}
          <p>{entry.text}</p>
        </div>
      );
    case "agent":
      return (
        <div className="from-agent">
          {/* No image: the page loads nothing from outside. */}
          <Markdown remarkPlugins={[remarkGfm]} disallowedElements={["img"]}>
            {entry.text}
          </Markdown>
        </div>
      );
    case "step":
      return <Step {...entry} />;
    case "permission":
      return <Permission entry={entry} {...props} />;
    case "problem":
      return (
        <div className="chat-problem">
          <strong>{entry.text}</strong>
          <span className="muted">{entry.hint}</span>
        </div>
      );
  }
}
