import type { ReactElement } from "react";
import type { Board, BoardPhase, BoardRequirement } from "../board.js";
import { PHASE_TEXTS } from "./phases.js";
import { StatusDot } from "./status-dot.js";

type CardProps = {
  readonly requirement: BoardRequirement;
  readonly isSelected: boolean;
  readonly onOpen: (id: string) => void;
};

function RequirementCard({ requirement, isSelected, onOpen }: CardProps): ReactElement {
  const { id, title, status, note, isAgentWorking } = requirement;
  const state = isAgentWorking ? " is-working" : isSelected ? " is-selected" : "";
  return (
    <button
      type="button"
      className={`card${state}`}
      // Each card keeps its name while it travels from one phase to another.
      style={{ viewTransitionName: id }}
      onClick={() => {
        onOpen(id);
      }}
    >
      <span className="card-id">
        <StatusDot status={status} />
        {id}
      </span>
      <span className="card-title">{title}</span>
      <span className="muted">{isAgentWorking ? "The agent is working on it" : note}</span>
    </button>
  );
}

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
  readonly selected: string | undefined;
  readonly onOpen: (id: string) => void;
};

/** The four phases side by side, each with the requirements that are in it now. */
export function PhasesView({ board, selected, onOpen }: Props): ReactElement {
  return (
    <div className="phases">
      {board.phases.map((column) => {
        const { phase, status, isRunning } = column;
        const { name, about, gate } = PHASE_TEXTS[phase];
        const own = board.requirements.filter((requirement) => requirement.phase === phase);
        return (
          <section
            key={phase}
            className={`phase${isRunning ? " is-working" : ""}`}
            aria-label={name}
          >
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
                  onOpen={onOpen}
                />
              ))}
            </div>
            <code className="gate">{gate}</code>
          </section>
        );
      })}
    </div>
  );
}
