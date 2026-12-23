import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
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

test("the board follows the project and writes nothing by itself", async ({ page }) => {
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

const phase = (page: Page, name: string): Locator => page.getByRole("region", { name });
const card = (place: Locator, name: RegExp): Locator => place.getByRole("button", { name });

/** With the mouse, to the top of the target: its bottom could be out of the window. */
async function drag(page: Page, from: Locator, to: Locator): Promise<void> {
  await from.hover();
  await page.mouse.down();
  const box = await to.boundingBox();
  if (box === null) throw new Error("There is nothing to drop on.");
  await page.mouse.move(box.x + box.width / 2, box.y + 4, { steps: 8 });
  await page.mouse.up();
}

test("a card goes back only after a confirmation, and never forward", async ({ page }) => {
  await page.goto(url);
  const title = /Sending a message/;
  const verified = card(phase(page, "Verification"), title);
  const dialog = page.getByRole("dialog", { name: /Reopen/ });

  await drag(page, verified, phase(page, "Development"));
  await dialog.getByRole("button", { name: "Leave it where it is" }).click();
  await expect(verified).toBeVisible();
  await drag(page, verified, phase(page, "Development"));
  await dialog.getByRole("button", { name: "Reopen" }).click();
  const reopened = card(phase(page, "Documentation"), title);
  await expect(reopened).toBeVisible();
  await expect(page.getByRole("status")).toContainText(`kydrix reopen ${ID} is done.`);

  await drag(page, reopened, phase(page, "Verification"));
  const refusal = page.getByRole("alert");
  await expect(refusal).toContainText("stays in Documentation");
  await expect(reopened).toBeVisible();
  // The gate is the only way forward.
  await refusal.getByRole("button", { name: "Run kydrix docs check" }).click();
  const inTests = card(phase(page, "Lexical tests"), title);
  await expect(inTests).toBeVisible();
  await expect(refusal).toHaveCount(0);

  await drag(page, inTests, phase(page, "Verification"));
  await refusal.getByRole("button", { name: "Run kydrix tests check" }).click();
  const inDevelopment = card(phase(page, "Development"), title);
  await expect(inDevelopment).toBeVisible();
  await drag(page, inDevelopment, phase(page, "Verification"));
  await refusal.getByRole("button", { name: "Run kydrix verify" }).click();
  await expect(verified).toBeVisible({ timeout: 60_000 });
});

test("a person reads and confirms from the board, and sees what a gate found", async ({ page }) => {
  await page.goto(url);
  const file = join(project, "docs/requirements/REQ-CONT.md");
  replaceIn(file, "Sending a message", "Writing to us");
  await card(phase(page, "Verification"), /Writing to us/).click();
  const details = page.getByRole("complementary", { name: "Writing to us" });
  await expect(details.getByRole("heading", { name: "Acceptance criteria" })).toBeVisible();
  await details.getByRole("button", { name: "I read it, confirm" }).click();
  await expect(card(phase(page, "Documentation"), /Writing to us/)).toContainText(
    "Ready for the gate",
  );

  replaceIn(file, "Writing to us", "Writing again");
  await phase(page, "Documentation").getByRole("button", { name: "Run kydrix docs check" }).click();
  const result = page.getByRole("status");
  await expect(result).toContainText("kydrix docs check found problems.");
  await expect(result).toContainText("docs/requirements/REQ-CONT.md");
});

test("the order of the cards and the notes stay in the browser", async ({ page }) => {
  expect(kydrix("reopen", ID)).toBe(0);
  expect(kydrix("reopen", "REQ-HOME-01", "--new")).toBe(0);
  await page.goto(url);
  const cards = phase(page, "Documentation").locator("[data-card]");
  await expect(cards).toContainText([ID, "REQ-HOME-01"]);
  await drag(page, cards.last(), cards.first());
  await expect(cards).toContainText(["REQ-HOME-01", ID]);

  await page.getByRole("button", { name: "Add note" }).click();
  const note = page.getByRole("textbox", { name: "Note" });
  await note.fill("Ask the client");
  const before = await note.boundingBox();
  await drag(page, page.getByRole("button", { name: "Move" }), phase(page, "Development"));
  const after = await note.boundingBox();
  expect(after?.x).toBeGreaterThan((before?.x ?? 0) + 100);

  await page.reload();
  await expect(cards).toContainText(["REQ-HOME-01", ID]);
  await expect(note).toHaveValue("Ask the client");
  expect(await note.boundingBox()).toEqual(after);
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(note).toHaveCount(0);
});
