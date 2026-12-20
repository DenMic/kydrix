import { z } from "zod";
import { errorCodeSchema } from "./error-codes.js";
import {
  gateNameSchema,
  gateResultSchema,
  phaseSchema,
  requirementIdSchema,
  testIdSchema,
  testResultSchema,
  timestampSchema,
} from "./identifiers.js";

export const EVENT_VERSION = 1;

const text = z.string().min(1);
const count = z.int().min(0);
const position = z.int().min(1);

const envelope = {
  v: z.literal(EVENT_VERSION),
  seq: position,
  ts: timestampSchema,
  run: text,
  source: z.enum(["cli", "hook", "agent"]),
  req: requirementIdSchema.optional(),
  test: testIdSchema.optional(),
};
const ofRequirement = { ...envelope, req: requirementIdSchema };
const ofTest = { ...envelope, test: testIdSchema };

const stepData = { index: position, text, pos: text };
const fingerprintData = z.strictObject({ file: text, hash: z.string().regex(/^[0-9a-f]{64}$/) });

/** One line of .kydrix/events.log. The list of types is closed. */
export const eventSchema = z.discriminatedUnion("type", [
  z.strictObject({
    ...envelope,
    type: z.literal("project.created"),
    data: z.strictObject({ name: text }),
  }),
  z.strictObject({
    ...envelope,
    type: z.literal("command.start"),
    data: z.strictObject({ command: text, args: z.array(z.string()) }),
  }),
  z.strictObject({
    ...envelope,
    type: z.literal("command.end"),
    data: z.strictObject({ command: text, exitCode: z.int().min(0).max(5), durationMs: count }),
  }),
  z.strictObject({
    ...envelope,
    type: z.literal("gate.start"),
    data: z.strictObject({ gate: gateNameSchema }),
  }),
  z.strictObject({
    ...envelope,
    type: z.literal("gate.end"),
    data: z.strictObject({ gate: gateNameSchema, result: gateResultSchema, errors: count }),
  }),
  z.strictObject({
    ...ofRequirement,
    type: z.literal("requirement.phase"),
    data: z.strictObject({ from: phaseSchema, to: phaseSchema, reason: text }),
  }),
  z.strictObject({ ...ofTest, type: z.literal("test.generated"), data: fingerprintData }),
  z.strictObject({ ...ofTest, type: z.literal("test.confirmed"), data: fingerprintData }),
  z.strictObject({
    ...ofTest,
    type: z.literal("test.start"),
    data: z.strictObject({ browser: text, attempt: position }),
  }),
  z.strictObject({
    ...ofTest,
    type: z.literal("test.end"),
    data: z.strictObject({
      browser: text,
      attempt: position,
      result: testResultSchema,
      screenshot: text.optional(),
    }),
  }),
  z.strictObject({ ...ofTest, type: z.literal("step.start"), data: z.strictObject(stepData) }),
  z.strictObject({
    ...ofTest,
    type: z.literal("step.end"),
    data: z.strictObject({ ...stepData, result: testResultSchema, durationMs: count }),
  }),
  z.strictObject({ ...envelope, type: z.literal("build.start"), data: z.strictObject({}) }),
  z.strictObject({
    ...envelope,
    type: z.literal("build.end"),
    data: z.strictObject({ result: gateResultSchema, errors: count }),
  }),
  z.strictObject({
    ...envelope,
    type: z.literal("server.started"),
    data: z.strictObject({ url: z.url() }),
  }),
  z.strictObject({
    ...envelope,
    type: z.literal("hook.blocked"),
    data: z.strictObject({ file: text, phase: phaseSchema, reason: text }),
  }),
  z.strictObject({
    ...envelope,
    type: z.literal("agent.edit"),
    data: z.strictObject({ file: text, tool: text }),
  }),
  z.strictObject({
    ...envelope,
    type: z.literal("agent.stop"),
    data: z.strictObject({ agent: text }),
  }),
  z.strictObject({
    ...envelope,
    type: z.literal("error"),
    data: z.strictObject({ code: errorCodeSchema, message: text }),
  }),
]);
export type KydrixEvent = z.infer<typeof eventSchema>;
export type EventType = KydrixEvent["type"];

type WithoutLogFields<E> = E extends unknown ? Omit<E, "v" | "seq" | "ts"> : never;
/** What a caller provides; the log adds version, sequence number and time. */
export type EventInput = WithoutLogFields<KydrixEvent>;
