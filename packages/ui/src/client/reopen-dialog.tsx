import { useEffect, useRef, type ReactElement } from "react";
import type { BoardRequirement } from "../board.js";
import { RunButton } from "./run-button.js";

type Props = { readonly requirement: BoardRequirement; readonly onClose: () => void };

function Question({ requirement, onClose }: Props): ReactElement {
  const { id, title } = requirement;
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog ref={dialog} aria-labelledby="reopen-title" onClose={onClose}>
      <h2 id="reopen-title">Reopen “{title}”?</h2>
      <p>
        It goes back to Documentation, whichever earlier phase you choose. Its tests stay, but it
        has to pass every gate again.
      </p>
      <p>The other requirements do not move.</p>
      <code>kydrix reopen {id}</code>
      <form method="dialog" className="buttons">
        <button className="outlined">Leave it where it is</button>
        <RunButton args={["reopen", id]} onStart={onClose}>
          Reopen
        </RunButton>
      </form>
    </dialog>
  );
}

/** Asked every time, because the requirement has to pass all its gates again. */
export function ReopenDialog({
  requirement,
  onClose,
}: Pick<Props, "onClose"> & {
  readonly requirement: BoardRequirement | undefined;
}): ReactElement | null {
  return requirement === undefined ? null : (
    <Question requirement={requirement} onClose={onClose} />
  );
}
