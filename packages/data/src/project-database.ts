import { resolve } from "node:path";
import type { DbAdapter } from "./db-adapter.js";
import { openSqlite } from "./sqlite-adapter.js";

const DEFAULT_PATH = ".kydrix/db/app.sqlite";

const open = new Map<string, DbAdapter>();

/** The database of the running app. KYDRIX_DB can name another file; each file opens once. */
export function projectDatabase(): DbAdapter {
  const name = process.env["KYDRIX_DB"] ?? DEFAULT_PATH;
  const path = name === ":memory:" ? name : resolve(name);
  const existing = open.get(path);
  if (existing !== undefined) return existing;
  const database = openSqlite(path);
  open.set(path, database);
  return database;
}
