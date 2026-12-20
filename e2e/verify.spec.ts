import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test } from "@playwright/test";
import { BIN, copyExample, removeCopy, replaceIn } from "./example.js";

const TESTS = "tests/lexical/contacts.tdl";
const ID = "REQ-CONT-01";

type Envelope = {
  readonly exitCode: number;
  readonly errors: readonly { readonly code: string; readonly message: string }[];
  readonly state?: { readonly requirements: Readonly<Record<string, object>> };
};

// Every test runs whole commands, which build the app and start other browsers.
test.describe.configure({ timeout: 90_000 });

let project: string;

function kydrix(args: string): Envelope {
  const options = { cwd: project, encoding: "utf8" } as const;
  const { stdout, stderr } = spawnSync(
    process.execPath,
    [BIN, ...args.split(" "), "--json"],
    options,
  );
  expect(stderr).toBe("");
  return JSON.parse(stdout) as Envelope;
}

test.beforeEach(() => {
  project = copyExample();
});
test.afterEach(() => {
  removeCopy(project);
});

test("Contacts goes from phase 1 to phase 4", async ({ page }) => {
  // This test also starts with some data, which the runner creates with the schema of the app.
  appendFileSync(
    join(project, TESTS),
    `
TEST T-CONT-04 "Messages that were already there"
  COVERS ${ID} criterion 1
  GIVEN there is a "Message" with email "anna@example.com"
  WHEN I open the page "Contacts"
  THEN there is 1 "Message"
  AND there is 1 "Message" with email "anna@example.com"
`,
  );
  const steps = [
    `reopen ${ID}`,
    `confirm ${ID}`,
    "docs check",
    ...["01", "02", "03", "04"].map((number) => `confirm T-CONT-${number}`),
    "tests check",
  ];
  for (const step of steps) expect(kydrix(step), step).toMatchObject({ exitCode: 0 });
  expect(kydrix("verify")).toMatchObject({
    exitCode: 0,
    state: { phase: 4, requirements: { [ID]: { phase: 4, result: "green" } } },
  });

  expect(kydrix("report")).toMatchObject({ exitCode: 0 });
  await page.goto(pathToFileURL(join(project, ".kydrix", "report", "index.html")).href);
  await expect(page.getByText("4 of 4 tests are green")).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "T-CONT-02" })).toContainText("Green");
});

test("a wrong message and a missing element are told apart", () => {
  // The default waits are longer, and here the failures are expected.
  replaceIn(join(project, "kydrix.config.ts"), "test: {", "test: { timeoutMs: 2000, retries: 0,");
  replaceIn(join(project, "app/data/message.ts"), "Enter a valid email", "Wrong email");
  const { exitCode, errors, state } = kydrix(`verify --req ${ID}`);
  expect(exitCode).toBe(1);
  expect(errors.map(({ code }) => code)).toEqual(["RUN_ASSERTION_FAILED"]);
  const message = errors[0]?.message ?? "";
  expect(message).toContain('Step 6: I see the text "Enter a valid email"');
  expect(message).toContain("Wrong email");
  expect(message).toContain("app/data/message.ts");
  const screenshot = /Screenshot: (.+)/.exec(message)?.[1] ?? "";
  expect(existsSync(join(project, screenshot))).toBe(true);
  expect(state).toMatchObject({ phase: 3, requirements: { [ID]: { phase: 3, result: "red" } } });

  replaceIn(join(project, "app/pages/contacts.kydrix.tsx"), 'data-kydrix="Send"', "");
  expect(kydrix("verify").errors.map(({ code }) => code)).toEqual(
    Array.from({ length: 3 }, () => "RUN_MISSING_ELEMENT"),
  );
});

test("a test that passes only when it is repeated is flaky, not green", () => {
  // The server is a new process at every attempt, so the memory of the first one is on the disk.
  const file = join(project, "app/actions/send-message.ts");
  replaceIn(file, "import ", 'import { existsSync, writeFileSync } from "node:fs";\nimport ');
  const failOnce = `if (!existsSync("seen")) {
      writeFileSync("seen", "");
      throw new Error("Only the first time");
    }`;
  replaceIn(file, "await db.save", `${failOnce}\n    await db.save`);
  const { exitCode, errors, state } = kydrix("verify");
  expect(errors.map(({ code }) => code)).toEqual(["RUN_FLAKY"]);
  expect(exitCode).toBe(1);
  expect(state).toMatchObject({ requirements: { [ID]: { phase: 3, result: "flaky" } } });
});
