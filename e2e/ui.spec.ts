import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { card, drag, phase, startBoard, type StartedBoard } from "./board.js";
import { BIN, copyExample, removeCopy, replaceIn } from "./example.js";

const ID = "REQ-CONT-01";
let project: string;
let board: StartedBoard;
let url: string;

const kydrix = (...args: string[]): number | null =>
  spawnSync(process.execPath, [BIN, ...args], { cwd: project }).status;

test.beforeEach(async () => {
  project = copyExample();
  board = await startBoard(project);
  ({ url } = board);
});
test.afterEach(async () => {
  await board.stop();
  removeCopy(project);
});

test("the board follows the project and writes nothing by itself", async ({ page }) => {
  await page.goto(url);
  const title = /Sending a message/;
  await expect(card(phase(page, "Verification"), title)).toContainText("3 of 3 tests green");
  await expect(page.getByText("Everything is verified.")).toBeVisible();
  expect(existsSync(join(project, ".kydrix/events.log"))).toBe(false);

  expect(kydrix("reopen", ID)).toBe(0);
  await expect(card(phase(page, "Documentation"), title)).toBeVisible();
  await expect(card(phase(page, "Verification"), title)).toHaveCount(0);
  await expect(page.getByRole("contentinfo")).toContainText(`${ID} moved to Documentation`);

  replaceIn(join(project, "docs/requirements/REQ-CONT.md"), "Sending a message", "Writing to us");
  const changed = card(phase(page, "Documentation"), /Writing to us/);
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

test("a card goes back only after a confirmation, and never forward", async ({ page }) => {
  // At the end it runs all the browsers of `kydrix verify`.
  test.setTimeout(120_000);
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

test("every requirement of a phase can be reached, and its gate stays in view", async ({
  page,
}) => {
  const file = join(project, "docs/requirements/REQ-CONT.md");
  const [before = "", requirement = ""] = readFileSync(file, "utf8").split(/(?=^## REQ-CONT-01)/m);
  const others = Array.from({ length: 12 }, (_, index) =>
    requirement.replace(ID, `REQ-CONT-${String(index + 2).padStart(2, "0")}`),
  );
  writeFileSync(file, [before, requirement, ...others].join("\n"));
  await page.goto(url);
  const documentation = phase(page, "Documentation");
  const cards = documentation.locator("[data-card]");
  await expect(cards).toHaveCount(12);
  await expect(documentation.getByRole("button", { name: /Run/ })).toBeInViewport();
  await expect(cards.last()).not.toBeInViewport();
  await cards.last().click();
  await expect(cards.last()).toBeInViewport();
  await expect(page.getByRole("complementary", { name: "Sending a message" })).toContainText(
    "REQ-CONT-13",
  );
});
