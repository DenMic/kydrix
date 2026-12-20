import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { ifExists } from "@kydrix/core";
import type { Language } from "./keywords.js";
import { parseTests, type ParsedTests } from "./parser.js";

export const TESTS_DIR = "tests/lexical";

/** Reads every .tdl file of a project. */
export async function readTests(projectDir: string, language: Language): Promise<ParsedTests> {
  const names = (await ifExists(readdir(join(projectDir, TESTS_DIR)))) ?? [];
  const parsed = await Promise.all(
    names
      .filter((name) => name.endsWith(".tdl"))
      .toSorted()
      .map(async (name) => {
        const file = `${TESTS_DIR}/${name}`;
        return parseTests(await readFile(join(projectDir, file), "utf8"), { file, language });
      }),
  );
  return {
    tests: parsed.flatMap(({ tests }) => tests),
    problems: parsed.flatMap(({ problems }) => problems),
  };
}
