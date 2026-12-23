import { useChat } from "./use-chat.js";
import { useEffect, useState, type ReactElement } from "react";

const COPIED_MS = 2000;

/** A command to copy in the terminal, or to send to the agent when it is one of its own. */
export function CommandLine({ command }: { readonly command: string }): ReactElement {
  const { prepare } = useChat();
  const [isCopied, setIsCopied] = useState(false);
  useEffect(() => {
    if (!isCopied) return undefined;
    const timer = setTimeout(() => {
      setIsCopied(false);
    }, COPIED_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [isCopied]);
  const copy = async (): Promise<void> => {
    await navigator.clipboard.writeText(command);
    setIsCopied(true);
  };
  return (
    <span className="command">
      <code>{command}</code>
      <button type="button" onClick={() => void copy()} aria-label={`Copy ${command}`}>
        {isCopied ? "Copied" : "Copy"}
      </button>
      {command.startsWith("/") && (
        <button
          type="button"
          aria-label={`Write ${command} in the chat`}
          onClick={() => {
            prepare(command);
          }}
        >
          To the chat
        </button>
      )}
    </span>
  );
}
