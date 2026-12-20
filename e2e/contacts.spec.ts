import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, test } from "@playwright/test";
import { BIN, copyExample, removeCopy, replaceIn } from "./example.js";

const PAGE = "app/pages/contacts.kydrix.tsx";

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, () => {
      const address = server.address();
      server.close(() => {
        if (typeof address === "object" && address !== null) resolve(address.port);
      });
    });
  });
}

test.describe("kydrix dev", () => {
  let server: ChildProcess | undefined;
  let project: string;
  let origin: string;

  test.beforeEach(async ({ request }) => {
    project = copyExample();
    const port = String(await freePort());
    origin = `http://localhost:${port}`;
    server = spawn(process.execPath, [BIN, "dev", "--port", port], { cwd: project, stdio: "pipe" });
    await expect(async () => {
      expect((await request.get(`${origin}/contacts`)).ok()).toBe(true);
    }).toPass({ timeout: 25_000 });
  });

  test.afterEach(async () => {
    server?.kill();
    // The server stops with its parent, also where signals do not reach it.
    await expect(async () => {
      await expect(fetch(origin)).rejects.toThrow();
    }).toPass({ timeout: 10_000 });
    removeCopy(project);
  });

  const savedMessages = (): unknown[] => {
    const path = join(project, ".kydrix", "db", "app.sqlite");
    if (!existsSync(path)) return [];
    const database = new DatabaseSync(path, { readOnly: true });
    const rows = database.prepare("SELECT data FROM records").all();
    database.close();
    return rows.map(({ data }) => JSON.parse(String(data)) as unknown);
  };

  test("the Contacts page follows its three criteria", async ({ page }) => {
    // A library that Vite finds late makes it answer 504 and reload, and the page can stay without
    // JavaScript. The cache of Vite is empty here, as after an installation.
    const failed: string[] = [];
    page.on("response", (response) => {
      if (response.status() >= 400) failed.push(response.url());
    });
    await page.goto(`${origin}/contacts`);
    const field = (name: string) => page.locator(`[data-kydrix="${name}"]`);
    await expect(field("Send")).toBeDisabled();
    expect(failed).toEqual([]);
    await field("Name").fill("Mario Rossi");
    await field("Email").fill("mario@");
    await expect(field("Send")).toBeDisabled();
    await field("Message").fill("I would like a quote");
    await field("Send").click();
    await expect(page.getByText("Enter a valid email")).toBeVisible();
    expect(savedMessages()).toEqual([]);

    await field("Email").fill("mario@example.com");
    await field("Send").click();
    await expect(page.getByText("Thanks, we will get back to you soon")).toBeVisible();
    expect(savedMessages()).toEqual([
      { name: "Mario Rossi", email: "mario@example.com", body: "I would like a quote" },
    ]);
    const log = readFileSync(join(project, ".kydrix", "events.log"), "utf8");
    expect(log).toContain('"type":"server.started"');
  });

  test("an error in a page is shown until it is corrected", async ({ page, request }) => {
    const path = join(project, PAGE);
    const load = async () => (await request.get(`${origin}/contacts`)).text();
    replaceIn(path, 'data-kydrix="Send"', 'data-kydrix="Submit"');
    await expect.poll(load).toContain("BUILD_UNKNOWN_TERM");
    await page.goto(`${origin}/contacts`);
    const overlay = page.locator("vite-error-overlay");
    await expect(overlay).toContainText('"Submit" is not in the lexicon');

    replaceIn(path, 'data-kydrix="Submit"', 'data-kydrix="Send"');
    await expect.poll(load).toContain('data-kydrix="Send"');
  });

  test.describe("without JavaScript", () => {
    test.use({ javaScriptEnabled: false });

    test("the form still works", async ({ page }) => {
      await page.goto(`${origin}/contacts`);
      await page.locator('[data-kydrix="Name"]').fill("Anna");
      await page.locator('[data-kydrix="Email"]').fill("anna@example.com");
      await page.locator('[data-kydrix="Message"]').fill("Hello");
      await page.locator('[data-kydrix="Send"]').click();
      await expect(page.getByText("Thanks, we will get back to you soon")).toBeVisible();
      expect(savedMessages()).toHaveLength(1);
    });
  });
});

test("kydrix build fails on a term that is not in the lexicon", () => {
  const project = copyExample();
  const build = () => {
    const { status, stdout } = spawnSync(process.execPath, [BIN, "build", "--json"], {
      cwd: project,
      encoding: "utf8",
    });
    return { status, output: JSON.parse(stdout) as { errors: unknown[] } };
  };
  expect(build()).toMatchObject({ status: 0, output: { errors: [] } });
  expect(existsSync(join(project, "build", "server", "index.js"))).toBe(true);

  replaceIn(join(project, PAGE), 'data-kydrix="Send"', 'data-kydrix="Submit"');
  expect(build()).toMatchObject({
    status: 1,
    output: { errors: [{ code: "BUILD_UNKNOWN_TERM", file: PAGE }] },
  });

  // An error that only Vite can find is reported too.
  replaceIn(join(project, PAGE), 'data-kydrix="Submit"', 'data-kydrix="Send"');
  replaceIn(join(project, PAGE), '"../texts"', '"../missing"');
  expect(build()).toMatchObject({ status: 1, output: { errors: [{ code: "BUILD_FAILED" }] } });
  removeCopy(project);
});
