import {
  closest,
  findTerm,
  type Docs,
  type Problem,
  type Requirement,
  type Term,
} from "@kydrix/core";
import type { Step, Test } from "./ast.js";
import type { Argument } from "./match-step.js";

type Place = { readonly file: string; readonly line: number };

function checkTerm(argument: Argument, terms: readonly Term[], place: Place): Problem[] {
  const { type, text, column } = argument;
  if (type === "value" || type === "count" || type === "field") return [];
  if (findTerm(terms, text, type) !== undefined) return [];
  const base = { ...place, column, code: "TDL_UNKNOWN_TERM" } as const;
  const other = findTerm(terms, text);
  if (other !== undefined) {
    const message = `"${text}" is a term of type ${other.type}, but the step needs: ${type}.`;
    return [{ ...base, message, hint: "Use another phrase or another term." }];
  }
  const names = terms
    .filter((term) => term.type === type)
    .flatMap(({ name, synonyms }) => [name, ...synonyms]);
  const similar = closest(text, names);
  const start = similar === undefined ? "Add" : `Did you mean "${similar}"? Otherwise add`;
  const hint = `${start} "${text}" to docs/01-lexicon.md, which is a change of phase 1.`;
  return [{ ...base, message: `"${text}" is not in the lexicon (type: ${type}).`, hint }];
}

/** The field of a step must belong to the entity of the same step. */
function checkField({ args }: Step, terms: readonly Term[], place: Place): Problem[] {
  const { field, entity } = args;
  if (field === undefined || entity === undefined) return [];
  const term = findTerm(terms, entity.text, "entity");
  if (term?.type !== "entity") return [];
  const names = term.fields.map(({ name }) => name);
  if (names.includes(field.text)) return [];
  const message = `"${term.name}" has no field "${field.text}".`;
  const hint = `Use one of its fields: ${names.join(", ")}.`;
  return [{ ...place, column: field.column, code: "TDL_UNKNOWN_TERM", message, hint }];
}

function checkCoverage({ covers, file }: Test, requirements: readonly Requirement[]): Problem[] {
  return covers.flatMap(({ requirement: id, criterion, line, column }): Problem[] => {
    const requirement = requirements.find((candidate) => candidate.id === id);
    if (requirement === undefined) {
      const message = `${id} is not an active requirement.`;
      const hint = "Correct the identifier, or write the requirement first.";
      return [{ code: "TDL_UNKNOWN_REQUIREMENT", file, line, column, message, hint }];
    }
    const count = requirement.criteria.length;
    if (criterion >= 1 && criterion <= count) return [];
    const message = `${id} has no criterion ${String(criterion)}.`;
    const hint = `Its criteria go from 1 to ${String(count)}.`;
    return [{ code: "TDL_UNKNOWN_CRITERION", file, line, column, message, hint }];
  });
}

function checkTest(test: Test, terms: readonly Term[], active: readonly Requirement[]): Problem[] {
  const { file, role, steps } = test;
  return [
    ...checkCoverage(test, active),
    ...(role === undefined ? [] : checkTerm(role, terms, { file, line: role.line })),
    ...steps.flatMap((step) => {
      const place = { file, line: step.line };
      const found = Object.values(step.args).flatMap((arg) => checkTerm(arg, terms, place));
      return [...found, ...checkField(step, terms, place)];
    }),
  ];
}

function checkDuplicates(tests: readonly Test[]): Problem[] {
  return tests.flatMap(({ id, file, line, column }, index): Problem[] => {
    const original = tests.slice(0, index).find((other) => other.id === id);
    if (original === undefined) return [];
    const message = `${id} is already used in ${original.file}:${String(original.line)}.`;
    const hint = "Give the new test the next free number.";
    return [{ code: "TDL_DUPLICATE_ID", file, line, column, message, hint }];
  });
}

function checkUncovered(tests: readonly Test[], requirements: readonly Requirement[]): Problem[] {
  const covered = new Set(
    tests.flatMap(({ covers }) =>
      covers.map(({ requirement, criterion }) => `${requirement}/${String(criterion)}`),
    ),
  );
  return requirements.flatMap(({ id, file, line, criteria }) =>
    criteria.flatMap((criterion, index): Problem[] => {
      const number = String(index + 1);
      if (covered.has(`${id}/${number}`)) return [];
      const message = `${id} criterion ${number} has no test.`;
      const hint = `Write a test with the line: COVERS ${id} criterion ${number}.`;
      const place = { file, line: criterion[0]?.number ?? line };
      return [{ ...place, code: "TDL_UNCOVERED_CRITERION", message, hint }];
    }),
  );
}

export type CheckTestsOptions = {
  /** The requirements that must be covered: those that have passed phase 1. */
  readonly toCover: readonly string[];
};

/** Compares the tests with the lexicon and the requirements, without starting a browser. */
export function checkTests(
  tests: readonly Test[],
  { terms, requirements }: Docs,
  { toCover }: CheckTestsOptions,
): Problem[] {
  const active = requirements.filter(({ isRetired }) => !isRetired);
  const mustCover = active.filter(({ id }) => toCover.includes(id));
  return [
    ...checkDuplicates(tests),
    ...tests.flatMap((test) => checkTest(test, terms, active)),
    ...checkUncovered(tests, mustCover),
  ];
}
