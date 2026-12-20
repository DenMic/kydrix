import { z } from "zod";

/** Requirement identifier: REQ-<AREA>-<NN>, with an area of 2 to 8 uppercase letters. */
export const requirementIdSchema = z.string().regex(/^REQ-[A-Z]{2,8}-\d{2}$/);

/** Lexical test identifier: T-<AREA>-<NN>. */
export const testIdSchema = z.string().regex(/^T-[A-Z]{2,8}-\d{2}$/);

/** Local time with its offset, for example 2026-12-19T09:14:03.218+01:00. */
export const timestampSchema = z.iso.datetime({ offset: true });

export const phaseSchema = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]);
export type Phase = z.infer<typeof phaseSchema>;

export const gateNameSchema = z.enum(["docs check", "tests check", "build", "verify"]);
export type GateName = z.infer<typeof gateNameSchema>;

export const gateResultSchema = z.enum(["green", "red"]);
export type GateResult = z.infer<typeof gateResultSchema>;

/** The five outcomes of a lexical test. */
export const testResultSchema = z.enum(["green", "red", "missing-element", "invalid", "flaky"]);
export type TestResult = z.infer<typeof testResultSchema>;
