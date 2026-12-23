import { useState, type ReactElement } from "react";
import { useChat } from "./use-chat.js";

const COMMANDS = ["/kydrix-next", "/kydrix-fix", "/kydrix-status", "/kydrix-new-requirement"];
const CAN_EDIT_KEY = "kydrix-ui-can-edit";

function Topics(): ReactElement | null {
  const { topics, removeTopic } = useChat();
  if (topics.length === 0) return null;
  return (
    <ul className="topics" aria-label="The message is about">
      {topics.map(({ label }) => (
        <li key={label} className="topic">
          {label}
          <button
            type="button"
            aria-label={`Remove ${label}`}
            onClick={() => {
              removeTopic(label);
            }}
          >
            ×
          </button>
        </li>
      ))}
    </ul>
  );
}

function Commands(): ReactElement {
  const { prepare } = useChat();
  return (
    <div className="chat-commands" role="group" aria-label="Commands">
      {COMMANDS.map((command) => (
        <button
          key={command}
          type="button"
          onClick={() => {
            prepare(command);
          }}
        >
          {command}
        </button>
      ))}
    </div>
  );
}

type CanEditProps = { readonly value: boolean; readonly onChange: (value: boolean) => void };

function CanEdit({ value, onChange }: CanEditProps): ReactElement {
  return (
    <label className="can-edit">
      <input
        type="checkbox"
        checked={value}
        onChange={({ target }) => {
          window.localStorage.setItem(CAN_EDIT_KEY, String(target.checked));
          onChange(target.checked);
        }}
      />
      Edit files without asking me each time
    </label>
  );
}

/** Enter sends the message, and Shift with Enter starts a new line. */
function Draft({ onSend }: { readonly onSend: () => void }): ReactElement {
  const { draft, input, write } = useChat();
  return (
    <textarea
      ref={input}
      aria-label="Message to the agent"
      placeholder="Write, or drop a card here"
      value={draft}
      onChange={({ target }) => {
        write(target.value);
      }}
      onKeyDown={(event) => {
        const { key, shiftKey, nativeEvent } = event;
        if (key !== "Enter" || shiftKey || nativeEvent.isComposing) return;
        event.preventDefault();
        onSend();
      }}
    />
  );
}

/** Where a person writes to the agent, or stops it. */
export function Composer(): ReactElement {
  const { chat, draft, topics, error, clear, request } = useChat();
  const [canEdit, setCanEdit] = useState(
    () => window.localStorage.getItem(CAN_EDIT_KEY) === "true",
  );
  const isIdle = chat.status === "idle";
  const send = async (): Promise<void> => {
    if (!isIdle || draft.trim() === "") return;
    if (await request({ type: "send", text: draft, context: [...topics], canEdit })) clear();
  };
  return (
    <form
      className="composer"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <Commands />
      {error !== undefined && <p role="alert">{error}</p>}
      <div className="message">
        <Topics />
        <Draft onSend={() => void send()} />
        {isIdle ? (
          <button type="submit" className="primary" disabled={draft.trim() === ""}>
            Send
          </button>
        ) : (
          <button type="button" className="outlined" onClick={() => void request({ type: "stop" })}>
            Stop
          </button>
        )}
      </div>
      <CanEdit value={canEdit} onChange={setCanEdit} />
    </form>
  );
}
