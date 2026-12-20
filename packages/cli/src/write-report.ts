import { mkdir, writeFile } from "node:fs/promises";
import {
  blockText,
  projectFiles,
  worstResult,
  type Docs,
  type Report,
  type TestReport,
} from "@kydrix/core";
import { renderReport } from "@kydrix/runner";
import { readTests } from "@kydrix/tdl";
import type { Project } from "./record-command.js";

type Coverage = Report["requirements"][number];

type CoveringTest = Pick<TestReport, "id"> & {
  readonly covers: readonly { readonly requirement: string; readonly criterion: number }[];
};

/** Every criterion of every active requirement, with its tests and their last result. */
export function coverage(
  { requirements }: Docs,
  all: readonly CoveringTest[],
  reports: readonly TestReport[],
): Coverage[] {
  return requirements
    .filter(({ isRetired }) => !isRetired)
    .map(({ id, title, criteria }) => ({
      id,
      title,
      criteria: criteria.map((criterion, index) => {
        const number = index + 1;
        const tests = all
          .filter(({ covers }) =>
            covers.some((covered) => covered.requirement === id && covered.criterion === number),
          )
          .map((test) => test.id);
        const results = reports.filter((test) => tests.includes(test.id)).map((own) => own.result);
        return { number, text: blockText(criterion), tests, result: worstResult(results) };
      }),
    }));
}

/** Writes the report for programs and the page for people. */
export async function writeReport(
  { dir, settings }: Project,
  docs: Docs,
  run: Pick<Report, "at" | "durationMs" | "tests">,
): Promise<void> {
  const { tests } = await readTests(dir, settings.test.language);
  const report: Report = { version: 1, ...run, requirements: coverage(docs, tests, run.tests) };
  const files = projectFiles(dir);
  await mkdir(files.report, { recursive: true });
  await writeFile(files.reportData, `${JSON.stringify(report, null, 2)}\n`);
  await writeFile(files.reportPage, renderReport(settings.name, report));
}
