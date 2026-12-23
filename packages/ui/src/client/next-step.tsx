import type { ReactElement } from "react";
import type { Board } from "../board.js";
import { CommandLine } from "./command-line.js";

type Props = { readonly board: Board; readonly onOpen: (id: string) => void };

/** The one thing to do now, always in the same place. */
export function NextStep({ board, onOpen }: Props): ReactElement {
  const { requirements, current } = board;
  const requirement = requirements.find(({ id }) => id === current);
  if (requirements.length === 0) {
    return (
      <section className="next-step" aria-label="Next step">
        <span className="muted">Next step</span>
        <strong>Describe your site to the agent</strong>
        <CommandLine command="/kydrix-new-requirement" />
      </section>
    );
  }
  if (requirement === undefined) {
    return (
      <section className="next-step" aria-label="Next step">
        <strong>Everything is verified.</strong>
        <span className="muted">To add something, open a new requirement with the agent.</span>
        <CommandLine command="/kydrix-new-requirement" />
      </section>
    );
  }
  const { id, title, action } = requirement;
  return (
    <section className="next-step" aria-label="Next step">
      <span className="muted">Next step</span>
      <strong>
        {title}: {action?.text ?? requirement.note}
      </strong>
      <button
        type="button"
        className="primary"
        onClick={() => {
          onOpen(id);
        }}
      >
        Open
      </button>
    </section>
  );
}
