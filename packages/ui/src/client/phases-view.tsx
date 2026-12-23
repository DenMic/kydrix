import type { ReactElement } from "react";
import type { Board, BoardPhase, BoardRequirement } from "../board.js";
import { requirementTopic } from "./chat-context.js";
import { arrange } from "./layout.js";
import { PHASE_TEXTS } from "./phases.js";
import { RequirementCard } from "./requirement-card.js";
import { StatusDot } from "./status-dot.js";
import { useCardDrag, type CardDrag, type Drop } from "./use-card-drag.js";
import { useChat } from "./use-chat.js";
import { useCommands } from "./use-commands.js";

function summary({ phase, isRunning }: BoardPhase, own: readonly BoardRequirement[]): string {
  if (isRunning) return "Checking the gate…";
  if (own.length === 0) return "No requirements";
  const colors = (["red", "yellow", "green", "grey"] as const)
    .map((color) => ({ color, amount: own.filter(({ status }) => status === color).length }))
    .filter(({ amount }) => amount > 0);
  const words = { red: "to fix", yellow: "in progress", green: "verified", grey: "not started" };
  if (phase === 4 && own.every(({ status }) => status === "green")) {
    return `${String(own.length)} verified`;
  }
  return colors.map(({ color, amount }) => `${String(amount)} ${words[color]}`).join(", ");
}

type Props = {
  readonly board: Board;
  /** The order a person gave to the cards. */
  readonly order: readonly string[];
  readonly selected: string | undefined;
  readonly onOpen: (id: string) => void;
  readonly onDrop: (drop: Drop) => void;
};

type ColumnProps = Omit<Props, "board" | "order" | "onDrop"> & {
  readonly column: BoardPhase;
  readonly own: readonly BoardRequirement[];
  readonly drag: CardDrag;
};

function PhaseColumn({ column, own, drag, selected, onOpen }: ColumnProps): ReactElement {
  const { phase, status, isRunning } = column;
  const { name, about, gate, args } = PHASE_TEXTS[phase];
  const { running, run } = useCommands();
  const state = drag.dragged?.over === phase ? " is-over" : isRunning ? " is-working" : "";
  return (
    <section className={`phase${state}`} aria-label={name} data-phase={phase}>
      <h2>
        <StatusDot status={isRunning ? "yellow" : status} isAlone />
        {name}
      </h2>
      <p className="muted">{about}</p>
      <p className="phase-summary">{summary(column, own)}</p>
      <div className="cards">
        {own.map((requirement) => (
          <RequirementCard
            key={requirement.id}
            requirement={requirement}
            isSelected={requirement.id === selected}
            drag={drag}
            onOpen={onOpen}
          />
        ))}
      </div>
      {args === undefined ? (
        <code className="gate">{gate}</code>
      ) : (
        <button
          type="button"
          className="gate"
          disabled={running !== undefined}
          onClick={() => void run(args)}
        >
          Run <code>{gate}</code>
        </button>
      )}
    </section>
  );
}

/** The four phases side by side, each with the requirements that are in it now. */
export function PhasesView({ board, order, onDrop, ...others }: Props): ReactElement {
  const { hold, prepare } = useChat();
  const drag = useCardDrag(onDrop, {
    onOver: hold,
    onDrop: (id) => {
      const requirement = board.requirements.find((own) => own.id === id);
      if (requirement !== undefined) prepare(undefined, requirementTopic(requirement));
    },
  });
  return (
    <div className="phases">
      {board.phases.map((column) => {
        const own = board.requirements.filter(({ phase }) => phase === column.phase);
        return (
          <PhaseColumn
            key={column.phase}
            column={column}
            own={arrange(own, order)}
            drag={drag}
            {...others}
          />
        );
      })}
    </div>
  );
}
