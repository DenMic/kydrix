import { entity, type DbAdapter } from "@kydrix/data";
import { expect, type Locator, type Page } from "@playwright/test";
import { z } from "zod";
import { MISSING_ELEMENT } from "./messages.js";
import type { Operation } from "./plan.js";

export type StepContext = {
  readonly page: Page;
  readonly origin: string;
  readonly database: DbAdapter;
  readonly timeoutMs: number;
};

type Match = { readonly field: string; readonly value: string };

const elementLocator = (page: Page, name: string): Locator =>
  page.locator(`[data-kydrix="${name.replace(/[\\"]/g, "\\$&")}"]`);

const visibleText = (page: Page, text: string): Locator =>
  page.getByText(text).filter({ visible: true });

/** Finding the element is a separate step, so a missing element is not a failed check. */
async function findElement({ page, timeoutMs }: StepContext, name: string): Promise<Locator> {
  const locator = elementLocator(page, name);
  try {
    await locator.first().waitFor({ state: "attached", timeout: timeoutMs });
  } catch (cause) {
    throw new Error(`${MISSING_ELEMENT} nothing has data-kydrix="${name}".`, { cause });
  }
  return locator;
}

/** A path of the lexicon can have variable parts: /blog/:slug matches /blog/hello. */
export function matchesPath(path: string, { pathname }: Pick<URL, "pathname">): boolean {
  const parts = path.split("/");
  const actual = pathname.replace(/(.)\/$/, "$1").split("/");
  return (
    parts.length === actual.length &&
    parts.every((part, index) => part.startsWith(":") || part === actual[index])
  );
}

async function choose(element: Locator, value: string, timeout: number): Promise<void> {
  const isSelect = (await element.and(element.page().locator("select")).count()) > 0;
  if (isSelect) await element.selectOption({ label: value }, { timeout });
  else await element.getByLabel(value, { exact: true }).check({ timeout });
}

/** Counts what the app saved. Values in a test are always text, whatever their type is. */
async function checkSaved(
  { database, timeoutMs: timeout }: StepContext,
  { name, match }: { readonly name: string; readonly match?: Match },
  count: number | "some",
): Promise<void> {
  const countSaved = async (): Promise<number> => {
    const records = await database.find(entity(name, z.looseObject({})));
    if (match === undefined) return records.length;
    return records.filter((record) => String(record[match.field]) === match.value).length;
  };
  const poll = expect.poll(countSaved, { timeout, message: `Number of saved "${name}"` });
  if (count === "some") await poll.toBeGreaterThan(0);
  else await poll.toBe(count);
}

/** Performs or checks one step. It throws when the step is not true within the time limit. */
export async function runOperation(operation: Operation, context: StepContext): Promise<void> {
  const { page, origin, database, timeoutMs: timeout } = context;
  const find = (name: string): Promise<Locator> => findElement(context, name);
  switch (operation.verb) {
    case "open-page":
      await page.goto(`${origin}${operation.path}`);
      return;
    case "press-button":
      return (await find(operation.name)).click({ timeout });
    case "type-text":
      return (await find(operation.name)).fill(operation.value, { timeout });
    case "choose-option":
      return choose(await find(operation.name), operation.value, timeout);
    case "create-entity":
      return database.save(entity(operation.entity, z.looseObject({})), operation.data);
    case "entity-exists":
      return checkSaved(context, { name: operation.entity, match: operation }, "some");
    case "count-entities":
      return checkSaved(context, { name: operation.entity }, operation.count);
    case "count-entities-with":
      return checkSaved(context, { name: operation.entity, match: operation }, operation.count);
    case "see-text":
    case "wait-for-text":
      return expect(visibleText(page, operation.text).first()).toBeVisible({ timeout });
    case "not-see-text":
      return expect(visibleText(page, operation.text)).toHaveCount(0, { timeout });
    case "see-page":
      return expect(page).toHaveURL((url) => matchesPath(operation.path, url), { timeout });
    case "button-disabled":
      return expect(await find(operation.name)).toBeDisabled({ timeout });
    case "button-enabled":
      return expect(await find(operation.name)).toBeEnabled({ timeout });
    case "count-elements":
      return expect(elementLocator(page, operation.name)).toHaveCount(operation.count, { timeout });
  }
}
