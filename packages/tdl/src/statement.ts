import type { Position } from "./ast.js";
import type { Keyword } from "./keywords.js";
import type { Token } from "./tokenizer.js";

/** One line of a .tdl file: a keyword and what follows it. */
export type Statement = Position & {
  readonly keyword: Keyword;
  readonly tokens: readonly Token[];
  /** The line without differences in spacing. */
  readonly source: string;
};
