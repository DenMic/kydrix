import { useState, type ReactElement } from "react";
import type { Note } from "./layout.js";
import { trackPointer, type Move } from "./track-pointer.js";
import type { ChangeLayout } from "./use-layout.js";

const MAX_LENGTH = 500;
const STEP_PX = 20;
const STILL: Move = { dx: 0, dy: 0 };
const KEYS: Readonly<Record<string, Move>> = {
  ArrowLeft: { dx: -STEP_PX, dy: 0 },
  ArrowRight: { dx: STEP_PX, dy: 0 },
  ArrowUp: { dx: 0, dy: -STEP_PX },
  ArrowDown: { dx: 0, dy: STEP_PX },
};

/** Never above or to the left of the board, where nobody could reach it. */
const moved = (note: Note, { dx, dy }: Move): Note => ({
  ...note,
  x: Math.max(0, note.x + dx),
  y: Math.max(0, note.y + dy),
});

type NoteProps = {
  readonly note: Note;
  readonly onChange: (change: (note: Note) => Note) => void;
  readonly onDelete: () => void;
};

type HandleProps = {
  /** While it is dragged. */
  readonly onMove: (move: Move) => void;
  readonly onMoved: (move: Move) => void;
};

function Handle({ onMove, onMoved }: HandleProps): ReactElement {
  return (
    <button
      type="button"
      className="note-handle"
      title="Drag it, or use the arrow keys"
      onKeyDown={(event) => {
        const step = KEYS[event.key];
        if (step === undefined) return;
        event.preventDefault();
        onMoved(step);
      }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        trackPointer(event, {
          onMove,
          onEnd: (move) => {
            onMove(STILL);
            if (move !== undefined) onMoved(move);
          },
        });
      }}
    >
      Move
    </button>
  );
}

function NoteCard({ note, onChange, onDelete }: NoteProps): ReactElement {
  const [move, setMove] = useState(STILL);
  const { x, y } = moved(note, move);
  return (
    <li className="note" style={{ left: x, top: y }}>
      <div className="note-top">
        <Handle
          onMove={setMove}
          onMoved={(by) => {
            onChange((current) => moved(current, by));
          }}
        />
        <button type="button" onClick={onDelete}>
          Delete
        </button>
      </div>
      <textarea
        aria-label="Note"
        placeholder="Write a note"
        maxLength={MAX_LENGTH}
        value={note.text}
        autoFocus={note.text === ""}
        onChange={({ target }) => {
          onChange((current) => ({ ...current, text: target.value }));
        }}
      />
    </li>
  );
}

type Props = { readonly notes: readonly Note[]; readonly onChange: ChangeLayout };

/** Free notes over the board, only for the person: neither the project nor the agent reads them. */
export function Notes({ notes, onChange }: Props): ReactElement {
  return (
    <ul className="notes" aria-label="Notes">
      {notes.map((note) => (
        <NoteCard
          key={note.id}
          note={note}
          onChange={(change) => {
            onChange((layout) => ({
              ...layout,
              notes: layout.notes.map((other) => (other.id === note.id ? change(other) : other)),
            }));
          }}
          onDelete={() => {
            onChange((layout) => ({
              ...layout,
              notes: layout.notes.filter(({ id }) => id !== note.id),
            }));
          }}
        />
      ))}
    </ul>
  );
}

export function AddNote({ notes, onChange }: Props): ReactElement {
  const add = (): void => {
    // Each one a little further, so they do not hide each other.
    const shift = (notes.length % 8) * STEP_PX;
    const note = { id: crypto.randomUUID(), text: "", x: 20 + shift, y: 320 + shift };
    onChange((layout) => ({ ...layout, notes: [...layout.notes, note] }));
  };
  return (
    <button type="button" className="outlined add-note" onClick={add}>
      Add note
    </button>
  );
}
