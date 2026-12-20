import type { z } from "zod";
import type { Entity } from "./entity.js";

/** Fields that must have exactly these values. */
export type Where<S extends z.ZodObject> = Readonly<Partial<z.output<S>>>;

/** What an action can do with the data. Values must be representable in JSON. */
export interface Database {
  save<S extends z.ZodObject>(entity: Entity<S>, data: z.output<S>): Promise<void>;
  find<S extends z.ZodObject>(entity: Entity<S>, where?: Where<S>): Promise<z.output<S>[]>;
  count<S extends z.ZodObject>(entity: Entity<S>, where?: Where<S>): Promise<number>;
}

/** A database Kydrix can use. The test runner empties it before every test. */
export interface DbAdapter extends Database {
  reset(): Promise<void>;
  close(): Promise<void>;
}
