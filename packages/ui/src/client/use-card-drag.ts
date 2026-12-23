import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { Phase } from "@kydrix/core";
import { PHASES } from "./phases.js";
import { trackPointer, type Move } from "./track-pointer.js";

export type Drop = {
  readonly id: string;
  readonly phase: Phase;
  /** How many of the other cards of the phase are above it. */
  readonly index: number;
};

/** Where the card was in the window when the drag started. */
type Place = Pick<DOMRect, "left" | "top" | "width" | "height">;

export type Dragged = Move & {
  readonly place: Place;
  readonly id: string;
  readonly over: Phase | undefined;
};

/** The chat as a place for the cards. */
export type ChatTarget = {
  readonly onOver: (id: string | undefined) => void;
  readonly onDrop: (id: string) => void;
};

export type CardDrag = {
  readonly dragged: Dragged | undefined;
  readonly start: (id: string, event: ReactPointerEvent) => void;
  /** True for the click the browser sends at the end of a drag. */
  readonly isDragClick: () => boolean;
};

/** The phase under the pointer. The dragged card does not count, because it ignores the pointer. */
function columnAt({ clientX, clientY }: PointerEvent): HTMLElement | undefined {
  const element = document.elementFromPoint(clientX, clientY);
  return element?.closest<HTMLElement>("[data-phase]") ?? undefined;
}

const phaseOf = (column: HTMLElement | undefined): Phase | undefined =>
  PHASES.find((phase) => String(phase) === column?.dataset["phase"]);

function indexIn(column: HTMLElement | undefined, id: string, y: number): number {
  const cards = [...(column?.querySelectorAll<HTMLElement>("[data-card]") ?? [])];
  return cards.filter((card) => {
    const { top, height } = card.getBoundingClientRect();
    return card.dataset["card"] !== id && top + height / 2 < y;
  }).length;
}

const isOverChat = ({ clientX, clientY }: PointerEvent): boolean =>
  document.elementFromPoint(clientX, clientY)?.closest("[data-chat]") != null;

/** Drags the cards of the board with the mouse, and says where they are dropped. */
export function useCardDrag(onDrop: (drop: Drop) => void, chat: ChatTarget): CardDrag {
  const [dragged, setDragged] = useState<Dragged>();
  const isEnding = useRef(false);
  const start = (id: string, event: ReactPointerEvent): void => {
    const { button, clientX, clientY, currentTarget } = event;
    if (button !== 0) return;
    const place = currentTarget.getBoundingClientRect();
    trackPointer(
      { clientX, clientY },
      {
        onMove: (move, event) => {
          chat.onOver(isOverChat(event) ? id : undefined);
          setDragged({ ...move, id, place, over: phaseOf(columnAt(event)) });
        },
        onEnd: (move, event) => {
          setDragged(undefined);
          chat.onOver(undefined);
          if (move === undefined || !(event instanceof PointerEvent)) return;
          isEnding.current = true;
          setTimeout(() => {
            isEnding.current = false;
          });
          if (isOverChat(event)) chat.onDrop(id);
          const column = columnAt(event);
          const phase = phaseOf(column);
          if (phase === undefined) return;
          onDrop({ id, phase, index: indexIn(column, id, event.clientY) });
        },
      },
    );
  };
  return { dragged, start, isDragClick: () => isEnding.current };
}
