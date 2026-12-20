import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { checkDocs } from "./check-docs.js";
import { parseLexicon } from "./lexicon.js";
import { capitalizedWords, quotes, toDocument } from "./markdown.js";
import { readDocs } from "./read-docs.js";
import { parseRequirements } from "./requirements.js";

const CONTACTS = fileURLToPath(new URL("../../../../examples/contacts/docs", import.meta.url));
const LEXICON = "docs/01-lexicon.md";
const PAGES = "docs/02-pages.md";
const REQUIREMENTS = "docs/requirements/REQ-CONT.md";

let projectDir: string;

beforeEach(async () => {
  projectDir = await mkdtemp(join(tmpdir(), "kydrix-docs-"));
  await cp(CONTACTS, join(projectDir, "docs"), { recursive: true });
});
afterEach(async () => {
  await rm(projectDir, { recursive: true, force: true, maxRetries: 10 });
});

async function edit(file: string, from: string, to: string): Promise<void> {
  const text = (await readFile(join(projectDir, file), "utf8")).replaceAll("\r\n", "\n");
  if (!text.includes(from)) throw new Error(`${file} does not contain: ${from}`);
  await writeFile(join(projectDir, file), text.replace(from, to));
}

async function check(knownIds: string[] = [], siteLanguage = "en"): Promise<string[]> {
  const problems = checkDocs(await readDocs(projectDir), { knownIds, siteLanguage });
  return problems.map(({ code, file, line = 0 }) => `${code} ${file}:${String(line)}`);
}

describe("documentation of a project", () => {
  test("the Contacts example has no problems", async () => {
    expect(await check(["REQ-CONT-01"])).toEqual([]);
  });

  test.each([
    ["a vision without text", "docs/00-vision.md", /^[^#]+$/gm, "DOCS_EMPTY docs/00-vision.md:1"],
  ])("finds %s", async (_, file, pattern, expected) => {
    const text = await readFile(join(projectDir, file), "utf8");
    await writeFile(join(projectDir, file), text.replace(pattern, "\n"));
    expect(await check()).toEqual([expected]);
  });

  test.each([
    ["a missing code", LEXICON, "- code: Contacts\n", "", "DOCS_SYNTAX", 7],
    ["an unknown field", LEXICON, "- code: Contacts", "- kode: Contacts", "DOCS_SYNTAX", 10],
    ["an unknown type", LEXICON, "- type: page", "- type: pagina", "DOCS_SYNTAX", 9],
    [
      "a page that is not defined",
      LEXICON,
      "- page: Contacts",
      "- page: Home",
      "DOCS_UNKNOWN_PAGE",
      17,
    ],
    ["a repeated term", LEXICON, '"Email address"', '"Name"', "DOCS_DUPLICATE_TERM", 30],
    ["a different URL", PAGES, "`/contacts`", "`/contact`", "DOCS_PAGE_MISMATCH", 5],
    ["an unknown role", PAGES, "Visitor", "Admin", "DOCS_UNKNOWN_TERM", 5],
    ["an unknown element", PAGES, '"Send"', '"Submit"', "DOCS_UNKNOWN_TERM", 5],
    ["an incomplete row", PAGES, "| `/contacts` ", "", "DOCS_SYNTAX", 5],
    [
      "an unknown quoted term",
      REQUIREMENTS,
      'button "Send"',
      'button "Submit"',
      "DOCS_UNKNOWN_TERM",
      11,
    ],
    [
      "an unknown capitalized word",
      REQUIREMENTS,
      "is disabled",
      "hides the Footer",
      "DOCS_UNKNOWN_TERM",
      13,
    ],
    ["a wrong priority", REQUIREMENTS, "Priority: high", "Priority: urgent", "DOCS_SYNTAX", 7],
    ["a wrong criterion number", REQUIREMENTS, "\n2. With", "\n4. With", "DOCS_SYNTAX", 12],
    ["an ID of another area", REQUIREMENTS, "REQ-CONT-01", "REQ-AUTH-01", "DOCS_INVALID_ID", 3],
  ])("finds %s", async (_, file, from, to, code, line) => {
    await edit(file, from, to);
    expect(await check()).toContain(`${code} ${file}:${String(line)}`);
  });

  test("finds a missing page map", async () => {
    await rm(join(projectDir, PAGES));
    expect(await check()).toContain(`DOCS_MISSING_FILE ${PAGES}:0`);
  });

  test("finds an ID that has disappeared, unless the requirement is retired", async () => {
    await edit(REQUIREMENTS, "REQ-CONT-01", "REQ-CONT-02");
    expect(await check(["REQ-CONT-01"])).toEqual([`DOCS_ID_CHANGED ${REQUIREMENTS}:0`]);
    const retired = "\n## REQ-CONT-01 Old idea\n\nStatus: retired\n\n## REQ-CONT-02";
    await edit(REQUIREMENTS, "## REQ-CONT-02", retired);
    expect(await check(["REQ-CONT-01"])).toEqual([]);
  });

  test("finds a repeated ID", async () => {
    const path = join(projectDir, REQUIREMENTS);
    const text = await readFile(path, "utf8");
    await writeFile(path, `${text}\n${text.slice(text.indexOf("## REQ"))}`);
    expect(await check()).toEqual([`DOCS_DUPLICATE_ID ${REQUIREMENTS}:15`]);
  });

  test("suggests the closest term", async () => {
    await edit(REQUIREMENTS, 'button "Send"', 'button "Sned"');
    const problems = checkDocs(await readDocs(projectDir), { knownIds: [], siteLanguage: "en" });
    expect(problems[0]?.hint).toContain('Did you mean "Send"?');
  });

  test("ignores capital letters in German", async () => {
    await edit(REQUIREMENTS, "is disabled", "versteckt die Seite");
    expect(await check([], "de")).toEqual([]);
    expect(await check([], "en")).toHaveLength(1);
  });
});

describe("markdown", () => {
  const block = (text: string) => toDocument("x.md", text).lines;

  test("finds quotes with their position, also across lines and with curly quotes", () => {
    expect(quotes(block('see "Send"\n  and “Thank\n  you”'))).toEqual([
      { text: "Send", line: 1, column: 5 },
      { text: "Thank you", line: 2, column: 7 },
    ]);
  });

  test("ignores comments without moving the following lines", () => {
    expect(quotes(block('<!-- "a"\n"b" -->\n"c"'))).toEqual([{ text: "c", line: 3, column: 1 }]);
  });

  test("keeps only capital letters that can be terms", () => {
    const text = 'The form saves a Message. Then I see a PDF, "Any Text" and l\'Utente.';
    expect(capitalizedWords(block(text)).map((word) => word.text)).toEqual(["Message", "Utente"]);
  });
});

test("reads entity fields with a name for people and one for the code", () => {
  const text =
    '### Entità "Messaggio"\n- type: entity\n- code: Message\n- fields: nome (name), email';
  const { value, problems } = parseLexicon(toDocument(LEXICON, text));
  expect(problems).toEqual([]);
  expect(value).toMatchObject([
    {
      name: "Messaggio",
      fields: [
        { name: "nome", code: "name" },
        { name: "email", code: "email" },
      ],
    },
  ]);
});

test("the hash of a requirement ignores spacing and line endings, not words", () => {
  const text = "## REQ-CONT-01 Title\n\nStory\n\nAcceptance criteria:\n\n1. One";
  const hash = (content: string) =>
    parseRequirements(toDocument(REQUIREMENTS, content)).value[0]?.hash;
  expect(hash(text.replaceAll("\n", "\r\n").replace("Story", "  Story  "))).toBe(hash(text));
  expect(hash(text.replace("One", "Two"))).not.toBe(hash(text));
});
