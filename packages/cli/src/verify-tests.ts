import { readDocs, type Docs, type Problem, type TestReport, type TestRun } from "@kydrix/core";
import { collectRuns, compileTest, resultOfRuns, runTests, type TestPlan } from "@kydrix/runner";
import { readTests, type Test } from "@kydrix/tdl";
import { buildProject } from "./build-project.js";
import { findDocsProblems } from "./docs-problems.js";
import { failedTests } from "./failed-tests.js";
import type { Project } from "./record-command.js";
import { prepareReport, recordRun, screenshotPath } from "./record-run.js";
import { sampleCreator } from "./sample-data.js";
import { findTestsProblems } from "./tests-problems.js";

export type Verification = {
  readonly docs: Docs;
  /** The tests that have a result. Empty when something stopped them all. */
  readonly tests: readonly TestReport[];
  readonly problems: readonly Problem[];
  /** The command to run after correcting the problems. */
  readonly nextStep: string;
};

const VERIFY = "kydrix verify";

function toReport(test: Test, runs: TestRun[]): TestReport {
  const { id, title, file, line, covers } = test;
  const coverage = covers.map(({ requirement, criterion }) => ({ requirement, criterion }));
  return { id, title, file, line, covers: coverage, result: resultOfRuns(runs), runs };
}

/** A test is invalid when one of the problems is between its first line and the next test. */
function invalidTests(tests: readonly Test[], problems: readonly Problem[]): TestReport[] {
  const owners = problems.map(({ file, line = 0 }) =>
    tests.findLast((test) => test.file === file && test.line <= line),
  );
  return tests.filter((test) => owners.includes(test)).map((test) => toReport(test, []));
}

async function runPlans(
  project: Project,
  tests: readonly Test[],
  plans: readonly TestPlan[],
): Promise<Pick<Verification, "tests" | "problems">> {
  const { dir, settings } = project;
  const { browsers, timeoutMs, retries } = settings.test;
  await prepareReport(dir);
  const { messages, onMessage, written } = recordRun(project, plans);
  const options = { projectDir: dir, browsers, timeoutMs, retries, onMessage };
  const ran = await runTests(plans, options);
  await written();
  if (!ran.ok) return { tests: [], problems: [ran.problem] };
  const reports = tests.flatMap((test) => {
    const plan = plans.find(({ id }) => id === test.id);
    return plan === undefined ? [] : [toReport(test, collectRuns(plan, messages, screenshotPath))];
  });
  return { tests: reports, problems: await failedTests(dir, reports) };
}

/** Checks, builds and runs the tests of these requirements. It stops at the first obstacle. */
export async function verifyTests(
  project: Project,
  requirements: readonly string[],
): Promise<Verification> {
  const { dir, settings, confirmations } = project;
  const [docs, parsed] = await Promise.all([readDocs(dir), readTests(dir, settings.test.language)]);
  const docsProblems = findDocsProblems(docs, project, (id) => requirements.includes(id));
  if (docsProblems.length > 0) {
    return { docs, tests: [], problems: docsProblems, nextStep: "kydrix docs check" };
  }
  const invalid = findTestsProblems(parsed, docs, { confirmations, toCover: requirements });
  if (invalid.length > 0) {
    const reports = invalidTests(parsed.tests, invalid);
    return { docs, tests: reports, problems: invalid, nextStep: "kydrix tests check" };
  }
  const tests = parsed.tests.filter(({ covers }) =>
    covers.some(({ requirement }) => requirements.includes(requirement)),
  );
  const buildProblems = await buildProject(dir, project);
  if (buildProblems.length > 0) {
    return { docs, tests: [], problems: buildProblems, nextStep: "kydrix build" };
  }
  const createSample = await sampleCreator(dir, tests);
  const compiled = tests.map((test) => compileTest(test, { terms: docs.terms, createSample }));
  const unsupported = compiled.flatMap((result) => (result.ok ? [] : result.problems));
  if (unsupported.length > 0) {
    const reports = invalidTests(tests, unsupported);
    return { docs, tests: reports, problems: unsupported, nextStep: VERIFY };
  }
  const plans = compiled.flatMap((result) => (result.ok ? [result.plan] : []));
  return { docs, nextStep: VERIFY, ...(await runPlans(project, tests, plans)) };
}
