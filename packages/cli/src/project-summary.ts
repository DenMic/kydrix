import type { Docs, Phase, Priority, State } from "@kydrix/core";

export const PHASES: Readonly<
  Record<Phase, { readonly title: string; readonly gate: string; readonly folder?: string }>
> = {
  1: { title: "Documentation", gate: "kydrix docs check", folder: "docs/" },
  2: { title: "Lexical tests", gate: "kydrix tests check", folder: "tests/lexical/" },
  3: { title: "Development", gate: "kydrix verify", folder: "app/" },
  4: { title: "Verification", gate: "kydrix verify" },
};

const PRIORITIES: readonly Priority[] = ["high", "medium", "low"];

export function isFinished({ phase, requirements }: State): boolean {
  return phase === 4 && Object.values(requirements).every(({ result }) => result === "green");
}

/** The requirement to work on now: in the phase of the project, the one with the top priority. */
export function currentRequirement(state: State, docs: Docs): string | undefined {
  if (isFinished(state)) return undefined;
  const rank = (id: string): number => {
    const requirement = docs.requirements.find((candidate) => candidate.id === id);
    return PRIORITIES.indexOf(requirement?.priority ?? "medium");
  };
  return Object.keys(state.requirements)
    .filter((id) => state.requirements[id]?.phase === state.phase)
    .toSorted((a, b) => rank(a) - rank(b) || a.localeCompare(b))[0];
}

/** For example: REQ-CONT-01 (phase 3, red). */
export function describeRequirement({ requirements }: State, id: string): string {
  const { phase = 1, result } = requirements[id] ?? {};
  return `${id} (phase ${String(phase)}${result === undefined ? "" : `, ${result}`})`;
}
