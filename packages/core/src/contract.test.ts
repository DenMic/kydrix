import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { z } from "zod";
import { parseEventLine } from "./event-log.js";
import { confirmationsSchema } from "./confirmations-schema.js";
import { eventSchema } from "./event-schema.js";
import { reportSchema } from "./report-schema.js";
import { stateSchema } from "./state-schema.js";

const fixture = (path: string): string =>
  readFileSync(new URL(`../fixtures/${path}`, import.meta.url), "utf8");
const lines = (path: string): string[] => fixture(path).trim().split("\n");

test.each(["state.json", "state-new-project.json"])("accepts the example %s", (name) => {
  expect(stateSchema.safeParse(JSON.parse(fixture(`valid/${name}`))).error).toBeUndefined();
});

const invalidStates = JSON.parse(fixture("invalid/states.json")) as Record<string, unknown>;
test.each(Object.entries(invalidStates))("rejects a state with: %s", (_, state) => {
  expect(stateSchema.safeParse(state).success).toBe(false);
});

test("accepts one example of every event type", () => {
  const results = lines("valid/events.log").map((line, index) => parseEventLine(line, index + 1));
  expect(results.filter(({ ok }) => !ok)).toEqual([]);
  const seen = results.flatMap((result) => (result.ok ? [result.value.type] : []));
  const known = eventSchema.options.map(({ shape }) => shape.type.value);
  expect(seen.toSorted()).toEqual(known.toSorted());
});

test.each(lines("invalid/events.log"))("rejects the event %s", (line) => {
  expect(parseEventLine(line, 7)).toMatchObject({
    ok: false,
    problem: { code: "EVENT_INVALID", file: ".kydrix/events.log", line: 7 },
  });
});

// The published JSON Schemas. After an intended change run `pnpm test -u` and review the diff.
test.each([
  ["state", stateSchema],
  ["confirmations", confirmationsSchema],
  ["event", eventSchema],
  ["report", reportSchema],
])("the JSON Schema of %s is up to date", async (name, schema) => {
  const json = `${JSON.stringify(z.toJSONSchema(schema), null, 2)}\n`;
  await expect(json).toMatchFileSnapshot(`../schemas/${name}.schema.json`);
});
