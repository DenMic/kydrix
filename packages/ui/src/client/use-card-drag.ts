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

export type Dragged = Move & { readonly id: string; readonly over: Phase | undefined };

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

/** Drags the cards of the board with the mouse, and says where they are dropped. */
export function useCardDrag(onDrop: (drop: Drop) => void): CardDrag {
  const [dragged, setDragged] = useState<Dragged>();
  const isEnding = useRef(false);
  const start = (id: string, { button, clientX, clientY }: ReactPointerEvent): void => {
    if (button !== 0) return;
    trackPointer(
      { clientX, clientY },
      {
        onMove: (move, event) => {
          setDragged({ ...move, id, over: phaseOf(columnAt(event)) });
        },
        onEnd: (move, event) => {
          setDragged(undefined);
          if (move === undefined || !(event instanceof PointerEvent)) return;
          isEnding.current = true;
          setTimeout(() => {
            isEnding.current = false;
          });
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
