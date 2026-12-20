import type { TermType } from "@kydrix/core";
import type { Language } from "./keywords.js";

export type Section = "given" | "when" | "then";

/** What a verb does. The runner uses it to tell a failed check from a failed action. */
export type VerbKind = "action" | "setup" | "assertion" | "sync";

/** A term must be in the lexicon; a value is free text; a field belongs to the entity of the step. */
export type ArgumentType = TermType | "value" | "count" | "field";

export type Verb = {
  readonly id: string;
  readonly kind: VerbKind;
  readonly sections: readonly Section[];
  /** In a phrase {name} stands for an argument. */
  readonly arguments: Readonly<Record<string, ArgumentType>>;
  readonly phrases: Readonly<Record<Language, readonly string[]>>;
};

const ACTION = { kind: "action", sections: ["given", "when"] } as const;
const ASSERTION = { kind: "assertion", sections: ["then"] } as const;

/** The closed vocabulary of the lexical tests, shared by the checks and the runner. */
export const VERBS = [
  {
    ...ACTION,
    id: "open-page",
    arguments: { page: "page" },
    phrases: { en: ["I open the page {page}"], it: ["apro la pagina {page}"] },
  },
  {
    ...ACTION,
    id: "press-button",
    arguments: { element: "element" },
    phrases: {
      en: ["I press the button {element}", "I click {element}"],
      it: ["premo il pulsante {element}", "clicco su {element}"],
    },
  },
  {
    ...ACTION,
    id: "type-text",
    arguments: { value: "value", element: "element" },
    phrases: {
      en: ["I type {value} in the field {element}"],
      it: ["scrivo {value} nel campo {element}"],
    },
  },
  {
    ...ACTION,
    id: "choose-option",
    arguments: { value: "value", element: "element" },
    phrases: { en: ["I choose {value} in {element}"], it: ["scelgo {value} in {element}"] },
  },
  {
    kind: "setup",
    sections: ["given"],
    id: "sign-in",
    arguments: { role: "role" },
    phrases: { en: ["I am signed in as {role}"], it: ["sono autenticato come {role}"] },
  },
  {
    // It creates the data in GIVEN and checks it in THEN.
    kind: "setup",
    sections: ["given", "then"],
    id: "entity-exists",
    arguments: { entity: "entity", field: "field", value: "value" },
    phrases: {
      en: ["there is a {entity} with {field} {value}", "there is an {entity} with {field} {value}"],
      it: ["esiste un {entity} con {field} {value}", "esiste una {entity} con {field} {value}"],
    },
  },
  {
    ...ASSERTION,
    id: "count-entities",
    arguments: { count: "count", entity: "entity" },
    phrases: {
      en: ["there is {count} {entity}", "there are {count} {entity}"],
      it: ["c'è {count} {entity}", "ci sono {count} {entity}"],
    },
  },
  {
    ...ASSERTION,
    id: "count-entities-with",
    arguments: { count: "count", entity: "entity", field: "field", value: "value" },
    phrases: {
      en: [
        "there is {count} {entity} with {field} {value}",
        "there are {count} {entity} with {field} {value}",
      ],
      it: [
        "c'è {count} {entity} con {field} {value}",
        "ci sono {count} {entity} con {field} {value}",
      ],
    },
  },
  {
    ...ASSERTION,
    id: "see-text",
    arguments: { text: "text" },
    phrases: { en: ["I see the text {text}"], it: ["vedo il testo {text}"] },
  },
  {
    ...ASSERTION,
    id: "not-see-text",
    arguments: { text: "text" },
    phrases: {
      en: ["I don't see the text {text}", "I do not see the text {text}"],
      it: ["non vedo il testo {text}"],
    },
  },
  {
    ...ASSERTION,
    id: "see-page",
    arguments: { page: "page" },
    phrases: { en: ["I see the page {page}"], it: ["vedo la pagina {page}"] },
  },
  {
    ...ASSERTION,
    id: "button-disabled",
    arguments: { element: "element" },
    phrases: {
      en: ["the button {element} is disabled"],
      it: ["il pulsante {element} è disabilitato"],
    },
  },
  {
    ...ASSERTION,
    id: "button-enabled",
    arguments: { element: "element" },
    phrases: {
      en: ["the button {element} is enabled"],
      it: ["il pulsante {element} è abilitato"],
    },
  },
  {
    ...ASSERTION,
    id: "count-elements",
    arguments: { count: "count", element: "element" },
    phrases: { en: ["I see {count} {element}"], it: ["vedo {count} {element}"] },
  },
  {
    kind: "sync",
    sections: ["given", "when", "then"],
    id: "wait-for-text",
    arguments: { text: "text" },
    phrases: { en: ["I wait for the text {text}"], it: ["attendo il testo {text}"] },
  },
] as const satisfies readonly Verb[];

export type VerbId = (typeof VERBS)[number]["id"];
