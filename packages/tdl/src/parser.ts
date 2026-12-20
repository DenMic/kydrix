import { createHash } from "node:crypto";
import type { Problem } from "@kydrix/core";
import type { Coverage, Position, Step, Test } from "./ast.js";
import { findKeyword, KEYWORD_NAMES, KEYWORDS, type Language, type Words } from "./keywords.js";
import { LineError, syntaxError, type Finding } from "./line-error.js";
import { nextSection, readStep } from "./read-step.js";
import type { Statement } from "./statement.js";
import { tokenizeLine } from "./tokenizer.js";
import type { Section } from "./verbs.js";

export type ParseOptions = {
  readonly file: string;
  /** English is always accepted; the keywords of another language must be enabled. */
  readonly language: Language;
};

export type ParsedTests = {
  readonly tests: readonly Test[];
  readonly problems: readonly Problem[];
};

type Draft = Position & {
  readonly id: string;
  readonly title: string;
  readonly covers: Coverage[];
  readonly steps: Step[];
  readonly source: string[];
  role?: NonNullable<Test["role"]>;
};

/** Reads one .tdl file, line by line. */
class FileParser {
  readonly findings: Finding[] = [];
  readonly drafts: Draft[] = [];
  readonly #enabled: Language;
  #area: string | undefined;
  #language: Language | undefined;
  #section: Section | undefined;

  constructor(enabled: Language) {
    this.#enabled = enabled;
  }

  readLine(text: string, line: number): void {
    if (/^\s*(#|$)/.test(text)) return;
    try {
      this.#apply(this.#readStatement(text, line));
    } catch (error) {
      if (!(error instanceof LineError)) throw error;
      this.findings.push(error.finding);
    }
  }

  get #words(): Words {
    return KEYWORDS[this.#language ?? this.#enabled];
  }

  #readStatement(text: string, line: number): Statement {
    const tokenized = tokenizeLine(text);
    if (!tokenized.ok) {
      const position = { line, column: tokenized.column };
      throw syntaxError(position, "The quotes are not closed.", 'Close the text with ".');
    }
    const [first, ...tokens] = tokenized.tokens;
    const position = { line, column: first?.column ?? 1 };
    const found = first?.kind === "word" ? findKeyword(first.text) : undefined;
    if (found === undefined) {
      const words = this.#words;
      const keywords = KEYWORD_NAMES.map((keyword) => words[keyword]).join(", ");
      const hint = `Start it with ${keywords}, or with # for a comment.`;
      throw syntaxError(position, "The line does not start with a keyword.", hint);
    }
    if (found.language !== undefined) this.#useLanguage(found.language, position);
    const source = text.trim().replace(/\s+/g, " ");
    return { ...position, keyword: found.keyword, tokens, source };
  }

  #useLanguage(language: Language, position: Position): void {
    if (language !== "en" && language !== this.#enabled) {
      const hint = `Use the English keywords, or set test.language: "${language}" in kydrix.config.ts.`;
      throw syntaxError(position, `The "${language}" keywords are not enabled.`, hint);
    }
    this.#language ??= language;
    if (language !== this.#language) {
      const hint = `The file started with "${this.#language}" keywords: use only those.`;
      throw syntaxError(position, "The file mixes two languages.", hint);
    }
  }

  #apply(statement: Statement): void {
    const { keyword, source } = statement;
    if (keyword === "AREA") {
      this.#readArea(statement);
      return;
    }
    if (keyword === "TEST") {
      this.#readTest(statement);
      return;
    }
    const test = this.drafts.at(-1);
    if (test === undefined) {
      const hint = 'Start a test first, for example: TEST T-CONT-01 "Sending a message".';
      throw syntaxError(statement, `${keyword} is outside a test.`, hint);
    }
    test.source.push(source);
    if (keyword === "COVERS") this.#readCovers(test, statement);
    else if (keyword === "AS") this.#readRole(test, statement);
    else {
      this.#section = nextSection(statement, this.#section);
      test.steps.push(readStep(statement, this.#section, this.#language ?? "en"));
    }
  }

  #readArea(statement: Statement): void {
    const [area, ...rest] = statement.tokens;
    const isFirst = this.#area === undefined && this.drafts.length === 0;
    if (area === undefined || !/^[A-Z]{2,8}$/.test(area.text) || rest.length > 0 || !isFirst) {
      const hint = "Write one line such as AREA CONT at the start of the file.";
      throw syntaxError(statement, "The area is not valid here.", hint);
    }
    this.#area = area.text;
  }

  #readTest(statement: Statement): void {
    const { line, column, tokens, source } = statement;
    const [idToken, title, ...rest] = tokens;
    const id = idToken?.text ?? "";
    this.#section = undefined;
    // The test is kept even when this line is wrong, so the next lines still make sense.
    const draft = { id, title: title?.text ?? "", line, column, source: [source] };
    this.drafts.push({ ...draft, covers: [], steps: [] });
    if (title?.kind !== "string" || rest.length > 0) {
      const hint = 'Write the identifier and a title in quotes: TEST T-CONT-01 "Title".';
      throw syntaxError(statement, "The first line of the test is not complete.", hint);
    }
    const area = this.#area;
    if (area === undefined) {
      const hint = "Write a line such as AREA CONT at the start of the file.";
      throw syntaxError(statement, "The file does not declare its area.", hint);
    }
    if (/^T-([A-Z]{2,8})-\d{2}$/.exec(id)?.[1] === area) return;
    const message = `"${id}" is not a valid identifier in this file.`;
    const hint = `Use T-${area}-<NN>, with two digits, for example T-${area}-01.`;
    const place = { line, column: idToken?.column ?? column };
    throw new LineError({ ...place, code: "TDL_INVALID_ID", message, hint });
  }

  #readCovers(test: Draft, statement: Statement): void {
    const { line, column, tokens } = statement;
    const [requirement, word, criterion, ...rest] = tokens;
    const { COVERS, criterion: criterionWord } = this.#words;
    const isComplete =
      requirement?.kind === "word" && word?.text === criterionWord && rest.length === 0;
    if (!isComplete || criterion?.kind !== "integer" || test.steps.length > 0) {
      const hint = `Write it before the steps, as in: ${COVERS} REQ-CONT-01 ${criterionWord} 1.`;
      throw syntaxError(statement, `${COVERS} is not complete or not in its place.`, hint);
    }
    const covered = { requirement: requirement.text, criterion: Number(criterion.text) };
    test.covers.push({ ...covered, line, column });
  }

  #readRole(test: Draft, statement: Statement): void {
    const [role, ...rest] = statement.tokens;
    const isInPlace = test.role === undefined && test.steps.length === 0;
    if (role === undefined || !isInPlace || rest.length > 0) {
      const hint = "Write one role, before the steps. Use quotes if it has more than one word.";
      throw syntaxError(statement, "The role is not valid here.", hint);
    }
    test.role = { type: "role", text: role.text, line: statement.line, column: role.column };
  }
}

/** A test needs at least one COVERS and one THEN, otherwise it checks nothing. */
function checkCompleteness({ id, covers, steps, line, column }: Draft): Finding[] {
  const base = { code: "TDL_SYNTAX", line, column } as const;
  const findings: Finding[] = [];
  if (covers.length === 0) {
    const hint = "Add a line such as: COVERS REQ-CONT-01 criterion 1.";
    findings.push({ ...base, message: `${id} does not say what it covers.`, hint });
  }
  if (!steps.some(({ section }) => section === "then")) {
    const hint = "Add a THEN step with what must be true at the end.";
    findings.push({ ...base, message: `${id} does not check anything.`, hint });
  }
  return findings;
}

/** Parses a .tdl file. When there are problems, the tests can be incomplete. */
export function parseTests(text: string, { file, language }: ParseOptions): ParsedTests {
  const parser = new FileParser(language);
  const lines = text.replace(/^\uFEFF/, "").split(/\r\n|\r|\n/);
  for (const [index, line] of lines.entries()) parser.readLine(line, index + 1);
  const { findings, drafts } = parser;
  // A wrong line already explains why something is missing.
  const all = findings.length > 0 ? findings : drafts.flatMap(checkCompleteness);
  const tests = drafts.map((test) => ({
    ...test,
    hash: createHash("sha256").update(test.source.join("\n")).digest("hex"),
    file,
  }));
  return { tests, problems: all.map((finding) => ({ ...finding, file })) };
}
