import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { BIN, copyExample, removeCopy, replaceIn } from "./example.js";

const ID = "REQ-CONT-01";
let project: string;
let server: ChildProcess;
let url: string;

/** Starts the board and waits for the address it prints. */
async function startBoard(): Promise<void> {
  const child = spawn(process.execPath, [BIN, "ui", "--port", "0", "--no-open"], {
    cwd: project,
    stdio: ["ignore", "pipe", "inherit"],
  });
  server = child;
  const [output] = (await once(child.stdout, "data")) as [Buffer];
  url = /http:\S+/.exec(output.toString())?.[0] ?? "";
}

const kydrix = (...args: string[]): number | null =>
  spawnSync(process.execPath, [BIN, ...args], { cwd: project }).status;

test.beforeEach(async () => {
  project = copyExample();
  await startBoard();
});
test.afterEach(async () => {
  if (server.exitCode === null && server.signalCode === null) {
    server.kill();
    await once(server, "exit");
  }
  removeCopy(project);
});

test("the board follows the project and never writes in it", async ({ page }) => {
  await page.goto(url);
  const phase = (name: string) => page.getByRole("region", { name });
  const card = { name: /Sending a message/ };
  await expect(phase("Verification").getByRole("button", card)).toContainText("3 of 3 tests green");
  await expect(page.getByText("Everything is verified.")).toBeVisible();
  expect(existsSync(join(project, ".kydrix/events.log"))).toBe(false);

  expect(kydrix("reopen", ID)).toBe(0);
  await expect(phase("Documentation").getByRole("button", card)).toBeVisible();
  await expect(phase("Verification").getByRole("button", card)).toHaveCount(0);
  await expect(page.getByRole("contentinfo")).toContainText(`${ID} moved to Documentation`);

  replaceIn(join(project, "docs/requirements/REQ-CONT.md"), "Sending a message", "Writing to us");
  const changed = phase("Documentation").getByRole("button", { name: /Writing to us/ });
  await expect(changed).toContainText("Changed, to confirm again");
  await changed.click();
  const details = page.getByRole("complementary", { name: "Writing to us" });
  await expect(details.getByText(`npx kydrix confirm ${ID}`)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(details).toHaveCount(0);
});

test("the tests of a requirement can be read, and the view and the theme change", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto(url);
  await page.getByRole("button", { name: "Requirements" }).click();
  await page
    .getByRole("rowheader", { name: /Sending a message/ })
    .getByRole("button")
    .click();
  const details = page.getByRole("complementary", { name: "Sending a message" });
  await details.getByText("T-CONT-02").click();
  await expect(details.getByText('I see the text "Enter a valid email"')).toBeVisible();

  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Light theme" }).click();
  await page.reload();
  await expect(root).toHaveAttribute("data-theme", "light");
});

test("without the token the page shows nothing of the project", async ({ page }) => {
  await page.goto(url.replace(/#.*/, ""));
  await expect(page.getByRole("alert")).toContainText("The board is not connected.");
  await expect(page.getByText("Sending a message")).toHaveCount(0);
});
