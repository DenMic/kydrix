import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import type { Locator, Page } from "@playwright/test";
import { BIN } from "./example.js";

export type StartedBoard = { readonly url: string; readonly stop: () => Promise<void> };

/** Starts the board of a project and waits for the address it prints. */
export async function startBoard(project: string, env = process.env): Promise<StartedBoard> {
  const child: ChildProcess = spawn(process.execPath, [BIN, "ui", "--port", "0", "--no-open"], {
    cwd: project,
    env,
    stdio: ["ignore", "pipe", "inherit"],
  });
  if (child.stdout === null) throw new Error("The board has no output.");
  const [output] = (await once(child.stdout, "data")) as [Buffer];
  return {
    url: /http:\S+/.exec(output.toString())?.[0] ?? "",
    stop: async () => {
      if (child.exitCode !== null || child.signalCode !== null) return;
      child.kill();
      await once(child, "exit");
    },
  };
}

export const phase = (page: Page, name: string): Locator => page.getByRole("region", { name });
export const card = (place: Locator, name: RegExp): Locator => place.getByRole("button", { name });

/** With the mouse, to the top of the target: its bottom could be out of the window. */
export async function drag(page: Page, from: Locator, to: Locator): Promise<void> {
  await from.hover();
  await page.mouse.down();
  const box = await to.boundingBox();
  if (box === null) throw new Error("There is nothing to drop on.");
  await page.mouse.move(box.x + box.width / 2, box.y + 4, { steps: 8 });
  await page.mouse.up();
}
