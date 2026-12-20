import { z } from "zod";
import type { Entity } from "./entity.js";

/** Tried in this order. They cover the usual fields: texts, emails, numbers, dates and links. */
const CANDIDATES: readonly unknown[] = [
  undefined,
  "Example",
  "example@example.com",
  1,
  true,
  "2026-01-01",
  "2026-01-01T10:00:00Z",
  "https://example.com",
  "+390212345678",
  "00000000-0000-4000-8000-000000000000",
  [],
  null,
];

/** The options of a z.enum(), also inside optional() and similar. */
function options(schema: z.core.$ZodType): readonly unknown[] {
  const { enum: values } = z.toJSONSchema(schema, { unrepresentable: "any", io: "input" });
  return values ?? [];
}

/**
 * A valid entity with the given value, for the tests that start with some data. A test writes
 * every value as text. Undefined when the schema needs values that cannot be guessed.
 */
export function createSample(
  entity: Entity,
  field: string,
  value: string,
): Readonly<Record<string, unknown>> | undefined {
  const given = [value, Number(value), value === "true"];
  const data = Object.entries<z.core.$ZodType>(entity.shape).map(([name, schema]) => {
    const values = name === field ? given : [...CANDIDATES, ...options(schema)];
    return [name, values.find((candidate) => z.safeParse(schema, candidate).success)] as const;
  });
  const parsed = entity.safeParse(Object.fromEntries(data));
  // A schema can change the value, for example to lowercase, and then the test would not find it.
  return parsed.success && String(parsed.data[field]) === value ? parsed.data : undefined;
}

/** Recognizes what entity() returns, also when another copy of Kydrix created it. */
export function isEntity(value: unknown): value is Entity {
  return value instanceof Object && "entityName" in value && "shape" in value;
}
