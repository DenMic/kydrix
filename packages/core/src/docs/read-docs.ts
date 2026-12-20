import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { ifExists } from "../file-system.js";
import type { Problem } from "../result.js";
import { parseLexicon, type Parsed, type Term } from "./lexicon.js";
import { toDocument, type Document } from "./markdown.js";
import { parsePageMap, type PageEntry } from "./page-map.js";
import { parseRequirements, type Requirement } from "./requirements.js";

export const VISION_FILE = "docs/00-vision.md";
export const LEXICON_FILE = "docs/01-lexicon.md";
export const PAGES_FILE = "docs/02-pages.md";
export const REQUIREMENTS_DIR = "docs/requirements";

/** The whole documentation of a project, with the errors found while reading it. */
export type Docs = {
  readonly terms: readonly Term[];
  readonly pages: readonly PageEntry[];
  readonly requirements: readonly Requirement[];
  readonly problems: readonly Problem[];
};

async function readDocument(projectDir: string, file: string): Promise<Parsed<Document>> {
  const text = await ifExists(readFile(join(projectDir, file), "utf8"));
  const value = toDocument(file, text ?? "");
  if (text !== undefined) return { value, problems: [] };
  const problem = {
    code: "DOCS_MISSING_FILE",
    file,
    message: "The file is missing.",
    hint: "Create it: the documentation always has a vision, a lexicon, a page map and requirements.",
  } as const;
  return { value, problems: [problem] };
}

function checkVision({ file, lines }: Document): Problem[] {
  const hasText = lines.some(({ text }) => text.trim() !== "" && !text.startsWith("#"));
  if (hasText) return [];
  const message = "The vision is empty.";
  const hint = "Write what the site does, for whom, with which tone, and what it leaves out.";
  return [{ code: "DOCS_EMPTY", file, line: 1, message, hint }];
}

async function readRequirements(projectDir: string): Promise<Parsed<Requirement[]>> {
  const names = (await ifExists(readdir(join(projectDir, REQUIREMENTS_DIR)))) ?? [];
  const markdown = names.filter((name) => name.toLowerCase().endsWith(".md")).toSorted();
  const misnamed = markdown.filter((name) => !/^REQ-[A-Z]{2,8}\.md$/.test(name));
  const documents = await Promise.all(
    markdown
      .filter((name) => !misnamed.includes(name))
      .map((name) => readDocument(projectDir, `${REQUIREMENTS_DIR}/${name}`)),
  );
  const parsed = documents.map(({ value }) => parseRequirements(value));
  const value = parsed.flatMap((result) => result.value);
  const problems: Problem[] = misnamed.map((name) => ({
    code: "DOCS_INVALID_ID",
    file: `${REQUIREMENTS_DIR}/${name}`,
    message: "The file name does not contain a valid area.",
    hint: "Use REQ-<AREA>.md, with 2 to 8 uppercase letters, for example REQ-CONT.md.",
  }));
  problems.push(...parsed.flatMap((result) => result.problems));
  if (value.length === 0 && problems.length === 0) {
    problems.push({
      code: "DOCS_EMPTY",
      file: REQUIREMENTS_DIR,
      message: "There are no requirements.",
      hint: "Describe at least one in a file such as docs/requirements/REQ-CONT.md.",
    });
  }
  return { value, problems };
}

/** Reads and parses the documentation. It checks each file alone; checkDocs compares them. */
export async function readDocs(projectDir: string): Promise<Docs> {
  const [vision, lexicon, pageMap, requirements] = await Promise.all([
    readDocument(projectDir, VISION_FILE),
    readDocument(projectDir, LEXICON_FILE),
    readDocument(projectDir, PAGES_FILE),
    readRequirements(projectDir),
  ]);
  const terms = parseLexicon(lexicon.value);
  const pages = parsePageMap(pageMap.value);
  const visionProblems = vision.problems.length > 0 ? vision.problems : checkVision(vision.value);
  return {
    terms: terms.value,
    pages: pages.value,
    requirements: requirements.value,
    problems: [
      ...visionProblems,
      ...lexicon.problems,
      ...terms.problems,
      ...pageMap.problems,
      ...pages.problems,
      ...requirements.problems,
    ],
  };
}
