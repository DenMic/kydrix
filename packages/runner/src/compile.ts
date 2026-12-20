import { findTerm, type Problem, type Term, type TermType } from "@kydrix/core";
import type { Step, Test } from "@kydrix/tdl";
import type { Operation, TestPlan } from "./plan.js";

type Match = { readonly entity: string; readonly field: string; readonly value: string };

export type CompileOptions = {
  readonly terms: readonly Term[];
  /** A valid entity with this value, or undefined when the app has none. */
  readonly createSample: (match: Match) => Readonly<Record<string, unknown>> | undefined;
};

export type Compiled =
  | { readonly ok: true; readonly plan: TestPlan }
  | { readonly ok: false; readonly problems: readonly Problem[] };

type CompiledStep = Operation | { readonly unsupported: string };

const argument = ({ args }: Step, name: string): string => args[name]?.text ?? "";

/** The tests were checked before, so every name is in the lexicon. */
function term<T extends TermType>(
  terms: readonly Term[],
  name: string,
  type: T,
): Extract<Term, { type: T }> {
  const isExpected = (found: Term | undefined): found is Extract<Term, { type: T }> =>
    found?.type === type;
  const found = findTerm(terms, name, type);
  if (!isExpected(found)) throw new Error(`The ${type} "${name}" was not checked.`);
  return found;
}

function entityMatch(step: Step, terms: readonly Term[]): Match {
  const { name, fields } = term(terms, argument(step, "entity"), "entity");
  const field = fields.find((candidate) => candidate.name === argument(step, "field"));
  if (field === undefined) throw new Error(`A field of "${name}" was not checked.`);
  return { entity: name, field: field.code, value: argument(step, "value") };
}

function compileEntity(step: Step, { terms, createSample }: CompileOptions): CompiledStep {
  const match = entityMatch(step, terms);
  if (step.section !== "given") return { verb: "entity-exists", ...match };
  const data = createSample(match);
  if (data !== undefined) return { verb: "create-entity", entity: match.entity, data };
  const { entity, field, value } = match;
  return { unsupported: `no entity() in app/data/ accepts a "${entity}" with ${field} "${value}"` };
}

function compileStep(step: Step, options: CompileOptions): CompiledStep {
  const { terms } = options;
  const { verb } = step;
  const name = (type: TermType): string => term(terms, argument(step, type), type).name;
  const path = (): string => term(terms, argument(step, "page"), "page").path;
  const count = Number(argument(step, "count"));
  switch (verb) {
    case "open-page":
      return path().includes(":")
        ? { unsupported: `the URL ${path()} has a variable part, so it cannot be opened` }
        : { verb, path: path() };
    case "see-page":
      return { verb, path: path() };
    case "press-button":
    case "button-disabled":
    case "button-enabled":
      return { verb, name: name("element") };
    case "type-text":
    case "choose-option":
      return { verb, name: name("element"), value: argument(step, "value") };
    case "count-elements":
      return { verb, name: name("element"), count };
    case "see-text":
    case "not-see-text":
    case "wait-for-text":
      return { verb, text: name("text") };
    case "count-entities":
      return { verb, entity: name("entity"), count };
    case "count-entities-with":
      return { verb, ...entityMatch(step, terms), count };
    case "entity-exists":
      return compileEntity(step, options);
    case "sign-in":
      return { unsupported: "Kydrix cannot sign in yet" };
  }
}

/** Turns a checked test into a plan for the browser, or says which steps cannot run. */
export function compileTest(test: Test, options: CompileOptions): Compiled {
  const { id, title, file } = test;
  const compiled = test.steps.map((step) => ({ step, operation: compileStep(step, options) }));
  const problems = compiled.flatMap(({ step, operation }): Problem[] =>
    "unsupported" in operation
      ? [
          {
            code: "RUN_STEP_NOT_SUPPORTED",
            file,
            line: step.line,
            column: step.column,
            message: `${id} cannot run "${step.text}": ${operation.unsupported}.`,
            hint: "Correct the app if it is wrong, or write the test with other steps.",
          },
        ]
      : [],
  );
  if (problems.length > 0) return { ok: false, problems };
  const steps = compiled.flatMap(({ step: { text, line }, operation }) =>
    "unsupported" in operation ? [] : [{ text, line, operation }],
  );
  return { ok: true, plan: { id, title, file, steps } };
}
