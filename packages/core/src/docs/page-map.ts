import type { Parsed } from "./lexicon.js";
import { quotes, type Document, type Quote } from "./markdown.js";

export type PageEntry = {
  readonly name: string;
  readonly path: string;
  readonly roles: readonly string[];
  readonly elements: readonly Quote[];
  readonly line: number;
};

const COLUMNS = 4;

const unquote = (text: string): string => text.replace(/^[`"“]|[`"”]$/g, "").trim();

/** Reads the table in docs/02-pages.md: page, URL, roles and main elements, in this order. */
export function parsePageMap({ file, lines }: Document): Parsed<PageEntry[]> {
  const rows = lines.filter(({ text }) => text.trim().startsWith("|"));
  const separator = rows.findIndex(({ text }) => /^[\s|:-]+$/.test(text));
  const parsed = rows.slice(separator + 1).map((line): Parsed<PageEntry[]> => {
    const cells = line.text
      .trim()
      .replace(/^\||\|$/g, "")
      .split("|")
      .map((cell) => cell.trim());
    const [name = "", path = "", roles = ""] = cells;
    if (cells.length !== COLUMNS || name === "" || path === "") {
      const problem = {
        code: "DOCS_SYNTAX",
        file,
        line: line.number,
        message: "The row does not describe a page.",
        hint: "Fill in four columns: page, URL, roles, main elements.",
      } as const;
      return { value: [], problems: [problem] };
    }
    const roleNames = roles
      .split(",")
      .map(unquote)
      .filter((role) => role !== "");
    const entry = { name: unquote(name), path: unquote(path), roles: roleNames };
    const elements = quotes([line]).filter(({ text }) => cells[3]?.includes(text));
    return { value: [{ ...entry, elements, line: line.number }], problems: [] };
  });
  return {
    value: parsed.flatMap(({ value }) => value),
    problems: parsed.flatMap(({ problems }) => problems),
  };
}
