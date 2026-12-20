import { readFile } from "node:fs/promises";
import { describe, expect, test } from "vitest";
import { LANGUAGES, type Language } from "./keywords.js";
import { examplePhrase, matchStep, suggestPhrase } from "./match-step.js";
import { tokenizeLine, type Token } from "./tokenizer.js";
import { VERBS, type Verb } from "./verbs.js";

const GUIDE = new URL("../../../docs/lexical-tests.md", import.meta.url);

function tokens(text: string): readonly Token[] {
  const line = tokenizeLine(text);
  if (!line.ok) throw new Error(`Not closed: ${text}`);
  return line.tokens;
}

const verbsOf = (text: string, language: Language): string[] =>
  matchStep(tokens(text), language).map(({ verb }) => verb);

/** Every sentence must mean one thing only. A new verb adds its sentences here. */
const SENTENCES: Readonly<Record<Language, readonly (readonly [string, string])[]>> = {
  en: [
    ['I open the page "Contacts"', "open-page"],
    ['I press the button "Send"', "press-button"],
    ['I click "Send"', "press-button"],
    ['I type "a" in the field "Name"', "type-text"],
    ['I choose "Red" in "Color"', "choose-option"],
    ['I am signed in as "Editor"', "sign-in"],
    ['there is a "Message" with email "a@b.it"', "entity-exists"],
    ['there is an "Order" with code "1"', "entity-exists"],
    ['there is 1 "Message"', "count-entities"],
    ['there are 0 "Message"', "count-entities"],
    ['there is 1 "Message" with email "a@b.it"', "count-entities-with"],
    ['there are 2 "Message" with email "a@b.it"', "count-entities-with"],
    ['I see the text "Thanks"', "see-text"],
    ['I don\'t see the text "Thanks"', "not-see-text"],
    ['I don’t see the text "Thanks"', "not-see-text"],
    ['I do not see the text "Thanks"', "not-see-text"],
    ['I see the page "Contacts"', "see-page"],
    ['the button "Send" is disabled', "button-disabled"],
    ['the button "Send" is enabled', "button-enabled"],
    ['I see 3 "Card"', "count-elements"],
    ['I wait for the text "Thanks"', "wait-for-text"],
  ],
  it: [
    ['apro la pagina "Contatti"', "open-page"],
    ['premo il pulsante "Invia"', "press-button"],
    ['clicco su "Invia"', "press-button"],
    ['scrivo "a" nel campo "Nome"', "type-text"],
    ['scelgo "Rosso" in "Colore"', "choose-option"],
    ['sono autenticato come "Redattore"', "sign-in"],
    ['esiste un "Messaggio" con email "a@b.it"', "entity-exists"],
    ['esiste una "Prenotazione" con codice "1"', "entity-exists"],
    ['c\'è 1 "Messaggio"', "count-entities"],
    ['ci sono 0 "Messaggio"', "count-entities"],
    ['c’è 1 "Messaggio" con email "a@b.it"', "count-entities-with"],
    ['ci sono 2 "Messaggio" con email "a@b.it"', "count-entities-with"],
    ['vedo il testo "Grazie"', "see-text"],
    ['non vedo il testo "Grazie"', "not-see-text"],
    ['vedo la pagina "Contatti"', "see-page"],
    ['il pulsante "Invia" è disabilitato', "button-disabled"],
    ['il pulsante "Invia" è abilitato', "button-enabled"],
    ['vedo 3 "Scheda"', "count-elements"],
    ['attendo il testo "Grazie"', "wait-for-text"],
  ],
};

describe.each(LANGUAGES)("phrases in %s", (language) => {
  test.each(SENTENCES[language])("%s", (sentence, verb) => {
    expect(verbsOf(sentence, language)).toEqual([verb]);
  });

  const phrases = VERBS.flatMap((verb: Verb) =>
    verb.phrases[language].map((phrase) => [examplePhrase(verb, phrase), verb.id] as const),
  );

  test.each(phrases)("the phrase %s belongs to one verb", (phrase, verb) => {
    expect(verbsOf(phrase, language)).toEqual([verb]);
  });

  test("every verb has an example sentence", () => {
    const covered = new Set(SENTENCES[language].map(([, verb]) => verb));
    expect(VERBS.map(({ id }) => id).filter((id) => !covered.has(id))).toEqual([]);
  });

  test("the guide lists every phrase", async () => {
    const guide = await readFile(GUIDE, "utf8");
    expect(phrases.map(([phrase]) => phrase).filter((phrase) => !guide.includes(phrase))).toEqual(
      [],
    );
  });
});

test.each([
  "I open the page Contacts",
  'I open the page "Contacts" now',
  'I see 1.5 "Card"',
  'there is 1 "Message" with "email" "a"',
  'premo il pulsante "Send"',
])("no verb matches: %s", (sentence) => {
  expect(verbsOf(sentence, "en")).toEqual([]);
});

test("suggests the closest phrase", () => {
  expect(suggestPhrase(tokens('I press button "Send"'), "en")).toBe('I press the button "element"');
  expect(suggestPhrase(tokens("hello"), "en")).toBeUndefined();
});

test("a token knows its column, and quotes must be closed", () => {
  expect(tokenizeLine("  AND “two words” 12")).toEqual({
    ok: true,
    tokens: [
      { kind: "word", text: "AND", column: 3 },
      { kind: "string", text: "two words", column: 7 },
      { kind: "integer", text: "12", column: 19 },
    ],
  });
  expect(tokenizeLine('I click "Send')).toEqual({ ok: false, column: 9 });
});
