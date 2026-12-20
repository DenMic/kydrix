import { expect, test } from "vitest";
import { missingFields, type FormSchema } from "./missing-fields.js";
import { page } from "./page.js";

const required = { safeParse: (value: unknown) => ({ success: typeof value === "string" }) };
const optional = { safeParse: () => ({ success: true }) };
const schema: FormSchema = { shape: { name: required, email: required, phone: optional } };

test("a page is the same component with its declaration", () => {
  const Contacts = () => null;
  const options = { name: "Contacts", implements: ["REQ-CONT-01"], roles: ["visitor"] };
  expect(page(Contacts, options)).toBe(Contacts);
  expect(page(Contacts, options).page).toEqual(options);
});

test("only required fields without a value are missing", () => {
  const form = new FormData();
  form.set("name", "  ");
  expect(missingFields(schema, form)).toEqual(["name", "email"]);
  form.set("name", "Anna");
  form.set("email", "not valid");
  expect(missingFields(schema, form)).toEqual([]);
});
