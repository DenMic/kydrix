import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { analyzeModule } from "./analyze.js";
import { checkApp } from "./check-app.js";
import { pageUrl, renderRoutes, writeRoutes } from "./routes.js";

const EXAMPLE = fileURLToPath(new URL("../../../examples/contacts", import.meta.url));
const TEMPLATE = new URL("../../cli/templates/app/app/routes.ts", import.meta.url);
const PAGE = "app/pages/contacts.kydrix.tsx";
const ACTION = "app/actions/send-message.ts";
const DATA = "app/data/message.ts";

let projectDir: string;

const write = async (file: string, text: string): Promise<void> => {
  await mkdir(dirname(join(projectDir, file)), { recursive: true });
  await writeFile(join(projectDir, file), text);
};
const read = async (file: string): Promise<string> =>
  (await readFile(join(projectDir, file), "utf8")).replaceAll("\r\n", "\n");

async function edit(file: string, from: string, to: string): Promise<void> {
  const text = await read(file);
  if (!text.includes(from)) throw new Error(`${file} does not contain: ${from}`);
  await writeFile(join(projectDir, file), text.replace(from, to));
}

const check = async (): Promise<string[]> =>
  (await checkApp(projectDir)).map(
    ({ code, file, line }) => `${code} ${file}${line === undefined ? "" : `:${String(line)}`}`,
  );

async function lineOf(file: string, text: string): Promise<string> {
  const before = (await read(file)).split(text)[0] ?? "";
  return `${file}:${String(before.split("\n").length)}`;
}

beforeEach(async () => {
  projectDir = await mkdtemp(join(tmpdir(), "kydrix-app-"));
  for (const folder of ["docs", "app"]) {
    await cp(join(EXAMPLE, folder), join(projectDir, folder), { recursive: true });
  }
});
afterEach(async () => {
  await rm(projectDir, { recursive: true, force: true, maxRetries: 10 });
});

describe("checkApp", () => {
  test("the Contacts example has no problems", async () => {
    expect(await check()).toEqual([]);
  });

  test.each([
    [
      "an unknown element",
      PAGE,
      'data-kydrix="Send"',
      'data-kydrix="Submit"',
      "BUILD_UNKNOWN_TERM",
    ],
    ["a synonym", PAGE, 'data-kydrix="Send"', 'data-kydrix="Send message"', "BUILD_UNKNOWN_TERM"],
    [
      "a computed name",
      PAGE,
      'data-kydrix="Send"',
      "data-kydrix={texts.send}",
      "BUILD_INVALID_DECLARATION",
    ],
    ["an unknown role", PAGE, '"visitor"', '"admin"', "BUILD_UNKNOWN_TERM"],
    [
      "an unknown requirement",
      ACTION,
      '"REQ-CONT-01"',
      '"REQ-CONT-09"',
      "BUILD_UNKNOWN_REQUIREMENT",
    ],
  ])("finds %s", async (_, file, from, to, code) => {
    await edit(file, from, to);
    expect(await check()).toEqual([`${code} ${await lineOf(file, to)}`]);
  });

  test.each([
    ["an action without implements", ACTION, '  implements: ["REQ-CONT-01"],\n', "", 4],
    ["a file without implements", DATA, "// implements: REQ-CONT-01\n", "", 1],
  ])("finds %s", async (_, file, from, to, line) => {
    await edit(file, from, to);
    expect(await check()).toEqual([`BUILD_MISSING_IMPLEMENTS ${file}:${String(line)}`]);
  });

  test("finds an entity that is not in the lexicon", async () => {
    await edit(DATA, '  "Message",', '  "Mesage",');
    expect(await check()).toEqual([`BUILD_UNKNOWN_TERM ${await lineOf(DATA, "entity(\n")}`]);
  });

  test("finds a page at another URL and a page without a file", async () => {
    await write("app/pages/write-to-us.kydrix.tsx", await read(PAGE));
    await rm(join(projectDir, PAGE));
    expect((await check())[0]).toContain("BUILD_PAGE_URL app/pages/write-to-us.kydrix.tsx");
    await rm(join(projectDir, "app/pages"), { recursive: true });
    expect(await check()).toEqual(["BUILD_MISSING_PAGE docs/01-lexicon.md:7"]);
  });

  test("finds a page file that does not call page()", async () => {
    await edit(PAGE, "export default page(", "export default wrap(");
    expect(await check()).toContain(`BUILD_INVALID_DECLARATION ${PAGE}:1`);
  });

  test("an error in the lexicon comes first", async () => {
    await edit("docs/01-lexicon.md", "- type: role", "- type: person");
    expect((await checkApp(projectDir)).map(({ code }) => code)).toEqual(["DOCS_SYNTAX"]);
  });
});

test("only the functions imported from kydrix are declarations", () => {
  const code =
    'import { page as p } from "kydrix/react";\nimport { action } from "x";\naction({});\n';
  expect(analyzeModule("a.tsx", `${code}p(C, { name: "Home" });`)?.declarations).toMatchObject([
    { kind: "page", name: "Home", line: 4, column: 1 },
  ]);
  expect(analyzeModule("a.tsx", "const = 1")).toBeUndefined();
});

describe("routes", () => {
  test.each([
    ["contacts", "/contacts"],
    ["index", "/"],
    ["blog/index", "/blog"],
    ["blog/[slug]", "/blog/:slug"],
  ])("the page %s is at %s", (name, url) => {
    expect(pageUrl(`app/pages/${name}.kydrix.tsx`)).toBe(url);
  });

  test("the template of a new project is what Kydrix generates without pages", async () => {
    expect(renderRoutes([])).toBe((await readFile(TEMPLATE, "utf8")).replaceAll("\r\n", "\n"));
  });

  test("follow the files in app/pages/", async () => {
    await write("app/pages/index.kydrix.tsx", "");
    await write("app/pages/notes.ts", "");
    expect(await writeRoutes(projectDir)).toMatchObject({ ok: true });
    const routes = await read("app/routes.ts");
    expect(routes).toContain("import { index, route, type RouteConfig }");
    expect(routes).toContain('  index("pages/index.kydrix.tsx"),');
    expect(routes).not.toContain("notes");
  });

  test("never replace a file written by hand", async () => {
    await write("app/routes.ts", "export default [];\n");
    expect(await writeRoutes(projectDir)).toMatchObject({
      problem: { code: "BUILD_ROUTES_EDITED" },
    });
    expect(await read("app/routes.ts")).toBe("export default [];\n");
  });
});
