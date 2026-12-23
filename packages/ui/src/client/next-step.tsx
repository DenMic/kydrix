import type { ReactElement, ReactNode } from "react";
import type { Board } from "../board.js";
import { CommandLine } from "./command-line.js";
import { isConfirmation, NextActionControl } from "./next-action-control.js";

type Props = { readonly board: Board; readonly onOpen: (id: string) => void };

function Content({ board, onOpen }: Props): ReactElement {
  const { requirements, current } = board;
  const requirement = requirements.find(({ id }) => id === current);
  if (requirement === undefined) {
    const isEmpty = requirements.length === 0;
    return (
      <>
        <strong>{isEmpty ? "Describe your site to the agent." : "Everything is verified."}</strong>
        {!isEmpty && (
          <span className="muted">To add something, open a new requirement with the agent.</span>
        )}
        <CommandLine command="/kydrix-new-requirement" />
      </>
    );
  }
  const { id, title, action } = requirement;
  const canRun = action?.args !== undefined && !isConfirmation(action);
  return (
    <>
      <span className="muted">Next step</span>
      <strong>
        {title}: {action?.text ?? requirement.note}
      </strong>
      {canRun && <NextActionControl action={action} />}
      <button
        type="button"
        className={canRun ? "outlined" : "primary"}
        onClick={() => {
          onOpen(id);
        }}
      >
        Open
      </button>
    </>
  );
}

/** The one thing to do now, always in the same place. */
export function NextStep({
  children,
  ...props
}: Props & { readonly children: ReactNode }): ReactElement {
  return (
    <section className="next-step" aria-label="Next step">
      <Content {...props} />
      {children}
    </section>
  );
}
