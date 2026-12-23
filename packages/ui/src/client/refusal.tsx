import type { ReactElement } from "react";
import type { BoardRequirement } from "../board.js";
import { NextActionControl } from "./next-action-control.js";
import { PHASE_TEXTS } from "./phases.js";

type Props = {
  readonly requirement: BoardRequirement;
  readonly onOpen: (id: string) => void;
  readonly onClose: () => void;
};

/** Why a card dropped on a later phase went back to its place. */
export function Refusal({ requirement, onOpen, onClose }: Props): ReactElement {
  const { id, title, phase, note, action } = requirement;
  const { name, gate } = PHASE_TEXTS[phase];
  return (
    <div role="alert" className="notice">
      <strong>
        “{title}” stays in {name}.
      </strong>
      <span>
        It moves forward by itself when <code>{gate}</code> is green. Now: {action?.text ?? note}.
      </span>
      <div className="buttons">
        {action !== undefined && <NextActionControl action={action} />}
        <button
          type="button"
          className="outlined"
          onClick={() => {
            onOpen(id);
            onClose();
          }}
        >
          Open it
        </button>
        <button type="button" className="outlined" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}
