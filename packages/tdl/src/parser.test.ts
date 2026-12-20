import { fileURLToPath } from "node:url";
import { readDocs } from "@kydrix/core";
import { describe, expect, test } from "vitest";
import { checkTests } from "./check-tests.js";
import type { Language } from "./keywords.js";
import { parseTests } from "./parser.js";
import { readTests } from "./read-tests.js";

const CONTACTS = fileURLToPath(new URL("../../../examples/contacts", import.meta.url));

const VALID = `AREA CONT

# A comment
TEST T-CONT-01 "Sending"
  COVERS REQ-CONT-01 criterion 1
  AS Visitor
  GIVEN I open the page "Contacts"
  WHEN I press the button "Send"
  THEN I see the text "Enter a valid email"
  AND there are 0 "Message"
`;

const ITALIAN = `AREA CONT
TEST T-CONT-01 "Invio"
  COPRE REQ-CONT-01 criterio 1
  COME Visitatore
  DATO apro la pagina "Contatti"
  QUANDO premo il pulsante "Invia"
  ALLORA vedo il testo "Grazie"
  E ci sono 0 "Messaggio"
`;

const parse = (text: string, language: Language = "en") =>
  parseTests(text, { file: "contacts.tdl", language });

const places = (text: string, language?: Language): string[] =>
  parse(text, language).problems.map(
    ({ code, line, column }) => `${code} ${String(line)}:${String(column)}`,
  );

describe("parser", () => {
  test("reads a test", () => {
    const { tests, problems } = parse(VALID);
    expect(problems).toEqual([]);
    expect(tests).toMatchObject([
      {
        id: "T-CONT-01",
        title: "Sending",
        line: 4,
        covers: [{ requirement: "REQ-CONT-01", criterion: 1, line: 5 }],
        role: { text: "Visitor", line: 6, column: 6 },
        steps: [
          { verb: "open-page", section: "given", line: 7 },
          { verb: "press-button", section: "when", args: { element: { text: "Send" } } },
          { verb: "see-text", section: "then" },
          { verb: "count-entities", section: "then", text: 'there are 0 "Message"' },
        ],
      },
    ]);
  });

  test("the Italian keywords give the same steps", () => {
    const { tests, problems } = parse(ITALIAN, "it");
    expect(problems).toEqual([]);
    const shape = (steps: (typeof tests)[number]["steps"] | undefined) =>
      steps?.map(({ verb, section }) => `${section} ${verb}`);
    expect(shape(tests[0]?.steps)).toEqual(shape(parse(VALID).tests[0]?.steps));
  });

  test("English is accepted also when Italian is enabled", () => {
    expect(places(VALID, "it")).toEqual([]);
  });

  test("the hash ignores comments, spacing and line endings, not words", () => {
    const hash = (text: string) => parse(text).tests[0]?.hash;
    const spaced = VALID.replace("# A comment", "")
      .replaceAll("  ", "\t ")
      .replaceAll("\n", "\r\n");
    expect(hash(spaced)).toBe(hash(VALID));
    expect(hash(VALID.replace("there are 0", "there are 1"))).not.toBe(hash(VALID));
  });

  test.each([
    ["Italian keywords that are not enabled", "  AS Visitor", "  COME Visitor", "TDL_SYNTAX 6:3"],
    ["a missing area", "AREA CONT", "", "TDL_SYNTAX 4:1"],
    ["an ID of another area", "T-CONT-01", "T-AUTH-01", "TDL_INVALID_ID 4:6"],
    ["an ID with one digit", "T-CONT-01", "T-CONT-1", "TDL_INVALID_ID 4:6"],
    ["a title without quotes", '"Sending"', "Sending", "TDL_SYNTAX 4:1"],
    ["quotes that are not closed", '"Send"', '"Send', "TDL_SYNTAX 8:27"],
    ["a line without a keyword", "  WHEN I press", "  I press", "TDL_SYNTAX 8:3"],
    ["an unknown verb", "I press the button", "I squeeze the button", "TDL_UNKNOWN_VERB 8:3"],
    ["a check in WHEN", 'I press the button "Send"', 'I see the page "Contacts"', "TDL_SYNTAX 8:3"],
    ["sections out of order", "  THEN", "  GIVEN", "TDL_SYNTAX 9:3"],
    ["AND without a step", "  GIVEN", "  AND", "TDL_SYNTAX 7:3"],
    ["an incomplete COVERS", " criterion 1", "", "TDL_SYNTAX 5:3"],
    ["a test without COVERS", "  COVERS REQ-CONT-01 criterion 1\n", "", "TDL_SYNTAX 4:1"],
  ])("finds %s", (_, from, to, expected) => {
    expect(VALID).toContain(from);
    expect(places(VALID.replace(from, to))).toContain(expected);
  });

  test("finds a file that mixes two languages", () => {
    expect(places(ITALIAN.replace("ALLORA", "THEN"), "it")).toContain("TDL_SYNTAX 7:3");
  });

  test("finds a test without checks, and goes on after an error", () => {
    const text = VALID.slice(0, VALID.indexOf("  THEN"));
    expect(places(text)).toEqual(["TDL_SYNTAX 4:1"]);
    expect(places(VALID.replace("COVERS", "COVER").replace("there are", "they are"))).toEqual([
      "TDL_SYNTAX 5:3",
      "TDL_UNKNOWN_VERB 10:3",
    ]);
  });
});

describe("checks against the documentation", () => {
  const toCover = ["REQ-CONT-01"];
  const example = async () => {
    const [docs, { tests, problems }] = await Promise.all([
      readDocs(CONTACTS),
      readTests(CONTACTS, "en"),
    ]);
    return { docs, tests, problems };
  };

  test("the Contacts tests are valid and cover every criterion", async () => {
    const { docs, tests, problems } = await example();
    expect(problems).toEqual([]);
    expect(tests.map(({ id }) => id)).toEqual(["T-CONT-01", "T-CONT-02", "T-CONT-03"]);
    expect(checkTests(tests, docs, { toCover })).toEqual([]);
  });

  test("a criterion without a test is reported where it is written", async () => {
    const { docs, tests } = await example();
    expect(checkTests(tests.slice(0, 2), docs, { toCover })).toMatchObject([
      { code: "TDL_UNCOVERED_CRITERION", file: "docs/requirements/REQ-CONT.md", line: 13 },
    ]);
    expect(checkTests(tests.slice(0, 2), docs, { toCover: [] })).toEqual([]);
  });

  test.each([
    ["an unknown requirement", "REQ-CONT-01", "REQ-CONT-07", "TDL_UNKNOWN_REQUIREMENT 5:3"],
    ["an unknown criterion", "criterion 1", "criterion 4", "TDL_UNKNOWN_CRITERION 5:3"],
    ["an unknown term", '"Send"', '"Sned"', "TDL_UNKNOWN_TERM 8:27"],
    ["a term of another type", '"Contacts"', '"Send"', "TDL_UNKNOWN_TERM 7:25"],
    ["an unknown role", "AS Visitor", "AS Admin", "TDL_UNKNOWN_TERM 6:6"],
    ["an unknown field", '0 "Message"', '0 "Message" with age "3"', "TDL_UNKNOWN_TERM 10:34"],
  ])("finds %s", async (_, from, to, expected) => {
    expect(VALID).toContain(from);
    const { docs } = await example();
    const { tests } = parse(VALID.replace(from, to));
    const found = checkTests(tests, docs, { toCover: [] }).map(
      ({ code, line, column }) => `${code} ${String(line)}:${String(column)}`,
    );
    expect(found).toEqual([expected]);
  });

  test("finds a repeated ID", async () => {
    const { docs } = await example();
    const { tests } = parse(VALID + VALID.slice(VALID.indexOf("TEST")));
    expect(checkTests(tests, docs, { toCover: [] })).toMatchObject([
      { code: "TDL_DUPLICATE_ID", line: 11 },
    ]);
  });
});
