import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { ifExists, projectFiles, readState, reportSchema } from "@kydrix/core";
import { EXIT, stopped, type Command, type CommandResult } from "../command.js";

/** Opens the page with the default browser. The path is printed too, if nothing happens. */
function openPage(path: string): void {
  const [program, args] =
    process.platform === "win32"
      ? ["explorer.exe", [path]]
      : [process.platform === "darwin" ? "open" : "xdg-open", [path]];
  const child = spawn(program, args, { detached: true, stdio: "ignore" });
  // A computer without a desktop has no such program, and the printed path is enough.
  child.once("error", () => undefined);
  child.unref();
}

async function showReport(dir: string, isForPrograms: boolean): Promise<CommandResult> {
  const state = await readState(dir);
  if (!state.ok) return stopped(EXIT.usage, state.problem);
  const { reportData, reportPage } = projectFiles(dir);
  const data = await ifExists(readFile(reportData, "utf8"));
  const page = await ifExists(readFile(reportPage, "utf8"));
  if (data === undefined || page === undefined) {
    return stopped(EXIT.usage, {
      code: "RUN_REPORT_MISSING",
      file: ".kydrix/report/index.html",
      message: "There is no report on this computer yet.",
      hint: "Run the tests first, with `kydrix verify`.",
    });
  }
  const { tests, at } = reportSchema.parse(JSON.parse(data));
  if (!isForPrograms) openPage(reportPage);
  const results = tests.map(({ id, title, result }) => `  ${id}  ${result.padEnd(15)}  ${title}`);
  const lines = [`Tests of ${at}`, "", ...results, "", `Report: ${reportPage}`];
  return { exitCode: EXIT.ok, lines, state: state.value };
}

/** Opens the report of the last run. With --json it opens nothing. */
export const reportCommand: Command = {
  name: "report",
  usage: "report",
  summary: "open the report of the last tests",
  maxArguments: 0,
  run: ({ cwd }, { options: { json } }) => showReport(cwd, json === true),
};
