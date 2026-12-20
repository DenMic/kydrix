import type { Problem } from "../result.js";
import { findTerm, type Term } from "./lexicon.js";
import { capitalizedWords, quotes, type Quote } from "./markdown.js";
import type { PageEntry } from "./page-map.js";
import { LEXICON_FILE, PAGES_FILE, type Docs } from "./read-docs.js";
import type { Requirement } from "./requirements.js";
import { closest } from "./closest.js";

export type CheckOptions = {
  /** Every requirement ID the project has ever confirmed, so none can disappear. */
  readonly knownIds: readonly string[];
  /** In German every noun has a capital letter, so there only quoted words are terms. */
  readonly siteLanguage: string;
};

function unknownTerm(terms: readonly Term[], file: string, { text, line, column }: Quote): Problem {
  const similar = closest(
    text,
    terms.flatMap(({ name, synonyms }) => [name, ...synonyms]),
  );
  const suggestion = similar === undefined ? "" : `Did you mean "${similar}"? Otherwise add `;
  return {
    code: "DOCS_UNKNOWN_TERM",
    file,
    line,
    column,
    message: `"${text}" is not in the lexicon.`,
    hint: `${suggestion === "" ? "Add " : suggestion}"${text}" to ${LEXICON_FILE}, or remove the quotes if it is not a term.`,
  };
}

function checkLexicon({ terms }: Docs): Problem[] {
  const seen = new Map<string, Term>();
  return terms.flatMap((term) => {
    const problems: Problem[] = [];
    const base = { file: LEXICON_FILE, line: term.line };
    for (const word of [term.name, ...term.synonyms]) {
      const key = `${term.type}:${word}`;
      const first = seen.get(key);
      if (first !== undefined) {
        const message = `The ${term.type} "${word}" is already defined on line ${String(first.line)}.`;
        const hint = "Keep one term, or give them different names.";
        problems.push({ ...base, code: "DOCS_DUPLICATE_TERM", message, hint });
      } else seen.set(key, term);
    }
    const pages = "page" in term ? (term.page ?? []) : [];
    for (const page of pages.filter((name) => findTerm(terms, name, "page") === undefined)) {
      const message = `"${term.name}" is on the page "${page}", which is not in the lexicon.`;
      const hint = `Add the page "${page}" to the lexicon, or correct the field "page".`;
      problems.push({ ...base, code: "DOCS_UNKNOWN_PAGE", message, hint });
    }
    return problems;
  });
}

function checkPage({ terms }: Docs, { name, path, roles, elements, line }: PageEntry): Problem[] {
  const base = { file: PAGES_FILE, line };
  const page = findTerm(terms, name, "page");
  const problems: Problem[] = [];
  if (page?.type !== "page") {
    const hint = `Add the page "${name}" to ${LEXICON_FILE}.`;
    const message = `The page "${name}" is not in the lexicon.`;
    problems.push({ ...base, code: "DOCS_UNKNOWN_PAGE", message, hint });
  } else if (page.path !== path) {
    const message = `The URL of "${name}" is ${path} here and ${page.path} in the lexicon.`;
    const hint = "Use the same URL in both files.";
    problems.push({ ...base, code: "DOCS_PAGE_MISMATCH", message, hint });
  }
  for (const role of roles.filter((word) => findTerm(terms, word, "role") === undefined)) {
    const message = `The role "${role}" is not in the lexicon.`;
    const hint = `Add the role "${role}" to ${LEXICON_FILE}.`;
    problems.push({ ...base, code: "DOCS_UNKNOWN_TERM", message, hint });
  }
  const unknown = elements.filter(({ text }) => findTerm(terms, text, "element") === undefined);
  return [...problems, ...unknown.map((quote) => unknownTerm(terms, PAGES_FILE, quote))];
}

function checkPageMap(docs: Docs): Problem[] {
  const isMapped = ({ name, synonyms }: Term): boolean =>
    docs.pages.some((page) => page.name === name || synonyms.includes(page.name));
  const missing = docs.terms
    .filter((term) => term.type === "page" && !isMapped(term))
    .map((term): Problem => ({
      code: "DOCS_UNKNOWN_PAGE",
      file: LEXICON_FILE,
      line: term.line,
      message: `The page "${term.name}" is not in the page map.`,
      hint: `Add a row for "${term.name}" to ${PAGES_FILE}.`,
    }));
  return [...docs.pages.flatMap((page) => checkPage(docs, page)), ...missing];
}

function checkTerms(docs: Docs, requirement: Requirement, siteLanguage: string): Problem[] {
  const words = docs.terms.flatMap(({ name, synonyms }) => [name, ...synonyms]);
  const wordsInTerms = new Set(words.flatMap((word) => word.split(/[^\p{L}\p{N}]+/u)));
  const quoted = [requirement.story, ...requirement.criteria]
    .flatMap(quotes)
    .filter(({ text }) => findTerm(docs.terms, text) === undefined);
  const capitalized = siteLanguage.startsWith("de")
    ? []
    : requirement.criteria.flatMap(capitalizedWords).filter(({ text }) => !wordsInTerms.has(text));
  return [...quoted, ...capitalized]
    .toSorted((a, b) => a.line - b.line || a.column - b.column)
    .map((quote) => unknownTerm(docs.terms, requirement.file, quote));
}

function checkIds({ requirements }: Docs, knownIds: readonly string[]): Problem[] {
  const duplicates = requirements.flatMap(({ id, file, line }, index): Problem[] => {
    const first = requirements.findIndex((other) => other.id === id);
    if (first === index) return [];
    const message = `${id} is already used on line ${String(requirements[first]?.line)}.`;
    const hint = "Give the new requirement the next free number.";
    return [{ code: "DOCS_DUPLICATE_ID", file, line, message, hint }];
  });
  const missing = knownIds
    .filter((id) => !requirements.some((requirement) => requirement.id === id))
    .map((id): Problem => {
      const file = `docs/requirements/${id.replace(/-\d+$/, "")}.md`;
      const message = `${id} has disappeared: it was removed or renumbered.`;
      const hint = `Restore ${id}. If it is no longer needed, keep it with the line "Status: retired".`;
      return { code: "DOCS_ID_CHANGED", file, message, hint };
    });
  return [...duplicates, ...missing];
}

/** The checks of phase 1. An empty list means that the documentation is consistent. */
export function checkDocs(docs: Docs, { knownIds, siteLanguage }: CheckOptions): Problem[] {
  const active = docs.requirements.filter(({ isRetired }) => !isRetired);
  return [
    ...docs.problems,
    ...checkLexicon(docs),
    ...checkPageMap(docs),
    ...checkIds(docs, knownIds),
    ...active.flatMap((requirement) => checkTerms(docs, requirement, siteLanguage)),
  ];
}
