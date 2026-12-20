import type { Step } from "./ast.js";
import type { Language } from "./keywords.js";
import { LineError, syntaxError } from "./line-error.js";
import { matchStep, suggestPhrase, type StepMatch } from "./match-step.js";
import type { Statement } from "./statement.js";
import type { Section } from "./verbs.js";

const SECTIONS = { GIVEN: "given", WHEN: "when", THEN: "then" } as const;
const ORDER: readonly Section[] = ["given", "when", "then"];

/** The section of a step. Each section opens once, in order, and AND continues it. */
export function nextSection(statement: Statement, current: Section | undefined): Section {
  const { keyword } = statement;
  if (keyword !== "GIVEN" && keyword !== "WHEN" && keyword !== "THEN") {
    if (current !== undefined) return current;
    throw syntaxError(statement, `${keyword} does not continue a step.`, "Start with GIVEN.");
  }
  const section = SECTIONS[keyword];
  if (current === undefined || ORDER.indexOf(section) > ORDER.indexOf(current)) return section;
  const hint = "Each test has GIVEN, WHEN and THEN once, in this order. Use AND to continue.";
  throw syntaxError(statement, `${keyword} is not in its place.`, hint);
}

function findVerb(
  { tokens, line, column }: Statement,
  text: string,
  language: Language,
): StepMatch {
  const matches = matchStep(tokens, language);
  const [match] = matches;
  if (match === undefined) {
    const similar = suggestPhrase(tokens, language);
    const message = `No verb matches: ${text}`;
    const hint =
      similar === undefined
        ? "Use one of the phrases listed in the guide of the lexical tests."
        : `Did you mean: ${similar}`;
    throw new LineError({ code: "TDL_UNKNOWN_VERB", line, column, message, hint });
  }
  if (matches.length > 1) {
    const message = `The step can mean ${matches.map(({ verb }) => verb).join(" or ")}.`;
    const hint = "Two verbs have the same phrase: this is an error of Kydrix, please report it.";
    throw new LineError({ code: "TDL_AMBIGUOUS_PHRASE", line, column, message, hint });
  }
  return match;
}

/** Reads the sentence of a step and checks that its verb is allowed in the section. */
export function readStep(statement: Statement, section: Section, language: Language): Step {
  const text = statement.source.replace(/^\S+\s*/, "");
  const { verb, sections, args } = findVerb(statement, text, language);
  if (!sections.includes(section)) {
    const allowed = sections.map((name) => name.toUpperCase()).join(" or ");
    const message = `This step cannot be in ${section.toUpperCase()}.`;
    throw syntaxError(statement, message, `Move it to ${allowed}.`);
  }
  return { verb, args, section, text, line: statement.line, column: statement.column };
}
