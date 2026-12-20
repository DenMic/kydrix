import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { findTerm, ifExists, type Term } from "@kydrix/core";
import type { Test } from "@kydrix/tdl";

const SOURCE_FILE = /\.tsx?$/;

async function readAppSource(projectDir: string): Promise<string> {
  const directory = join(projectDir, "app");
  const names = (await ifExists(readdir(directory, { recursive: true }))) ?? [];
  const files = names.filter((name) => SOURCE_FILE.test(name));
  const texts = await Promise.all(files.map((name) => readFile(join(directory, name), "utf8")));
  return texts.join("\n");
}

/** The pages and elements a test needs, with their canonical names. */
function neededNames({ steps }: Test, terms: readonly Term[]): string[] {
  return steps
    .flatMap(({ args }) => Object.values(args))
    .flatMap(({ type, text }) =>
      type === "page" || type === "element" ? (findTerm(terms, text, type)?.name ?? []) : [],
    );
}

/**
 * The tests that cannot pass yet, because the app never names a page or an element they use. It
 * needs no browser. A test left out of the list is not green: only running it can tell.
 */
export async function findRedTests(
  projectDir: string,
  tests: readonly Test[],
  terms: readonly Term[],
): Promise<string[]> {
  const source = await readAppSource(projectDir);
  return tests
    .filter((test) => neededNames(test, terms).some((name) => !source.includes(name)))
    .map(({ id }) => id);
}
