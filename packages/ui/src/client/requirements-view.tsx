import type { ReactElement } from "react";
import type { Board, BoardRequirement } from "../board.js";
import { PHASES, PHASE_TEXTS } from "./phases.js";
import { StatusDot } from "./status-dot.js";

type RowProps = {
  readonly requirement: BoardRequirement;
  readonly onOpen: (id: string) => void;
};

function Row({ requirement, onOpen }: RowProps): ReactElement {
  const { id, title, phase, status, note } = requirement;
  return (
    <tr>
      <th scope="row">
        <button
          type="button"
          onClick={() => {
            onOpen(id);
          }}
        >
          <strong>{title}</strong>
          <span className="card-id">{id}</span>
        </button>
      </th>
      {PHASES.map((step) => (
        <td key={step}>
          <StatusDot status={step < phase ? "green" : step === phase ? status : "grey"} isAlone />
        </td>
      ))}
      <td>{note}</td>
    </tr>
  );
}

type Props = { readonly board: Board; readonly onOpen: (id: string) => void };

/** One line for each requirement: easier to read than the columns when there are many. */
export function RequirementsView({ board, onOpen }: Props): ReactElement {
  if (board.requirements.length === 0) return <p className="muted">No requirements yet.</p>;
  return (
    <table className="requirements">
      <thead>
        <tr>
          <th scope="col">Requirement</th>
          {PHASES.map((phase) => (
            <th key={phase} scope="col">
              {PHASE_TEXTS[phase].name}
            </th>
          ))}
          <th scope="col">Now</th>
        </tr>
      </thead>
      <tbody>
        {board.requirements.map((requirement) => (
          <Row key={requirement.id} requirement={requirement} onOpen={onOpen} />
        ))}
      </tbody>
    </table>
  );
}
