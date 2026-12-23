import { expect, test } from "vitest";
import { arrange, EMPTY_LAYOUT, moveCard, parseLayout } from "./layout.js";

const cards = [{ id: "A" }, { id: "B" }, { id: "C" }];
const ids = (order: readonly string[]): string[] => arrange(cards, order).map(({ id }) => id);

test("cards nobody has moved keep their order, after the others", () => {
  expect(ids([])).toEqual(["A", "B", "C"]);
  expect(ids(["C"])).toEqual(["C", "A", "B"]);
  expect(ids(["GONE", "B"])).toEqual(["B", "A", "C"]);
});

test("a card goes where it is dropped, and the other phases keep their order", () => {
  expect(ids(moveCard([], ["A", "B", "C"], { id: "A", index: 2 }))).toEqual(["B", "C", "A"]);
  expect(ids(moveCard([], ["A", "B", "C"], { id: "C", index: 0 }))).toEqual(["C", "A", "B"]);
  expect(moveCard(["X", "Y"], ["A", "B"], { id: "B", index: 0 })).toEqual(["X", "Y", "B", "A"]);
});

test("a damaged layout does not break the board", () => {
  const note = { id: "1", text: "Ask the client", x: 10, y: 20 };
  expect(parseLayout(null)).toEqual(EMPTY_LAYOUT);
  expect(parseLayout("not JSON")).toEqual(EMPTY_LAYOUT);
  expect(parseLayout("null")).toEqual(EMPTY_LAYOUT);
  const saved = { order: ["A", 1], notes: [note, { ...note, x: "10" }, null] };
  expect(parseLayout(JSON.stringify(saved))).toEqual({ order: ["A"], notes: [note] });
});
