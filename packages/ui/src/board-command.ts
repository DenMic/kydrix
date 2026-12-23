import { requirementIdSchema, testIdSchema } from "@kydrix/core";

const isRequirement = (id: unknown): boolean => requirementIdSchema.safeParse(id).success;
const isTest = (id: unknown): boolean => testIdSchema.safeParse(id).success;

/** The only commands the page can start. Everything else stays in the terminal. */
export function isBoardCommand(value: unknown): value is readonly string[] {
  if (!Array.isArray(value)) return false;
  const [name, ...rest] = value as readonly unknown[];
  switch (name) {
    case "docs":
    case "tests":
      return rest.length === 1 && rest[0] === "check";
    case "verify":
      return rest.length === 0;
    case "confirm":
      return rest.length > 0 && rest.every((id) => isRequirement(id) || isTest(id));
    case "reopen":
      return rest.length === 1 && isRequirement(rest[0]);
    default:
      return false;
  }
}
