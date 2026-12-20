import { z } from "zod";
import { requirementIdSchema, testIdSchema, timestampSchema } from "./identifiers.js";

const confirmationSchema = z.strictObject({
  hash: z.string().regex(/^[0-9a-f]{64}$/),
  at: timestampSchema,
});

/** Shape of .kydrix/confirmations.json: the texts a person has read and confirmed. */
export const confirmationsSchema = z.strictObject({
  version: z.literal(1),
  requirements: z.record(requirementIdSchema, confirmationSchema),
  tests: z.record(testIdSchema, confirmationSchema).default({}),
});
export type Confirmations = z.infer<typeof confirmationsSchema>;

export const NO_CONFIRMATIONS: Confirmations = { version: 1, requirements: {}, tests: {} };
