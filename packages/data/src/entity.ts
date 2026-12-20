import type { z } from "zod";

/** A Zod schema tied to an entity of the lexicon. */
export type Entity<S extends z.ZodObject = z.ZodObject> = S & {
  /** Canonical name of the entity in the lexicon. */
  readonly entityName: string;
};

/**
 * Ties a Zod schema to an entity of the lexicon. It can run in the browser too, so the form and
 * the action share one schema.
 */
export function entity<S extends z.ZodObject>(name: string, schema: S): Entity<S> {
  return Object.assign(schema.clone(), { entityName: name });
}
