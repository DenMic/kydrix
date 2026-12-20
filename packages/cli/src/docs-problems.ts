import {
  checkDocs,
  type Confirmations,
  type Docs,
  type Problem,
  type Requirement,
  type State,
} from "@kydrix/core";
import type { Project } from "./record-command.js";

function confirmationProblem(
  { id, hash, file, line }: Requirement,
  { requirements }: Confirmations,
): Problem[] {
  const confirmed = requirements[id];
  if (confirmed?.hash === hash) return [];
  const hint = `Read it, then confirm it with \`kydrix confirm ${id}\`.`;
  if (confirmed === undefined) {
    const message = `${id} has not been confirmed yet.`;
    return [{ code: "DOCS_NOT_CONFIRMED", file, line, message, hint }];
  }
  const message = `${id} changed after it was confirmed.`;
  return [{ code: "DOCS_CHANGED_AFTER_CONFIRM", file, line, message, hint }];
}

const isOnlyOpened = (id: string, { requirements }: State): boolean => {
  const requirement = requirements[id];
  return requirement?.phase === 1 && requirement.tests.length === 0;
};

/** Errors in the text come first: confirming a requirement that must still change is useless. */
export function findDocsProblems(
  docs: Docs,
  { state, confirmations, settings }: Project,
  mustBeConfirmed: (id: string) => boolean,
): Problem[] {
  const confirmed = Object.keys(confirmations.requirements);
  // One opened with `reopen --new` and never written can simply be abandoned.
  const started = Object.keys(state.requirements).filter((id) => !isOnlyOpened(id, state));
  const ids = [...started, ...confirmed];
  const knownIds = [...new Set(ids)].toSorted();
  const problems = checkDocs(docs, { knownIds, siteLanguage: settings.siteLanguage });
  if (problems.length > 0) return problems;
  return docs.requirements
    .filter(({ id, isRetired }) => !isRetired && mustBeConfirmed(id))
    .flatMap((requirement) => confirmationProblem(requirement, confirmations));
}
