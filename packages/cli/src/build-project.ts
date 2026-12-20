import type { Problem } from "@kydrix/core";
import { findReactRouter, startReactRouter, waitForExit } from "./react-router.js";
import type { Session } from "./record-command.js";

const SHOWN_LINES = 20;

async function checkSource(dir: string): Promise<readonly Problem[]> {
  // Loaded here, because only the commands that build need Vite.
  const { checkApp, writeRoutes } = await import("@kydrix/vite-plugin");
  const routes = await writeRoutes(dir);
  return routes.ok ? checkApp(dir) : [routes.problem];
}

async function runBuild(dir: string): Promise<readonly Problem[]> {
  const found = findReactRouter(dir);
  if (!found.ok) return [found.problem];
  const child = startReactRouter({ bin: found.value, command: "build", cwd: dir, output: "read" });
  let output = "";
  const read = (chunk: Buffer): void => {
    output += chunk.toString();
  };
  child.stdout?.on("data", read);
  child.stderr?.on("data", read);
  if ((await waitForExit(child)) === 0) return [];
  const lines = output.trim().split(/\r?\n/).slice(-SHOWN_LINES);
  return [
    {
      code: "BUILD_FAILED",
      file: "app",
      message: ["Vite could not build the app:", ...lines].join("\n  "),
      hint: "Correct the error above, then run `kydrix build` again.",
    },
  ];
}

/** Checks the source and builds the app. An empty list means that build/ is ready. */
export async function buildProject(
  dir: string,
  { writeEvent }: Pick<Session, "writeEvent">,
): Promise<readonly Problem[]> {
  await writeEvent({ type: "build.start", data: {} });
  const errors = await checkSource(dir);
  const problems = errors.length > 0 ? errors : await runBuild(dir);
  const result = problems.length === 0 ? "green" : "red";
  await writeEvent({ type: "build.end", data: { result, errors: problems.length } });
  return problems;
}
