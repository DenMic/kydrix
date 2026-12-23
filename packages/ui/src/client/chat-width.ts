export const DEFAULT_WIDTH = 372;
export const MIN_WIDTH = 320;
/** What stays of a hidden chat: a strip with the button that opens it. */
export const HIDDEN_WIDTH = 48;
/** The style also leaves a part of the window to the board. */
export const MAX_WIDTH = 1000;

/** A width in whole pixels, within the limits. */
export const clampWidth = (width: number): number =>
  Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, width)));

/** Reads a saved width. Without a valid one the chat has its usual width. */
export function parseWidth(text: string | null): number {
  const width = Number.parseFloat(text ?? "");
  return Number.isFinite(width) ? clampWidth(width) : DEFAULT_WIDTH;
}
