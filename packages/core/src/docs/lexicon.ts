import { z } from "zod";
import type { Problem } from "../result.js";
import { headingText, sections, type Document, type Line, type Section } from "./markdown.js";

const list = z.string().transform((text) =>
  text
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item !== ""),
);
/** Synonyms can contain commas, so each one is in quotes. */
const quotedList = z
  .string()
  .regex(/^["“][^"“”]+["”](\s*,\s*["“][^"“”]+["”])*$/, 'must be quoted, like "Send", "Submit"')
  .transform((text) => [...text.matchAll(/["“]([^"“”]+)["”]/g)].map((match) => match[1] ?? ""));
const code = z
  .string()
  .regex(/^[A-Za-z][A-Za-z0-9]*$/, "must be an English name of letters and digits");
/** "nome (name)" is a field with a name for people and a name for the code. */
const fieldList = list.pipe(
  z
    .array(z.string().regex(/^[^()]+(\([A-Za-z][A-Za-z0-9]*\))?$/, "must look like: nome (name)"))
    .min(1)
    .transform((fields) =>
      fields.map((field) => {
        const [, name = field, codeName] = /^([^()]+?)\s*(?:\((\w+)\))?$/.exec(field) ?? [];
        return { name, code: codeName ?? name };
      }),
    ),
);

const common = { synonyms: quotedList.default([]), description: z.string().optional() };

const termFieldsSchema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("page"),
    code,
    path: z.string().regex(/^\/\S*$/, "must start with /"),
    ...common,
  }),
  z.strictObject({
    type: z.literal("element"),
    page: list.pipe(z.array(z.string()).min(1)),
    ...common,
  }),
  z.strictObject({ type: z.literal("text"), page: list.optional(), ...common }),
  z.strictObject({ type: z.literal("entity"), code, fields: fieldList, ...common }),
  z.strictObject({ type: z.literal("role"), code, ...common }),
]);

export type TermType = z.infer<typeof termFieldsSchema>["type"];
export type Term = z.infer<typeof termFieldsSchema> & {
  readonly name: string;
  readonly line: number;
};

export type Parsed<T> = { readonly value: T; readonly problems: readonly Problem[] };

type Fields = { readonly values: Record<string, string>; readonly lines: Record<string, number> };

function readFields(body: readonly Line[]): Fields {
  const entries = body.flatMap(({ text, number }) => {
    const match = /^\s*[-*]\s+(\w+)\s*:\s*(.*)$/.exec(text);
    return match === null ? [] : [{ key: match[1] ?? "", value: match[2] ?? "", number }];
  });
  return {
    values: Object.fromEntries(entries.map(({ key, value }) => [key, value.trim()])),
    lines: Object.fromEntries(entries.map(({ key, number }) => [key, number])),
  };
}

function parseTerm(file: string, { heading, body }: Section): Parsed<Term[]> {
  const syntaxProblem = (line: number, message: string, hint: string): Problem => ({
    code: "DOCS_SYNTAX",
    file,
    line,
    message,
    hint,
  });
  const name = /["“]([^"“”]+)["”]\s*$/.exec(headingText(heading))?.[1]?.trim();
  if (name === undefined || name === "") {
    const hint = 'Write the kind of term and its name, for example: ### Button "Send"';
    return {
      value: [],
      problems: [syntaxProblem(heading.number, "The term has no name in quotes.", hint)],
    };
  }
  const { values, lines } = readFields(body);
  const parsed = termFieldsSchema.safeParse(values);
  if (parsed.success) {
    return { value: [{ ...parsed.data, name, line: heading.number }], problems: [] };
  }
  const problems = parsed.error.issues.map((issue) => {
    const key = String(issue.code === "unrecognized_keys" ? issue.keys[0] : (issue.path[0] ?? ""));
    const isMissing = issue.code !== "unrecognized_keys" && !(key in values);
    const reason =
      key === "type" && !isMissing
        ? "must be page, element, text, entity or role"
        : issue.code === "unrecognized_keys"
          ? "is not a field of this type of term"
          : isMissing
            ? "is missing"
            : issue.message;
    return syntaxProblem(
      lines[key] ?? heading.number,
      `Term "${name}": the field "${key}" ${reason}.`,
      "Correct the fields of the term. Field names and types are always in English.",
    );
  });
  return { value: [], problems };
}

/** Reads docs/01-lexicon.md: one level 3 heading for each term, followed by its fields. */
export function parseLexicon({ file, lines }: Document): Parsed<Term[]> {
  const parsed = sections(lines, 3).map((section) => parseTerm(file, section));
  return {
    value: parsed.flatMap(({ value }) => value),
    problems: parsed.flatMap(({ problems }) => problems),
  };
}

/** Finds a term by its canonical name or by a synonym. */
export function findTerm(terms: readonly Term[], word: string, type?: TermType): Term | undefined {
  return terms.find(
    (term) =>
      (type === undefined || term.type === type) &&
      (term.name === word || term.synonyms.includes(word)),
  );
}
