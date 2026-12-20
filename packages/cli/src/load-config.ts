import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { configSchema, fail, ok, type KydrixSettings, type Result } from "@kydrix/core";

const CONFIG_FILE = "kydrix.config.ts";

function invalid(reason: string): Result<never> {
  return fail({
    code: "CONFIG_INVALID",
    file: CONFIG_FILE,
    message: `The configuration is not valid: ${reason}.`,
    hint: `Correct ${CONFIG_FILE} and run the command again.`,
  });
}

/** Loads and checks kydrix.config.ts. Node.js runs the TypeScript file directly. */
export async function loadConfig(projectDir: string): Promise<Result<KydrixSettings>> {
  const path = join(projectDir, CONFIG_FILE);
  if (!existsSync(path)) {
    return fail({
      code: "CONFIG_NOT_FOUND",
      file: CONFIG_FILE,
      message: "The configuration file is missing.",
      hint: "Run the command in the project folder, or create a project with `kydrix init`.",
    });
  }
  let module: { readonly default?: unknown };
  try {
    module = (await import(pathToFileURL(path).href)) as typeof module;
  } catch (error) {
    // Anything can fail here, because the file is code written by the user.
    return invalid(error instanceof Error ? error.message : String(error));
  }
  const parsed = configSchema.safeParse(module.default);
  if (parsed.success) return ok(parsed.data);
  const reasons = parsed.error.issues.map(({ path: keys, message }) =>
    keys.length === 0 ? message : `${keys.join(".")}: ${message}`,
  );
  return invalid(reasons.join("; "));
}
