import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { z } from "zod";
import { action } from "./action.js";
import type { DbAdapter } from "./db-adapter.js";
import { entity } from "./entity.js";
import { projectDatabase } from "./project-database.js";
import { openSqlite } from "./sqlite-adapter.js";

const Message = entity(
  "Message",
  z.object({
    name: z.string().min(1),
    email: z.email("Enter a valid email"),
    isRead: z.boolean().default(false),
    tags: z.array(z.string()).optional(),
  }),
);
const Other = entity("Other", z.object({ name: z.string() }));
const ANNA = { name: "Anna", email: "anna@example.com", isRead: false };

let db: DbAdapter;

beforeEach(() => {
  db = openSqlite(":memory:");
});
afterEach(async () => {
  await db.close();
  vi.unstubAllEnvs();
});

test("an entity is a Zod schema with the name of the lexicon", () => {
  const schema = z.object({ name: z.string() });
  expect(entity("Person", schema).entityName).toBe("Person");
  expect(entity("Person", schema).parse({ name: "Anna" })).toEqual({ name: "Anna" });
  expect("entityName" in schema).toBe(false);
});

test("saves, finds and counts each entity separately", async () => {
  await db.save(Message, ANNA);
  await db.save(Message, { ...ANNA, name: "Luca", isRead: true });
  await db.save(Other, { name: "Anna" });
  expect(await db.find(Message, { name: "Anna" })).toEqual([ANNA]);
  expect(await db.count(Message)).toBe(2);
  expect(await db.count(Message, { isRead: true })).toBe(1);
  expect(await db.count(Message, { name: "' OR 1=1 --" })).toBe(0);
  await db.reset();
  expect(await db.count(Message)).toBe(0);
});

test("a filter on an unknown field is an error", async () => {
  const where = { age: 3 } as Record<string, unknown>;
  await expect(db.count(Message, where)).rejects.toThrow('"Message" has no field "age"');
});

const send = (fields: readonly (readonly [string, string])[]) => {
  const body = new FormData();
  for (const [name, value] of fields) body.append(name, value);
  return { request: new Request("http://localhost/contacts", { method: "POST", body }) };
};

test("an action runs only with valid data", async () => {
  vi.stubEnv("KYDRIX_DB", ":memory:");
  const run = vi.fn(() => Promise.resolve({ ok: true } as const));
  const save = action({ implements: ["REQ-CONT-01"], input: Message, run });
  expect(save.implements).toEqual(["REQ-CONT-01"]);

  const wrong = await save(
    send([
      ["name", "Anna"],
      ["email", "anna@"],
    ]),
  );
  expect(wrong).toEqual({ ok: false, errors: { email: "Enter a valid email" } });
  expect(run).not.toHaveBeenCalled();

  const tags = [
    ["tags", "a"],
    ["tags", "b"],
  ] as const;
  expect(await save(send([["name", "Anna"], ["email", ANNA.email], ...tags]))).toEqual({
    ok: true,
  });
  expect(run).toHaveBeenCalledWith({ ...ANNA, tags: ["a", "b"] }, expect.anything());
});

test("the database of the project opens once", () => {
  vi.stubEnv("KYDRIX_DB", ":memory:");
  expect(projectDatabase()).toBe(projectDatabase());
});
