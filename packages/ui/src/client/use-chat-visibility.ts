import { useCallback, useState } from "react";

const HIDDEN_KEY = "kydrix-ui-chat-hidden";

/** Whether the chat is open, and how to change it. The browser remembers it. */
export function useChatVisibility(): readonly [boolean, (isOpen: boolean) => void] {
  const [isOpen, setIsOpen] = useState(() => window.localStorage.getItem(HIDDEN_KEY) !== "true");
  const show = useCallback((next: boolean) => {
    window.localStorage.setItem(HIDDEN_KEY, String(!next));
    setIsOpen(next);
  }, []);
  return [isOpen, show];
}
