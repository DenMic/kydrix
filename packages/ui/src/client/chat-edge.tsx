import type { ReactElement } from "react";
import { MAX_WIDTH, MIN_WIDTH } from "./chat-width.js";
import { useChatWidth } from "./main-area.js";
import { trackPointer } from "./track-pointer.js";

const STEP_PX = 24;
const KEYS: Readonly<Record<string, number>> = { ArrowLeft: STEP_PX, ArrowRight: -STEP_PX };

/** The left edge of the chat: dragging it changes the width, and Escape puts it back. */
export function ChatEdge(): ReactElement {
  const { width, resize } = useChatWidth();
  return (
    <div
      className="chat-edge"
      role="separator"
      aria-orientation="vertical"
      aria-label="Width of the chat"
      aria-valuenow={width}
      aria-valuemin={MIN_WIDTH}
      aria-valuemax={MAX_WIDTH}
      title="Drag it, or use the arrow keys"
      tabIndex={0}
      onKeyDown={(event) => {
        const step = KEYS[event.key];
        if (step === undefined) return;
        event.preventDefault();
        resize(width + step);
      }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        // Without this the drag would select the text it goes over.
        event.preventDefault();
        // In a small window the chat can be narrower than the width a person chose.
        const shown = event.currentTarget.parentElement?.offsetWidth ?? width;
        trackPointer(event, {
          onMove: ({ dx }) => {
            resize(shown - dx);
          },
          onEnd: (move) => {
            if (move === undefined) resize(width);
          },
        });
      }}
    />
  );
}
