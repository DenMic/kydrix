import { useEffect, useState, type ReactElement } from "react";

const COPIED_MS = 2000;

/** A command to run elsewhere, in the terminal or in the chat of the agent. */
export function CommandLine({ command }: { readonly command: string }): ReactElement {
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
    </span>
  );
}
