import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const BIN = fileURLToPath(new URL("../packages/kydrix/dist/bin.js", import.meta.url));
const EXAMPLE = fileURLToPath(new URL("../examples/contacts", import.meta.url));
const PAGE = "app/pages/contacts.kydrix.tsx";
/** Inside the repository, where Vite can read the linked packages. Vite ignores test-results/. */
const COPIES = fileURLToPath(new URL("../.e2e", import.meta.url));
const NOT_COPIED = /[\\/](node_modules|build|\.react-router|db|events[^\\/]*\.log)$/;

const removeCopy = (path: string): void => {
  rmSync(path, { recursive: true, force: true, maxRetries: 10 });
};

/** A copy with its own node_modules folder, so parallel tests do not share the cache of Vite. */
function copyExample(): string {
  mkdirSync(COPIES, { recursive: true });
  const target = mkdtempSync(join(COPIES, "contacts-"));
  cpSync(EXAMPLE, target, { recursive: true, filter: (source) => !NOT_COPIED.test(source) });
  const modules = join(EXAMPLE, "node_modules");
  mkdirSync(join(target, "node_modules"));
  for (const name of readdirSync(modules).filter((entry) => !entry.startsWith("."))) {
    symlinkSync(join(modules, name), join(target, "node_modules", name), "junction");
  }
  return target;
}

function replaceIn(path: string, from: string, to: string): void {
  const text = readFileSync(path, "utf8");
  expect(text).toContain(from);
  writeFileSync(path, text.replace(from, to));
}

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
    await page.goto(`${origin}/contacts`);
    const field = (name: string) => page.locator(`[data-kydrix="${name}"]`);
    await expect(field("Send")).toBeDisabled();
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
