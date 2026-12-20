import { z } from "zod";
import {
  gateNameSchema,
  gateResultSchema,
  phaseSchema,
  requirementIdSchema,
  testIdSchema,
  testResultSchema,
  timestampSchema,
  type Phase,
} from "./identifiers.js";

export const STATE_VERSION = 1;

export const requirementStateSchema = z.strictObject({
  phase: phaseSchema,
  tests: z.array(testIdSchema),
  /** Absent until the tests of the requirement have run once. */
  result: testResultSchema.optional(),
});
export type RequirementState = z.infer<typeof requirementStateSchema>;

/** Shape of .kydrix/state.json. */
export const stateSchema = z
  .strictObject({
    version: z.literal(STATE_VERSION),
    phase: phaseSchema,
    requirements: z.record(requirementIdSchema, requirementStateSchema),
    lastGate: z
      .strictObject({ name: gateNameSchema, result: gateResultSchema, at: timestampSchema })
      .optional(),
  })
  .refine(({ phase, requirements }) => phase === projectPhase(requirements), {
    path: ["phase"],
    error: "must be the lowest phase among the requirements, or 1 when there are none",
  });
export type State = z.infer<typeof stateSchema>;

/** The project is in the lowest phase among its requirements, or in phase 1 when it has none. */
export function projectPhase(
  requirements: Readonly<Record<string, Pick<RequirementState, "phase">>>,
): Phase {
  const phases = Object.values(requirements).map(({ phase }) => phase);
  return phases.length === 0 ? 1 : phases.reduce((low, phase) => (phase < low ? phase : low));
}

/** The state with one requirement added, replaced or (with undefined) removed. */
export function withRequirement(
  state: State,
  id: string,
  requirement: RequirementState | undefined,
): State {
  const others = Object.entries(state.requirements).filter(([key]) => key !== id);
  const entries = requirement === undefined ? others : [...others, [id, requirement] as const];
  const requirements = Object.fromEntries(entries.toSorted(([a], [b]) => a.localeCompare(b)));
  return { ...state, requirements, phase: projectPhase(requirements) };
}
