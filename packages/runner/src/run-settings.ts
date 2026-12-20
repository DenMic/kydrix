import { readFileSync } from "node:fs";
import { runSettingsSchema, type RunSettings } from "./plan.js";

/** Read by the Playwright process and by its workers, which share only the environment. */
export function readRunSettings(): RunSettings {
  const path = process.env["KYDRIX_RUN"];
  if (path === undefined) throw new Error("KYDRIX_RUN is missing: use `kydrix verify`.");
  return runSettingsSchema.parse(JSON.parse(readFileSync(path, "utf8")));
}
