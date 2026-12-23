import { useState, type ReactElement } from "react";
import type { Board, BoardRequirement } from "../board.js";
import { arrange, moveCard } from "./layout.js";
import { NextStep } from "./next-step.js";
import { AddNote, Notes } from "./notes.js";
import { PhasesView } from "./phases-view.js";
import { Refusal } from "./refusal.js";
import { RequirementsView } from "./requirements-view.js";
import type { View } from "./top-bar.js";
import type { Drop } from "./use-card-drag.js";
import { useChat } from "./use-chat.js";
import { useLayout, type ChangeLayout } from "./use-layout.js";

type Props = {
  readonly board: Board;
  readonly view: View;
  readonly selected: string | undefined;
  readonly onOpen: (id: string) => void;
  readonly onReopen: (id: string) => void;
};

type Dropping = {
  /** The requirement that was dropped on a later phase, until it moves there. */
  readonly refused: BoardRequirement | undefined;
  readonly onDrop: (drop: Drop) => void;
  readonly forget: () => void;
};

/** Same phase: a new order. Earlier phase: asks to reopen. Later phase: refused, with the reason. */
function useDrop(
  { board: { requirements }, onReopen }: Pick<Props, "board" | "onReopen">,
  changeLayout: ChangeLayout,
): Dropping {
  const [refusal, setRefusal] = useState<Pick<Drop, "id" | "phase">>();
  const refused = requirements.find(
    ({ id, phase }) => id === refusal?.id && phase === refusal.phase,
  );
  const onDrop = ({ id, phase, index }: Drop): void => {
    const from = requirements.find((requirement) => requirement.id === id)?.phase;
    if (from === undefined) return;
    setRefusal(phase > from ? { id, phase: from } : undefined);
    if (phase < from) onReopen(id);
    if (phase !== from) return;
    const own = requirements.filter((other) => other.phase === phase);
    changeLayout(({ order, notes }) => {
      const ids = arrange(own, order).map((card) => card.id);
      return { notes, order: moveCard(order, ids, { id, index }) };
    });
  };
  const forget = (): void => {
    setRefusal(undefined);
  };
  return { refused, onDrop, forget };
}

/** The part of the page a person can arrange: the cards, by hand, and the notes. */
export function Canvas({ board, view, selected, onOpen, onReopen }: Props): ReactElement {
  const [layout, changeLayout] = useLayout(board.project);
  const { prepare } = useChat();
  const { refused, onDrop, forget } = useDrop({ board, onReopen }, changeLayout);
  return (
    <div className="board">
      <NextStep board={board} onOpen={onOpen}>
        <div className="buttons add">
          <button
            type="button"
            className="outlined"
            onClick={() => {
              prepare("/kydrix-new-requirement");
            }}
          >
            New requirement
          </button>
          {view === "phases" && <AddNote notes={layout.notes} onChange={changeLayout} />}
        </div>
      </NextStep>
      {refused !== undefined && <Refusal requirement={refused} onOpen={onOpen} onClose={forget} />}
      {view === "requirements" ? (
        <RequirementsView board={board} onOpen={onOpen} />
      ) : (
        <div className="canvas">
          <PhasesView
            board={board}
            order={layout.order}
            selected={selected}
            onOpen={onOpen}
            onDrop={onDrop}
          />
          <Notes notes={layout.notes} onChange={changeLayout} />
        </div>
      )}
    </div>
  );
}
