import type { ReactElement } from "react";
import type { ChatEntry } from "../agent/chat.js";
import type { BoardRequirement } from "../board.js";
import { requirementsIn } from "./chat-context.js";
import { StatusDot } from "./status-dot.js";
import { useChat } from "./use-chat.js";

const ANSWERS = {
  allowed: "You allowed it.",
  denied: "You did not allow it.",
  expired: "It ended without an answer.",
} as const;

type Props = {
  readonly entry: Extract<ChatEntry, { readonly kind: "permission" }>;
  readonly requirements: readonly BoardRequirement[];
  readonly onOpen: (id: string) => void;
};

function Answered({ text, detail, answer = "expired" }: Props["entry"]): ReactElement {
  return (
    <p className="chat-step">
      <StatusDot status={answer === "allowed" ? "green" : "red"} isAlone />
      <span title={detail}>
        {text}. <span className="muted">{ANSWERS[answer]}</span>
      </span>
    </p>
  );
}

function Answers({ id }: Pick<Props["entry"], "id">): ReactElement {
  const { request } = useChat();
  const reply = (isAllowed: boolean) => () => void request({ type: "answer", id, isAllowed });
  return (
    <div className="buttons">
      <button type="button" className="primary" onClick={reply(true)}>
        Allow once
      </button>
      <button type="button" className="outlined" onClick={reply(false)}>
        Deny
      </button>
    </div>
  );
}

/** A question of the agent. Only a person at this page can answer it. */
export function Permission({ entry, requirements, onOpen }: Props): ReactElement {
  const { id, text, detail, answer } = entry;
  if (answer !== undefined) return <Answered {...entry} />;
  return (
    <section className="permission" aria-label="The agent asks for a permission">
      <strong>{text}?</strong>
      {requirementsIn(detail, requirements).map((requirement) => (
        <button
          key={requirement.id}
          type="button"
          className="outlined"
          onClick={() => {
            onOpen(requirement.id);
          }}
        >
          Read “{requirement.title}”
        </button>
      ))}
      <pre>{detail}</pre>
      <Answers id={id} />
    </section>
  );
}
