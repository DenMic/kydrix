import { fileURLToPath } from "node:url";
import { defineConfig } from "@playwright/test";
import { readRunSettings } from "./run-settings.js";

const { specDir, outputDir, browsers, retries } = readRunSettings();

// Playwright requires a default export.
// eslint-disable-next-line no-restricted-syntax
export default defineConfig({
  testDir: specDir,
  testMatch: "*.spec.mjs",
  outputDir,
  fullyParallel: true,
  retries,
  // Every step has its own limit; this one only stops a test that hangs.
  timeout: 120_000,
  reporter: [[fileURLToPath(new URL("./reporter.js", import.meta.url))]],
  projects: browsers.map((browserName) => ({ name: browserName, use: { browserName } })),
});
