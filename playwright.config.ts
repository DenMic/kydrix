import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env["CI"]),
  // A flaky test is a bug to fix, so it is never retried away.
  retries: 0,
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
});
