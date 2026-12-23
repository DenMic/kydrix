export type Note = {
  readonly id: string;
  readonly text: string;
  /** Pixels from the top left corner of the board. */
  readonly x: number;
  readonly y: number;
};

/** How a person arranged the board. It stays in the browser: the project does not know it. */
export type Layout = {
  /** The requirements a person has put in order. The others come after them. */
  readonly order: readonly string[];
  readonly notes: readonly Note[];
};

export const EMPTY_LAYOUT: Layout = { order: [], notes: [] };

const isObject = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null;

const isNote = (value: unknown): value is Note =>
  isObject(value) &&
  typeof value["id"] === "string" &&
  typeof value["text"] === "string" &&
  Number.isFinite(value["x"]) &&
  Number.isFinite(value["y"]);

/** Reads a saved layout and drops what is not valid. */
export function parseLayout(text: string | null): Layout {
  let saved: unknown;
  try {
    saved = JSON.parse(text ?? "{}");
  } catch {
    return EMPTY_LAYOUT;
  }
  if (!isObject(saved)) return EMPTY_LAYOUT;
  const { order, notes } = saved;
  return {
    order: Array.isArray(order) ? order.filter((id) => typeof id === "string") : [],
    notes: Array.isArray(notes) ? notes.filter(isNote) : [],
  };
}

/** The cards in the order of the person, then the new ones as they came. */
export function arrange<Card extends { readonly id: string }>(
  cards: readonly Card[],
  order: readonly string[],
): readonly Card[] {
  const rank = ({ id }: Card): number => {
    const index = order.indexOf(id);
    return index === -1 ? order.length : index;
  };
  return cards.toSorted((one, other) => rank(one) - rank(other));
}

/** Puts a card in another place of its phase. `ids` are the cards of the phase, as shown now. */
export function moveCard(
  order: readonly string[],
  ids: readonly string[],
  { id, index }: { readonly id: string; readonly index: number },
): readonly string[] {
  const others = ids.filter((other) => other !== id);
  const moved = others.toSpliced(index, 0, id);
  return [...order.filter((other) => !moved.includes(other)), ...moved];
}
