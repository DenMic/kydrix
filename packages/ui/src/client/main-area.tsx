import {
  createContext,
  useContext,
  useMemo,
  useState,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
} from "react";
import { clampWidth, DEFAULT_WIDTH, HIDDEN_WIDTH, parseWidth } from "./chat-width.js";
import { useChat } from "./use-chat.js";

const WIDTH_KEY = "kydrix-ui-chat-width";

type ChatWidth = { readonly width: number; readonly resize: (width: number) => void };

const WidthContext = createContext<ChatWidth>({ width: DEFAULT_WIDTH, resize: () => undefined });

export const useChatWidth = (): ChatWidth => useContext(WidthContext);

/**
 * The board, the details and the chat, side by side. The width of the chat is only here, so the
 * board and the conversation do not render again while a person drags the edge.
 */
export function MainArea({ children }: { readonly children: ReactNode }): ReactElement {
  const { isOpen } = useChat();
  const [width, setWidth] = useState(() => parseWidth(window.localStorage.getItem(WIDTH_KEY)));
  const value = useMemo(() => {
    const resize = (next: number): void => {
      const valid = clampWidth(next);
      window.localStorage.setItem(WIDTH_KEY, String(valid));
      setWidth(valid);
    };
    return { width, resize };
  }, [width]);
  // The types of React do not know the variables of CSS.
  const style = {
    "--chat-width": `${String(isOpen ? width : HIDDEN_WIDTH)}px`,
  } as CSSProperties;
  return (
    <WidthContext value={value}>
      <main style={style}>{children}</main>
    </WidthContext>
  );
}
