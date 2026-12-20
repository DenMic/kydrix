import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { stateSchema } from "@kydrix/core";
import { expect, test } from "@playwright/test";

const BIN = fileURLToPath(new URL("../packages/kydrix/dist/bin.js", import.meta.url));
const KYDRIX = fileURLToPath(new URL("../packages/kydrix", import.meta.url));

const kydrix = (cwd: string, ...args: string[]): string =>
  execFileSync(process.execPath, [BIN, ...args], { cwd, encoding: "utf8" });
const npm = (cwd: string, args: string): string =>
  execFileSync(`npm ${args}`, { cwd, encoding: "utf8", shell: true });

/** pnpm adds its own packages to NODE_PATH, and a project must not find React Router there. */
function runWithoutDependencies(cwd: string, command: string) {
  const env = { ...process.env, NODE_PATH: "" };
  return spawnSync(process.execPath, [BIN, command], { cwd, env, encoding: "utf8" });
}

test("a project created by init installs, type checks and builds", () => {
  test.setTimeout(180_000);
  // CI gives Windows a short temporary path (RUNNER~1), which React Router cannot build from.
  const folder = realpathSync.native(mkdtempSync(join(tmpdir(), "kydrix-e2e-")));
  try {
    kydrix(folder, "init", "contacts");
    const project = join(folder, "contacts");
    const status = JSON.parse(kydrix(project, "status", "--json")) as { state: unknown };
    expect(stateSchema.safeParse(status.state).success).toBe(true);

    for (const command of ["dev", "build"]) {
      expect(runWithoutDependencies(project, command).stderr).toContain("BUILD_TOOL_MISSING");
    }
    // This version of Kydrix may not be on npm yet, so it is linked from the repository.
    const version = kydrix(project, "--version").trim();
    const wanted = npm(project, "pkg get devDependencies.kydrix").trim();
    expect(wanted).toBe(JSON.stringify(`^${version}`));
    npm(project, "pkg delete devDependencies.kydrix");
    npm(project, "install --no-audit --no-fund");
    symlinkSync(KYDRIX, join(project, "node_modules", "kydrix"), "junction");
    npm(project, "run typecheck");
    kydrix(project, "build");
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10 });
  }
});
