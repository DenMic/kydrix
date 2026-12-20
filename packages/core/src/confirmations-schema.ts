import { z } from "zod";
import { requirementIdSchema, timestampSchema } from "./identifiers.js";

/** Shape of .kydrix/confirmations.json: the texts a person has read and confirmed. */
export const confirmationsSchema = z.strictObject({
  version: z.literal(1),
  requirements: z.record(
    requirementIdSchema,
    z.strictObject({ hash: z.string().regex(/^[0-9a-f]{64}$/), at: timestampSchema }),
  ),
});
export type Confirmations = z.infer<typeof confirmationsSchema>;

export const NO_CONFIRMATIONS: Confirmations = { version: 1, requirements: {} };
