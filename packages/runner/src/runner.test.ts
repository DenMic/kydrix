import type { Report, Term } from "@kydrix/core";
import { parseTests } from "@kydrix/tdl";
import { expect, test } from "vitest";
import { classifyAttempts, collectRuns, resultOfRuns } from "./collect-runs.js";
import { compileTest, type CompileOptions } from "./compile.js";
import type { RunMessage } from "./messages.js";
import { renderReport } from "./render-report.js";
import { matchesPath } from "./run-operation.js";
import { explainRunError, renderSpec } from "./run-tests.js";

const common = { synonyms: [], line: 1 };
const TERMS: Term[] = [
  { ...common, type: "page", name: "Contatti", code: "Contacts", path: "/contatti" },
  { ...common, type: "page", name: "Articolo", code: "Post", path: "/blog/:slug" },
  { ...common, type: "element", name: "Invia", page: ["Contatti"], synonyms: ["Manda"] },
  { ...common, type: "text", name: "Grazie" },
  {
    ...common,
    type: "entity",
    name: "Messaggio",
    code: "Message",
    fields: [{ name: "nome", code: "name" }],
  },
  { ...common, type: "role", name: "Admin", code: "admin" },
];

function compile(steps: string, createSample: CompileOptions["createSample"] = () => undefined) {
  const source = `AREA CONT\nTEST T-CONT-01 "A"\n  COVERS REQ-CONT-01 criterion 1\n${steps}\n`;
  const { tests, problems } = parseTests(source, { file: "a.tdl", language: "en" });
  expect(problems).toEqual([]);
  const [first] = tests;
  if (first === undefined) throw new Error("No test.");
  return compileTest(first, { terms: TERMS, createSample });
}

test("the plan contains the names the browser needs", () => {
  const compiled = compile(
    `  GIVEN there is a "Messaggio" with nome "Anna"
  WHEN I open the page "Contatti"
  AND I press the button "Manda"
  THEN I see the text "Grazie"
  AND there are 2 "Messaggio" with nome "Anna"`,
    ({ field, value }) => ({ [field]: value }),
  );
  expect(compiled.ok && compiled.plan.steps.map(({ operation }) => operation)).toEqual([
    { verb: "create-entity", entity: "Messaggio", data: { name: "Anna" } },
    { verb: "open-page", path: "/contatti" },
    { verb: "press-button", name: "Invia" },
    { verb: "see-text", text: "Grazie" },
    { verb: "count-entities-with", entity: "Messaggio", field: "name", value: "Anna", count: 2 },
  ]);
  expect(compiled.ok && compiled.plan.steps[0]?.line).toBe(4);
});

test("steps that cannot run are reported before the browser starts", () => {
  const compiled = compile(`  GIVEN I am signed in as "Admin"
  AND there is a "Messaggio" with nome "Anna"
  WHEN I open the page "Articolo"
  THEN I see the page "Articolo"`);
  expect(!compiled.ok && compiled.problems.map(({ code, line }) => [code, line])).toEqual([
    ["RUN_STEP_NOT_SUPPORTED", 4],
    ["RUN_STEP_NOT_SUPPORTED", 5],
    ["RUN_STEP_NOT_SUPPORTED", 6],
  ]);
});

test("a path with a variable part matches any value", () => {
  expect(matchesPath("/blog/:slug", { pathname: "/blog/hello/" })).toBe(true);
  expect(matchesPath("/blog/:slug", { pathname: "/blog" })).toBe(false);
  expect(matchesPath("/", { pathname: "/" })).toBe(true);
});

test("repeating a test only classifies it", () => {
  expect(classifyAttempts(["green"])).toBe("green");
  expect(classifyAttempts(["red", "missing-element", "green"])).toBe("flaky");
  expect(classifyAttempts(["missing-element", "red"])).toBe("red");
});

const PLAN = {
  id: "T-CONT-01",
  title: "<b>A</b>",
  file: "a.tdl",
  steps: [{ text: "I press <Invia>", line: 4, operation: { verb: "press-button", name: "Invia" } }],
} as const;
const attempt = { id: "T-CONT-01", browser: "chromium" };
const step = { index: 1, text: "I press <Invia>", durationMs: 3 };
const MESSAGES: RunMessage[] = [
  { type: "step.end", ...attempt, attempt: 1, ...step, result: "red" },
  {
    type: "test.end",
    ...attempt,
    attempt: 1,
    result: "red",
    failure: { step: 1, message: "<no>", found: "nothing" },
  },
  { type: "step.end", ...attempt, attempt: 2, ...step, result: "green" },
  { type: "test.end", ...attempt, attempt: 2, result: "green" },
  { type: "test.end", ...attempt, browser: "firefox", attempt: 1, result: "green" },
];

test("a run keeps the steps of the last attempt and the first failure", () => {
  const runs = collectRuns(PLAN, MESSAGES, () => "shot.png");
  expect(runs).toMatchObject([
    {
      browser: "chromium",
      result: "flaky",
      attempts: 2,
      steps: [{ index: 1, line: 4, result: "green" }],
      failure: { step: 1, screenshot: "shot.png" },
    },
    { browser: "firefox", result: "green", attempts: 1 },
  ]);
  expect(resultOfRuns(runs)).toBe("flaky");
});

test("the page of the report shows every text as text", () => {
  const runs = collectRuns(PLAN, MESSAGES, () => ".kydrix/report/shot.png");
  const report: Report = {
    version: 1,
    at: "2026-12-20T10:00:00Z",
    durationMs: 10,
    tests: [
      { id: PLAN.id, title: PLAN.title, file: "a.tdl", line: 2, covers: [], result: "flaky", runs },
    ],
    requirements: [
      { id: "REQ-CONT-01", title: "R", criteria: [{ number: 1, text: "<i>", tests: [] }] },
    ],
  };
  const html = renderReport("site", report);
  for (const text of ["&lt;b&gt;A&lt;/b&gt;", "&lt;no&gt;", "&lt;i&gt;", "Flaky", "Not run"]) {
    expect(html).toContain(text);
  }
  expect(html).not.toMatch(/<(b|i|no)>/);
  expect(html).toContain('src="shot.png"');
});

test("the spec contains the plan as data", () => {
  expect(renderSpec([PLAN])).toContain('"id": "T-CONT-01"');
});

test("the problems of the computer are explained", () => {
  const missing = explainRunError("Error: Executable doesn't exist at C:\\x", ["firefox"]);
  expect(missing?.hint).toMatch(/npx playwright@\d+\.\d+\.\d+ install firefox/);
  expect(explainRunError("The app did not start:\nboom", [])?.code).toBe("RUN_APP_NOT_STARTED");
  expect(explainRunError('Fixture "app" timeout of 30000ms exceeded.', [])?.message).toContain(
    "in time",
  );
  const stuck = explainRunError("\u001b[31mTest timeout of 120000ms exceeded.\u001b[39m", []);
  expect(stuck?.code).toBe("RUN_INTERRUPTED");
  expect(explainRunError("something else", [])).toBeUndefined();
});
