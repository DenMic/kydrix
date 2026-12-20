import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import type { z } from "zod";
import type { DbAdapter, Where } from "./db-adapter.js";
import type { Entity } from "./entity.js";

/** Entities are stored as JSON, so changing a schema needs no migration. */
const SETUP = `
  PRAGMA busy_timeout = 5000;
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS records (
    id INTEGER PRIMARY KEY,
    entity TEXT NOT NULL,
    data TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS records_entity ON records (entity);
`;

type Filter = { readonly sql: string; readonly values: SQLInputValue[] };

/** SQLite has no booleans: json_extract returns 1 and 0. */
function toSqlValue(field: string, value: unknown): SQLInputValue {
  if (typeof value === "string" || typeof value === "number") return value;
  if (typeof value === "boolean") return Number(value);
  throw new TypeError(
    `The field "${field}" can only be compared with a text, a number or a boolean.`,
  );
}

/** The part of an entity that a filter needs, whatever its schema is. */
type Fields = { readonly entityName: string; readonly shape: object };

function toFilter(entity: Fields, where: Readonly<Record<string, unknown>> = {}): Filter {
  const conditions = Object.entries(where).filter(([, value]) => value !== undefined);
  const unknown = conditions.find(([field]) => !Object.hasOwn(entity.shape, field));
  if (unknown !== undefined) {
    throw new TypeError(`"${entity.entityName}" has no field "${unknown[0]}".`);
  }
  return {
    sql: ["entity = ?", ...conditions.map(() => "json_extract(data, ?) = ?")].join(" AND "),
    values: [
      entity.entityName,
      ...conditions.flatMap(([field, value]) => [`$."${field}"`, toSqlValue(field, value)]),
    ],
  };
}

function parseRecord<S extends z.ZodObject>(entity: Entity<S>, text: unknown): z.output<S> {
  try {
    return entity.parse(JSON.parse(String(text)));
  } catch (cause) {
    const message = `A saved "${entity.entityName}" does not follow its schema any more.`;
    throw new Error(message, { cause });
  }
}

/** Opens a SQLite file, creating it if needed. ":memory:" keeps the data in memory. */
export function openSqlite(path: string): DbAdapter {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const database = new DatabaseSync(path);
  database.exec(SETUP);
  const run = <T>(work: () => T): Promise<T> => Promise.resolve().then(work);
  return {
    save: (entity, data) =>
      run(() => {
        const insert = database.prepare("INSERT INTO records (entity, data) VALUES (?, ?)");
        insert.run(entity.entityName, JSON.stringify(data));
      }),
    find: <S extends z.ZodObject>(entity: Entity<S>, where?: Where<S>) =>
      run(() => {
        const { sql, values } = toFilter(entity, where);
        const select = database.prepare(`SELECT data FROM records WHERE ${sql} ORDER BY id`);
        return select.all(...values).map(({ data }) => parseRecord(entity, data));
      }),
    count: (entity, where) =>
      run(() => {
        const { sql, values } = toFilter(entity, where);
        const select = database.prepare(`SELECT count(*) AS total FROM records WHERE ${sql}`);
        return Number(select.get(...values)?.["total"]);
      }),
    reset: () =>
      run(() => {
        database.exec("DELETE FROM records");
      }),
    close: () =>
      run(() => {
        database.close();
      }),
  };
}
