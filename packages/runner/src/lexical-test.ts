import { test as base, type Page, type TestInfo } from "@playwright/test";
import { startApp, type AppServer } from "./app-server.js";
import { FAILURE_ATTACHMENT, SCREENSHOT_ATTACHMENT, type FailureDetails } from "./messages.js";
import type { TestPlan } from "./plan.js";
import { runOperation } from "./run-operation.js";
import { readRunSettings } from "./run-settings.js";

const MAX_FOUND_LENGTH = 300;

const test = base.extend<object, { readonly app: AppServer }>({
  app: [
    async ({ browserName }, use, { parallelIndex }) => {
      const app = await startApp(readRunSettings(), `${browserName}-${String(parallelIndex)}`);
      await use(app);
      await app.stop();
    },
    { scope: "worker", timeout: 30_000 },
  ],
});

/** Says what the page shows, so an AI can correct the app without opening a browser. */
async function describePage(page: Page): Promise<string> {
  if (!page.url().startsWith("http")) return "no page is open";
  const { pathname } = new URL(page.url());
  const text = (await page.locator("body").innerText()).replace(/\s+/g, " ").trim();
  const shown = text.length > MAX_FOUND_LENGTH ? `${text.slice(0, MAX_FOUND_LENGTH)}…` : text;
  return `the page is ${pathname} and shows: ${shown === "" ? "nothing" : shown}`;
}

/** Playwright explains a failure in several colored lines: the useful ones are kept as text. */
function failureMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  // eslint-disable-next-line no-control-regex
  const lines = message.replace(/\u001b\[\d+m/g, "").split("\n");
  const details = lines.filter((line) => /^(Expected|Received)\b/.test(line));
  return [lines[0], ...details].join(" ").replace(/\s+/g, " ").trim();
}

async function attachFailure(info: TestInfo, page: Page, details: FailureDetails): Promise<void> {
  const body = JSON.stringify(details);
  await info.attach(FAILURE_ATTACHMENT, { body, contentType: "application/json" });
  const path = info.outputPath("failure.png");
  await page.screenshot({ path });
  await info.attach(SCREENSHOT_ATTACHMENT, { path, contentType: "image/png" });
}

/** Declares a Playwright test for a lexical test. The generated specs contain only these calls. */
export function defineTest(plan: TestPlan): void {
  const annotation = { type: "kydrix", description: plan.id };
  test(`${plan.id} ${plan.title}`, { annotation }, async ({ page, app }, info) => {
    const { timeoutMs } = readRunSettings();
    await app.database.reset();
    for (const [index, { text, operation }] of plan.steps.entries()) {
      try {
        await test.step(text, () => runOperation(operation, { page, ...app, timeoutMs }));
      } catch (error) {
        const found = await describePage(page);
        const message = failureMessage(error);
        await attachFailure(info, page, { step: index + 1, message, found });
        throw error;
      }
    }
  });
}
