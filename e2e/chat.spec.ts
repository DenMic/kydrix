import { delimiter, join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { installFakeClaude } from "../packages/ui/src/agent/fake-claude.js";
import { card, drag, phase, startBoard, type StartedBoard } from "./board.js";
import { copyExample, removeCopy, replaceIn } from "./example.js";

const TITLE = /Sending a message/;
let project: string;
let board: StartedBoard;

const withClaude = (): Promise<StartedBoard> => {
  const { PATH = "", Path = "", ...env } = process.env;
  const path = [join(project, "bin"), PATH, Path].join(delimiter);
  return startBoard(project, { ...env, PATH: path });
};

test.beforeEach(async () => {
  project = copyExample();
  await installFakeClaude(join(project, "bin"));
  board = await withClaude();
});
test.afterEach(async () => {
  await board.stop();
  removeCopy(project);
});

const chat = (page: Page) => page.getByRole("complementary", { name: "Agent", exact: true });
const message = (page: Page) => page.getByRole("textbox", { name: "Message to the agent" });
const activity = (page: Page) => page.getByRole("region", { name: "What the agent is doing" });
const conversation = (page: Page) => page.getByRole("log", { name: "Conversation" });

test("a person talks to the agent about a card, and finds the chat again", async ({ page }) => {
  await page.goto(board.url);
  await drag(page, card(phase(page, "Verification"), TITLE), conversation(page));
  const topics = page.getByRole("list", { name: "The message is about" });
  await expect(topics).toContainText("REQ-CONT-01");
  await message(page).fill("Hello");
  await message(page).press("Enter");
  await expect(conversation(page)).toContainText("is in Verification.");
  await expect(conversation(page).locator("strong")).toHaveText("default");
  await expect(message(page)).toHaveValue("");
  await expect(topics).toHaveCount(0);

  await page.reload();
  await expect(conversation(page)).toContainText("The mode is default.");
  await board.stop();
  board = await withClaude();
  await page.goto(board.url);
  await expect(conversation(page)).toContainText("The mode is default.");
  await chat(page).getByRole("button", { name: "New chat" }).click();
  await expect(conversation(page)).not.toContainText("Hello");
  await chat(page).getByRole("combobox", { name: "Older chats" }).selectOption("Hello");
  await expect(conversation(page)).toContainText("The mode is default.");
});

test("only the person confirms, after they have read, and can stop the agent", async ({ page }) => {
  replaceIn(join(project, "docs/requirements/REQ-CONT.md"), "Sending a message", "Writing to us");
  await page.goto(board.url);
  await message(page).fill("confirm");
  await chat(page).getByRole("button", { name: "Send" }).click();
  const question = page.getByRole("region", { name: "The agent asks for a permission" });
  await expect(question).toContainText("npx kydrix confirm REQ-CONT-01");
  await expect(activity(page)).toContainText("The agent is waiting for you");
  await expect(page).toHaveTitle("(!) Agent waiting for you | contacts");
  await question.getByRole("button", { name: "Read “Writing to us”" }).click();
  await expect(page.getByRole("complementary", { name: "Writing to us" })).toBeVisible();
  await page.keyboard.press("Escape");
  await question.getByRole("button", { name: "Deny" }).click();
  await expect(conversation(page)).toContainText("The answer is deny.");
  await expect(question).toHaveCount(0);

  await message(page).fill("wait");
  await message(page).press("Enter");
  await expect(conversation(page)).toContainText("I wait.");
  await expect(activity(page)).toContainText("The agent is working");
  // The clock goes on, so a long step does not look stuck.
  await expect(activity(page)).toContainText("0:01");
  await chat(page).getByRole("button", { name: "Stop" }).click();
  await expect(conversation(page)).toContainText("Stopped.");
  await expect(activity(page)).toHaveCount(0);
  await expect(page).toHaveTitle("contacts");
});

test("the chat can be hidden, and still says when it needs the person", async ({ page }) => {
  await page.goto(board.url);
  await message(page).fill("confirm");
  await message(page).press("Enter");
  await expect(activity(page)).toContainText("The agent is waiting for you");
  await page.getByRole("button", { name: "Hide chat" }).click();
  await expect(conversation(page)).toHaveCount(0);
  const show = page.getByRole("button", { name: "Show chat" });
  await expect(show).toContainText("waiting for you");
  await expect(page).toHaveTitle("(!) Agent waiting for you | contacts");

  await page.reload();
  await expect(conversation(page)).toHaveCount(0);
  await show.click();
  await expect(activity(page)).toContainText("The agent is waiting for you");
  await message(page).fill("my draft");
  await page.getByRole("button", { name: "Hide chat" }).click();
  await drag(page, card(phase(page, "Verification"), TITLE), show);
  await expect(page.getByRole("list", { name: "The message is about" })).toContainText(
    "REQ-CONT-01",
  );
  await expect(message(page)).toHaveValue("my draft");
  await message(page).fill("");
  await page.getByRole("button", { name: "Hide chat" }).click();
  // What a person sends to the chat opens it.
  await page.getByRole("button", { name: "New requirement" }).click();
  await expect(message(page)).toBeFocused();
  await expect(message(page)).toHaveValue("/kydrix-new-requirement ");
});

test("the left edge of the chat changes its width", async ({ page }) => {
  await page.goto(board.url);
  const edge = page.getByRole("separator", { name: "Width of the chat" });
  const width = async (): Promise<number> => (await chat(page).boundingBox())?.width ?? 0;
  const dragBy = async (dx: number): Promise<void> => {
    const box = await edge.boundingBox();
    if (box === null) throw new Error("The chat has no edge.");
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y, { steps: 5 });
  };
  const before = await width();
  await dragBy(-150);
  await page.mouse.up();
  expect(await width()).toBeCloseTo(before + 150, 0);
  await page.reload();
  await expect(edge).toBeVisible();
  expect(await width()).toBeCloseTo(before + 150, 0);

  await dragBy(100);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  expect(await width()).toBeCloseTo(before + 150, 0);
  await dragBy(100);
  await page.mouse.up();
  expect(await width()).toBeCloseTo(before + 50, 0);
  await edge.press("ArrowLeft");
  expect(await width()).toBeGreaterThan(before + 50);

  // The details stay beside the chat, also when it is wider.
  await card(phase(page, "Verification"), TITLE).click();
  const details = await page
    .getByRole("complementary", { name: "Sending a message" })
    .boundingBox();
  const panel = await chat(page).boundingBox();
  expect((details?.x ?? 0) + (details?.width ?? 0)).toBeCloseTo(panel?.x ?? 0, 0);
});

test("the board prepares the message for the agent", async ({ page }) => {
  await page.goto(board.url);
  await page.getByRole("button", { name: "New requirement" }).click();
  await expect(message(page)).toBeFocused();
  await message(page).pressSequentially("a page with the prices");
  await expect(message(page)).toHaveValue("/kydrix-new-requirement a page with the prices");
  await chat(page).getByRole("button", { name: "/kydrix-status" }).click();
  await expect(message(page)).toHaveValue("/kydrix-status ");

  await card(phase(page, "Verification"), TITLE).click();
  const details = page.getByRole("complementary", { name: "Sending a message" });
  await details.getByRole("button", { name: "Ask the agent" }).click();
  const topics = page.getByRole("list", { name: "The message is about" });
  await expect(topics).toContainText("REQ-CONT-01");
  await details.getByText("T-CONT-02").dragTo(message(page));
  await expect(topics).toContainText("T-CONT-02");
  await topics.getByRole("button", { name: "Remove REQ-CONT-01" }).click();
  await expect(topics).not.toContainText("REQ-CONT-01");
});
