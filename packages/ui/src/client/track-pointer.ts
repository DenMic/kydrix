const CLICK_PX = 6;

export type Move = { readonly dx: number; readonly dy: number };

type Start = { readonly clientX: number; readonly clientY: number };

type Tracking = {
  readonly onMove: (move: Move, event: PointerEvent) => void;
  /** Without a move when it was only a click, or when the person pressed Escape. */
  readonly onEnd: (move: Move | undefined, event: Event) => void;
};

/** Follows the pointer from a press to its release, wherever it goes. */
export function trackPointer(start: Start, { onMove, onEnd }: Tracking): void {
  const listeners = new AbortController();
  const { signal } = listeners;
  let last: Move | undefined;
  const end = (event: Event, move?: Move): void => {
    listeners.abort();
    onEnd(move, event);
  };
  const follow = (event: PointerEvent): void => {
    const move = { dx: event.clientX - start.clientX, dy: event.clientY - start.clientY };
    if (last === undefined && Math.hypot(move.dx, move.dy) < CLICK_PX) return;
    last = move;
    onMove(move, event);
  };
  window.addEventListener("pointermove", follow, { signal });
  window.addEventListener(
    "pointerup",
    (event) => {
      end(event, last);
    },
    { signal },
  );
  window.addEventListener("pointercancel", end, { signal });
  // Before the other listeners, so Escape stops the drag and closes nothing else.
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape") return;
      event.stopImmediatePropagation();
      end(event);
    },
    { signal, capture: true },
  );
}
