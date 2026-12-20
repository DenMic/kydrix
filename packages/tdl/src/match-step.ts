import { closest } from "@kydrix/core";
import type { Language } from "./keywords.js";
import type { Token } from "./tokenizer.js";
import { VERBS, type ArgumentType, type Section, type Verb, type VerbId } from "./verbs.js";

export type Argument = {
  readonly type: ArgumentType;
  readonly text: string;
  readonly column: number;
};

export type StepMatch = {
  readonly verb: VerbId;
  readonly sections: readonly Section[];
  readonly args: Readonly<Record<string, Argument>>;
};

/** Every argument is a quoted string, except counts and the names of fields. */
function tokenKind(type: ArgumentType): Token["kind"] {
  if (type === "count") return "integer";
  return type === "field" ? "word" : "string";
}

const normalize = (word: string): string => word.replaceAll("’", "'").toLowerCase();

/** Matches the whole step against one phrase, word by word. */
function matchPhrase(
  verb: Verb,
  phrase: string,
  tokens: readonly Token[],
): Record<string, Argument> | undefined {
  const parts = phrase.split(" ");
  if (parts.length !== tokens.length) return undefined;
  const args: Record<string, Argument> = {};
  for (const [index, token] of tokens.entries()) {
    const part = parts[index] ?? "";
    const name = /^\{(\w+)\}$/.exec(part)?.[1];
    if (name === undefined) {
      if (token.kind !== "word" || normalize(token.text) !== normalize(part)) return undefined;
      continue;
    }
    const type = verb.arguments[name];
    if (type === undefined || token.kind !== tokenKind(type)) return undefined;
    args[name] = { type, text: token.text, column: token.column };
  }
  return args;
}

/** All the verbs a step can mean. A valid step has exactly one. */
export function matchStep(tokens: readonly Token[], language: Language): StepMatch[] {
  return VERBS.flatMap((verb) => {
    const args = verb.phrases[language]
      .map((phrase) => matchPhrase(verb, phrase, tokens))
      .find((found) => found !== undefined);
    return args === undefined ? [] : [{ verb: verb.id, sections: verb.sections, args }];
  });
}

/** A phrase with an example for each argument: I press the button "element". */
export function examplePhrase(verb: Verb, phrase: string): string {
  return phrase.replace(/\{(\w+)\}/g, (_, name: string) => {
    const type = verb.arguments[name];
    if (type === "count") return "1";
    return type === "field" ? "field" : `"${name}"`;
  });
}

/** The phrase that looks most like a step that matches none. */
export function suggestPhrase(tokens: readonly Token[], language: Language): string | undefined {
  const phrases = VERBS.flatMap((verb: Verb) =>
    verb.phrases[language].map((phrase) => ({
      shape: phrase.replace(/\{\w+\}/g, "_"),
      text: examplePhrase(verb, phrase),
    })),
  );
  const shape = tokens.map(({ kind, text }) => (kind === "word" ? text : "_")).join(" ");
  const found = closest(
    shape,
    phrases.map((phrase) => phrase.shape),
  );
  return phrases.find((phrase) => phrase.shape === found)?.text;
}
