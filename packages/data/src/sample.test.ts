import { expect, test } from "vitest";
import { z } from "zod";
import { entity } from "./entity.js";
import { createSample, isEntity } from "./sample.js";

const Order = entity(
  "Order",
  z.object({
    email: z.email(),
    quantity: z.int().min(1),
    isPaid: z.boolean(),
    day: z.iso.date(),
    status: z.enum(["new", "sent"]),
    note: z.string().optional(),
  }),
);

test("a sample is valid and has the given value with its own type", () => {
  expect(createSample(Order, "quantity", "3")).toMatchObject({ quantity: 3, status: "new" });
  expect(createSample(Order, "isPaid", "false")).toMatchObject({ isPaid: false });
  expect(createSample(Order, "status", "sent")).toMatchObject({ status: "sent" });
  expect(Order.safeParse(createSample(Order, "email", "a@example.com")).success).toBe(true);
});

test("there is no sample when a value cannot be valid or guessed", () => {
  expect(createSample(Order, "email", "wrong")).toBeUndefined();
  const Product = entity("Product", z.object({ name: z.string(), sku: z.string().length(4) }));
  expect(createSample(Product, "name", "Pen")).toBeUndefined();
  const Lower = entity("Lower", z.object({ name: z.string().toLowerCase() }));
  expect(createSample(Lower, "name", "Pen")).toBeUndefined();
});

test("entities are told apart from other exports", () => {
  expect(isEntity(Order)).toBe(true);
  expect([z.object({}), undefined, "Order"].some(isEntity)).toBe(false);
});
