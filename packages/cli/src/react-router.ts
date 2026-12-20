import { spawn, type ChildProcess } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fail, ok, type Result } from "@kydrix/core";
import { z } from "zod";

const manifestSchema = z.object({ bin: z.object({ "react-router": z.string() }) });

/** Finds the React Router command installed in the project. */
export function findReactRouter(projectDir: string): Result<string> {
  const require = createRequire(join(projectDir, "package.json"));
  try {
    const manifest = require.resolve("@react-router/dev/package.json");
    const { bin } = manifestSchema.parse(require(manifest));
    return ok(join(dirname(manifest), bin["react-router"]));
  } catch {
    // Every reason has the same remedy: the dependencies must be installed.
    return fail({
      code: "BUILD_TOOL_MISSING",
      file: "package.json",
      message: "React Router is not installed in this project.",
      hint: "Run `npm install`, then run the command again.",
    });
  }
}

type Start = {
  readonly bin: string;
  readonly command: "dev" | "build";
  readonly args?: readonly string[];
  readonly cwd: string;
  /** The terminal shows the output of a server; the output of a build is read by the CLI. */
  readonly output: "terminal" | "read";
};

/** Starts React Router in a process of its own, which can send messages to this one. */
export function startReactRouter({ bin, command, args = [], cwd, output }: Start): ChildProcess {
  // SQLite is part of Node.js but still experimental: the warning would only worry people.
  const options = [process.env["NODE_OPTIONS"], "--disable-warning=ExperimentalWarning"];
  const env = { ...process.env, NODE_OPTIONS: options.filter(Boolean).join(" ") };
  const stream = output === "terminal" ? "inherit" : "pipe";
  // Without this option React Router starts itself again, and its messages would not arrive here.
  const conditions = command === "dev" ? ["--conditions=development"] : [];
  return spawn(process.execPath, [...conditions, bin, command, ...args], {
    cwd,
    env: output === "read" ? { ...env, NO_COLOR: "1" } : env,
    stdio: [output === "terminal" ? "inherit" : "ignore", stream, stream, "ipc"],
  });
}

/** Waits for the end of a process. A process stopped by a signal has no exit code. */
export function waitForExit(child: ChildProcess): Promise<number | undefined> {
  return new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code) => {
      resolve(code ?? undefined);
    });
  });
}
