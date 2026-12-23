import { readFile } from "node:fs/promises";
import {
  ifExists,
  projectFiles,
  readConfirmations,
  readDocs,
  readRecentEvents,
  readState,
  reportSchema,
  retryTransient,
  type KydrixSettings,
  type Report,
} from "@kydrix/core";
import { readTests } from "@kydrix/tdl";
import { toBoard, type BoardMessage } from "@kydrix/ui";
import { currentRequirement } from "./project-summary.js";

/** Undefined when the tests have never run, or when the report is of another version. */
async function readReport(dir: string): Promise<Report | undefined> {
  const { reportData } = projectFiles(dir);
  const text = await ifExists(retryTransient(() => readFile(reportData, "utf8")));
  return text === undefined ? undefined : reportSchema.safeParse(JSON.parse(text)).data;
}

/** Reads everything the visual suite shows. */
export async function readBoard(
  dir: string,
  { name, test }: KydrixSettings,
  now: Date,
): Promise<BoardMessage> {
  const state = await readState(dir);
  if (!state.ok) return { kind: "problem", problem: state.problem };
  const confirmations = await readConfirmations(dir);
  if (!confirmations.ok) return { kind: "problem", problem: confirmations.problem };
  const [docs, { tests }, report, recent] = await Promise.all([
    readDocs(dir),
    readTests(dir, test.language),
    readReport(dir),
    readRecentEvents(dir),
  ]);
  const board = toBoard({
    ...recent,
    project: name,
    state: state.value,
    docs,
    confirmations: confirmations.value,
    tests,
    report,
    current: currentRequirement(state.value, docs),
    now,
  });
  return { kind: "board", board };
}
