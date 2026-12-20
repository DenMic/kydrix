import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { ifExists } from "@kydrix/core";
import { runnerImport } from "vite";

/** Everything the modules in app/data/ export. It runs them outside the app. */
export async function loadDataModules(projectDir: string): Promise<unknown[]> {
  const directory = join(projectDir, "app", "data");
  const names = (await ifExists(readdir(directory, { recursive: true }))) ?? [];
  const files = names.filter((name) => /(?<!\.(d|test|spec))\.ts$/.test(name));
  const options = { root: projectDir, configFile: false, logLevel: "silent" } as const;
  const modules = await Promise.all(
    files.map((name) =>
      runnerImport<Readonly<Record<string, unknown>>>(join(directory, name), options),
    ),
  );
  return modules.flatMap(({ module }) => Object.values(module));
}
