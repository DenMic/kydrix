/** One line of a document, with its number for error messages. */
export type Line = { readonly text: string; readonly number: number };

/** A document split into lines, without HTML comments. */
export type Document = { readonly file: string; readonly lines: readonly Line[] };

export type Section = { readonly heading: Line; readonly body: readonly Line[] };

/** Text that can continue on several lines. */
export type TextBlock = readonly Line[];

const blank = (text: string): string => text.replace(/[^\n]/g, " ");

/** Splits a document into lines. Comments become spaces, so line and column numbers stay right. */
export function toDocument(file: string, text: string): Document {
  const lines = text
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .replace(/<!--[\s\S]*?(-->|$)/g, blank)
    .split("\n")
    .map((line, index) => ({ text: line.trimEnd(), number: index + 1 }));
  return { file, lines };
}

/** The sections opened by headings of one level. A heading of a higher level closes them. */
export function sections(lines: readonly Line[], level: number): Section[] {
  const found: { heading: Line; body: Line[] }[] = [];
  let isOpen = false;
  for (const line of lines) {
    const depth = /^(#{1,6})\s/.exec(line.text)?.[1]?.length;
    if (depth === level) found.push({ heading: line, body: [] });
    if (depth !== undefined && depth <= level) isOpen = depth === level;
    else if (isOpen) found.at(-1)?.body.push(line);
  }
  return found;
}

export function headingText({ text }: Line): string {
  return text.replace(/^#+\s+/, "").trim();
}

export function blockText(block: TextBlock): string {
  return block.map(({ text }) => text.trim()).join(" ");
}

export type Quote = { readonly text: string; readonly line: number; readonly column: number };

type Locate = (offset: number) => { readonly line: number; readonly column: number };

function joinLines(block: TextBlock): { readonly text: string; readonly locate: Locate } {
  const parts = block.map((line) => ({ line, indent: line.text.search(/\S|$/) }));
  const text = blockText(block);
  const locate: Locate = (offset) => {
    let rest = offset;
    for (const { line, indent } of parts) {
      const { length } = line.text.trim();
      if (rest <= length) return { line: line.number, column: indent + rest + 1 };
      rest -= length + 1;
    }
    return { line: block.at(-1)?.number ?? 1, column: 1 };
  };
  return { text, locate };
}

const QUOTED = /"([^"]*)"|“([^”]*)”/g;

/** Every quoted text in a block, also when the quotes open and close on different lines. */
export function quotes(block: TextBlock): Quote[] {
  const { text, locate } = joinLines(block);
  return [...text.matchAll(QUOTED)].map((match) => ({
    text: (match[1] ?? match[2] ?? "").trim(),
    ...locate(match.index),
  }));
}

/**
 * Capitalized words outside quotes. The first word of a sentence, single letters and acronyms are
 * left out, because their capital letter says nothing about the lexicon.
 */
export function capitalizedWords(block: TextBlock): Quote[] {
  const { text, locate } = joinLines(block);
  const outside = text.replace(QUOTED, (match) => `"${" ".repeat(match.length - 2)}"`);
  return [...outside.matchAll(/(?<![\p{L}\p{N}-])\p{Lu}[\p{L}\p{N}]+/gu)]
    .filter(({ index }) => !/(^|[.:!?]\s*)$/.test(outside.slice(0, index)))
    .filter(([word]) => word !== word.toUpperCase())
    .map((match) => ({ text: match[0], ...locate(match.index) }));
}
