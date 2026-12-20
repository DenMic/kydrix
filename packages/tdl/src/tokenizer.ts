export type Token = {
  readonly kind: "word" | "string" | "integer";
  /** The content, without quotes for a string. */
  readonly text: string;
  readonly column: number;
};

export type TokenizedLine =
  | { readonly ok: true; readonly tokens: readonly Token[] }
  | { readonly ok: false; readonly column: number };

const TOKEN = /\s*(?:"([^"]*)"|“([^”]*)”|([^\s"“”]+))/y;

/** Splits a line into words, quoted strings and integers. It fails only on an unclosed quote. */
export function tokenizeLine(line: string): TokenizedLine {
  const text = line.trimEnd();
  const tokens: Token[] = [];
  let offset = 0;
  while (offset < text.length) {
    const column = offset + text.slice(offset).search(/\S/) + 1;
    TOKEN.lastIndex = offset;
    const match = TOKEN.exec(text);
    if (match === null) return { ok: false, column };
    offset = TOKEN.lastIndex;
    const [, straight, curly, word] = match;
    if (word === undefined) tokens.push({ kind: "string", text: straight ?? curly ?? "", column });
    else tokens.push({ kind: /^\d+$/.test(word) ? "integer" : "word", text: word, column });
  }
  return { ok: true, tokens };
}
