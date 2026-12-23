import type { ReactElement } from "react";
import type { BoardRequirement } from "../board.js";
import { StatusDot } from "./status-dot.js";
import type { CardDrag } from "./use-card-drag.js";

type Props = {
  readonly requirement: BoardRequirement;
  readonly isSelected: boolean;
  readonly drag: CardDrag;
  readonly onOpen: (id: string) => void;
};

/** A click opens it, and dragging moves it. */
export function RequirementCard({ requirement, isSelected, drag, onOpen }: Props): ReactElement {
  const { id, title, status, note, isAgentWorking } = requirement;
  const { dragged, start, isDragClick } = drag;
  const move = dragged?.id === id ? dragged : undefined;
  const state = isAgentWorking ? " is-working" : isSelected ? " is-selected" : "";
  const { place } = move ?? {};
  return (
    // It keeps the place of the card while a person drags it over the rest of the page.
    <div style={place === undefined ? {} : { height: place.height }}>
      <button
        type="button"
        className={`card${state}${move === undefined ? "" : " is-dragged"}`}
        data-card={id}
        style={{
          // Each card keeps its name while it travels from one phase to another.
          viewTransitionName: id,
          ...(move === undefined
            ? {}
            : {
                left: move.place.left + move.dx,
                top: move.place.top + move.dy,
                width: move.place.width,
              }),
        }}
        onPointerDown={(event) => {
          start(id, event);
        }}
        onClick={() => {
          if (!isDragClick()) onOpen(id);
        }}
      >
        <span className="card-id">
          <StatusDot status={status} />
          {id}
        </span>
        <span className="card-title">{title}</span>
        <span className="muted">{isAgentWorking ? "The agent is working on it" : note}</span>
      </button>
    </div>
  );
}
