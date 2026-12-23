import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import { flushSync } from "react-dom";
import type { Chat, ChatRequest } from "../agent/chat.js";
import { addTopic, withCommand, type Topic } from "./chat-context.js";
import { useChatVisibility } from "./use-chat-visibility.js";

export type ChatControls = {
  readonly chat: Chat;
  readonly isOpen: boolean;
  readonly show: (isOpen: boolean) => void;
  /** The message a person is writing. */
  readonly draft: string;
  readonly topics: readonly Topic[];
  /** The card a person holds over the chat. */
  readonly held: string | undefined;
  readonly input: RefObject<HTMLTextAreaElement | null>;
  /** Why the last request did not arrive. */
  readonly error: string | undefined;
  readonly write: (draft: string) => void;
  readonly hold: (id: string | undefined) => void;
  /** Prepares a message for the person to read and send, in the open chat. */
  readonly prepare: (command: string | undefined, topic?: Topic) => void;
  readonly removeTopic: (label: string) => void;
  readonly request: (request: ChatRequest) => Promise<boolean>;
  readonly clear: () => void;
};

export const EMPTY_CHAT: Chat = { status: "idle", entries: [], past: [] };

const nothing = (): void => undefined;

export const ChatContext = createContext<ChatControls>({
  chat: EMPTY_CHAT,
  isOpen: true,
  show: nothing,
  draft: "",
  topics: [],
  held: undefined,
  input: { current: null },
  error: undefined,
  write: nothing,
  hold: nothing,
  prepare: nothing,
  removeTopic: nothing,
  request: () => Promise.resolve(false),
  clear: nothing,
});

export const useChat = (): ChatControls => useContext(ChatContext);

/** Undefined when the server took the request, or else why it did not. */
async function post(token: string, request: ChatRequest): Promise<string | undefined> {
  try {
    const response = await fetch(`./project/chat?token=${encodeURIComponent(token)}`, {
      method: "POST",
      body: JSON.stringify(request),
    });
    return response.ok ? undefined : await response.text();
  } catch {
    return "The board has no answer. Check that `npx kydrix ui` is still running.";
  }
}

type Message = Pick<
  ChatControls,
  "draft" | "topics" | "input" | "write" | "prepare" | "removeTopic" | "clear"
>;

/** The message being written. Every part of the board can add something to it. */
function useMessage(show: ChatControls["show"]): Message {
  const [draft, write] = useState("");
  const [topics, setTopics] = useState<readonly Topic[]>([]);
  const input = useRef<HTMLTextAreaElement>(null);
  const prepare = useCallback(
    (command: string | undefined, topic?: Topic) => {
      if (command !== undefined) write((before) => withCommand(before, command));
      if (topic !== undefined) setTopics((before) => addTopic(before, topic));
      // The field must be on the page before it can have the focus.
      flushSync(() => {
        show(true);
      });
      input.current?.focus();
    },
    [show],
  );
  const removeTopic = useCallback((label: string) => {
    setTopics((before) => before.filter((topic) => topic.label !== label));
  }, []);
  const clear = useCallback(() => {
    write("");
    setTopics([]);
  }, []);
  return useMemo(
    () => ({ draft, topics, input, write, prepare, removeTopic, clear }),
    [draft, topics, prepare, removeTopic, clear],
  );
}

/** Connects the chat of the page to the agent, through the server of `kydrix ui`. */
export function useChatControls(token: string, chat: Chat): ChatControls {
  const [isOpen, show] = useChatVisibility();
  const message = useMessage(show);
  const [held, hold] = useState<string>();
  const [error, setError] = useState<string>();
  const request = useCallback(
    async (wanted: ChatRequest): Promise<boolean> => {
      const problem = await post(token, wanted);
      setError(problem);
      return problem === undefined;
    },
    [token],
  );
  return useMemo(
    () => ({ ...message, chat, isOpen, show, held, hold, error, request }),
    [message, chat, isOpen, show, held, error, request],
  );
}
