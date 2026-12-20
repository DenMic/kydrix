import type { Argument } from "./match-step.js";
import type { Section, VerbId } from "./verbs.js";

export type Position = { readonly line: number; readonly column: number };

export type Step = Position & {
  readonly section: Section;
  readonly verb: VerbId;
  readonly args: Readonly<Record<string, Argument>>;
  /** The sentence as it was written, for reports and for the visual suite. */
  readonly text: string;
};

export type Coverage = Position & {
  readonly requirement: string;
  readonly criterion: number;
};

export type Test = Position & {
  readonly id: string;
  readonly title: string;
  readonly covers: readonly Coverage[];
  readonly role?: Argument & Position;
  readonly steps: readonly Step[];
  /** The lines of the test, without comments and differences in spacing. */
  readonly source: readonly string[];
  /** SHA-256 of the source. */
  readonly hash: string;
  readonly file: string;
};
