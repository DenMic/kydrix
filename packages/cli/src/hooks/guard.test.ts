import { cp, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { readEvents, withRequirement, type Phase, type State } from "@kydrix/core";
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vitest";
import { main } from "../main.js";
import type { Output } from "../output.js";

const CONTACTS = fileURLToPath(new URL("../../../../examples/contacts", import.meta.url));
const TEST = "tests/lexical/contacts.tdl";
const PAGE = "app/pages/contacts.kydrix.tsx";
const DOCS = "docs/01-lexicon.md";
const ID = "REQ-CONT-01";

let parent: string;
let dir: string;

beforeAll(async () => {
  parent = await realpath(await mkdtemp(join(tmpdir(), "kydrix-guard-")));
  dir = join(parent, "contacts");
  for (const entry of ["docs", "tests", "app", "kydrix.config.ts"]) {
    await cp(join(CONTACTS, entry), join(dir, entry), { recursive: true });
  }
  await mkdir(join(dir, ".kydrix"));
  await mkdir(join(dir, "scripts"));
  await writeFile(join(dir, "README.md"), "# Contacts\n");
});
afterAll(async () => {
  await rm(parent, { recursive: true, force: true, maxRetries: 10 });
});
afterEach(async () => {
  await rm(join(dir, ".kydrix", "events.log"), { force: true });
});

async function setPhases(phases: Readonly<Record<string, Phase>>): Promise<void> {
  const empty: State = { version: 1, phase: 1, requirements: {} };
  const state = Object.entries(phases).reduce(
    (current, [id, phase]) => withRequirement(current, id, { phase, tests: [] }),
    empty,
  );
  await writeFile(join(dir, ".kydrix", "state.json"), JSON.stringify(state));
}

function guard(input: object, cwd = dir): Promise<Output> {
  return main(["hook", "guard", dir], {
    cwd,
    now: () => new Date("2026-12-20T10:00:00Z"),
    newRunId: () => "r_test",
    readInput: () => Promise.resolve(JSON.stringify({ cwd, ...input })),
    print: () => undefined,
  });
}

const write = (file: string, content = "x"): Promise<Output> =>
  guard({ tool_name: "Write", tool_input: { file_path: join(dir, file), content } });
const bash = (command: string, cwd?: string): Promise<Output> =>
  guard({ tool_name: "Bash", tool_input: { command } }, cwd);
const powershell = (command: string): Promise<Output> =>
  guard({ tool_name: "PowerShell", tool_input: { command } });

describe("files", () => {
  test.each<[Phase, string, number]>([
    [1, DOCS, 0],
    [1, "docs/requirements/REQ-BLOG.md", 0],
    [1, TEST, 2],
    [1, PAGE, 2],
    [2, DOCS, 2],
    [2, TEST, 0],
    [2, "tests/lexical/new.tdl", 0],
    [2, PAGE, 2],
    [3, DOCS, 2],
    [3, TEST, 2],
    [3, "tests/lexical/new.tdl", 2],
    [3, PAGE, 0],
    [3, "app/components/card.tsx", 0],
    [3, "app/texts.ts", 0],
    [4, DOCS, 2],
    [4, TEST, 2],
    [4, PAGE, 2],
    [4, "app/texts.ts", 2],
  ])("in phase %i, writing %s ends with %i", async (phase, file, exitCode) => {
    await setPhases({ [ID]: phase });
    expect(await write(file)).toMatchObject({ exitCode, stdout: "" });
  });

  test.each([
    ".kydrix/state.json",
    ".kydrix/confirmations.json",
    "AGENTS.md",
    "CLAUDE.md",
    ".claude/settings.json",
    ".claude/settings.local.json",
    "kydrix.config.ts",
    "node_modules/kydrix/dist/bin.js",
    "src/page.tsx",
  ])("%s is never written", async (file) => {
    for (const phase of [1, 2, 3, 4] as const) {
      await setPhases({ [ID]: phase });
      expect((await write(file)).exitCode).toBe(2);
    }
  });

  test("the other files of the project, and those outside it, are free", async () => {
    await setPhases({ [ID]: 4 });
    for (const file of ["README.md", "package.json", "scripts/a.js", "public/a.svg", "../a.md"]) {
      expect((await write(file)).exitCode).toBe(0);
    }
  });

  test("a new project can write its documentation", async () => {
    await setPhases({});
    expect((await write(DOCS)).exitCode).toBe(0);
    expect((await write(TEST)).exitCode).toBe(2);
  });

  test("the message says what was blocked, why, and what to do", async () => {
    await setPhases({ [ID]: 3 });
    const { stderr } = await write(TEST);
    expect(stderr).toContain(`Blocked: ${TEST} cannot be changed in phase 3.`);
    expect(stderr).toContain("never changed to make it pass");
    expect(stderr).toContain(`/kydrix-new-requirement to reopen ${ID} in phase 1`);
    const { events } = await readEvents(dir);
    expect(events).toMatchObject([
      { type: "hook.blocked", source: "hook", data: { file: TEST, phase: 3 } },
    ]);
  });

  test("another way to write the same path changes nothing", async () => {
    await setPhases({ [ID]: 3 });
    expect((await write(`app/../${TEST}`)).exitCode).toBe(2);
    expect((await write(".kydrix/../TESTS/lexical/contacts.tdl")).exitCode).toBe(2);
    await symlink(join(dir, "tests"), join(dir, "scripts", "link"), "junction");
    expect((await write("scripts/link/lexical/contacts.tdl")).exitCode).toBe(2);
    expect((await bash("rm scripts/link/lexical/contacts.tdl")).exitCode).toBe(2);
  });
});

describe("several requirements", () => {
  const OTHER = "REQ-BLOG-01";

  test("only the tests of the area in phase 2 change", async () => {
    await setPhases({ [ID]: 3, [OTHER]: 2 });
    expect((await write(TEST, "AREA BLOG")).exitCode).toBe(2);
    expect((await write("tests/lexical/blog.tdl", "AREA BLOG")).exitCode).toBe(0);
    expect((await write("tests/lexical/more.tdl", "AREA CONT")).exitCode).toBe(2);
    expect((await bash("rm tests/lexical/*.tdl")).exitCode).toBe(2);
  });

  test("a page can be extended for a new requirement, by declaring it", async () => {
    await setPhases({ [ID]: 4, "REQ-CONT-02": 3 });
    const text = await readFile(join(dir, PAGE), "utf8");
    const edit = (old_string: string, new_string: string): Promise<Output> => {
      const tool_input = { file_path: join(dir, PAGE), old_string, new_string };
      return guard({ tool_name: "Edit", tool_input });
    };
    expect(text).toContain(`"${ID}"`);
    const { exitCode, stderr } = await edit("<main", "<main id='a'");
    expect(exitCode).toBe(2);
    expect(stderr).toContain("add it to the `implements`");
    expect((await edit(`"${ID}"`, `"${ID}", "REQ-CONT-02"`)).exitCode).toBe(0);
  });
});

describe("commands of the terminal", () => {
  test.each([
    `echo "AREA CONT" > ${TEST}`,
    `echo x >> "${TEST}"`,
    `printf x >|${TEST}`,
    `npm test 2>${TEST}`,
    `sed -i 's/disabled/enabled/' ${TEST}`,
    `sed -Ei.bak 's/a/b/' ${TEST}`,
    `cat a.txt | tee -a ${TEST}`,
    `rm -f ${TEST}`,
    "rm -rf tests",
    "rm -rf ./tests/lexical/",
    "rm -rf *",
    "rm t*/lexical/contacts.tdl",
    "rm {docs,tests}/a",
    `mv ${TEST} scripts/`,
    `cp README.md ${TEST}`,
    "cp scripts/contacts.tdl tests/lexical/",
    "cp -t tests/lexical scripts/contacts.tdl",
    `touch ${TEST}`,
    `dd if=README.md of=${TEST}`,
    `curl -o ${TEST} https://example.com`,
    `git checkout HEAD~1 -- ${TEST}`,
    `git -C tests restore lexical/contacts.tdl`,
    "git checkout .",
    `ls && rm ${TEST}`,
    `cd tests/lexical && rm contacts.tdl`,
    `(cd app && ls); rm ${TEST}`,
    `bash -c "rm ${TEST}"`,
    `echo "$(rm ${TEST})"`,
    `echo \`rm ${TEST}\``,
    `sudo env A=1 rm ${TEST}`,
    `FILE=${TEST}; echo x > "$FILE"`,
    `echo x > "$PWD/${TEST}"`,
    `cd "$CLAUDE_PROJECT_DIR/tests/lexical" && rm contacts.tdl`,
    `for f in tests/lexical/*; do rm "$f"; done`,
    `ls tests/lexical/* | xargs rm`,
    "find tests -name '*.tdl' -delete",
    "find tests -name '*.tdl' -exec rm {} +",
    `cat > ${TEST} <<'EOF'\nAREA CONT\nEOF`,
    `node -e "require('fs').writeFileSync('${TEST}', '')"`,
    `python3 - <<'EOF'\nopen("${TEST}", "w")\nEOF`,
    `python -c "open('tests' + '/a', 'w')"`,
    `echo "rm ${TEST}" | bash`,
    `npx prettier --write ${TEST}`,
    "echo '{}' > .kydrix/state.json",
    "rm .claude/settings.json",
    "echo > AGENTS.md",
    "echo x > docs/01-lexicon.md",
  ])("in phase 3 the guard stops: %s", async (command) => {
    await setPhases({ [ID]: 3 });
    const { exitCode, stderr } = await bash(command);
    expect(stderr).toContain("Blocked: ");
    expect(exitCode).toBe(2);
  });

  test.each([
    `cat ${TEST}`,
    `grep -rn "disabled" tests docs > result.txt`,
    `cp ${TEST} scripts/copy.tdl`,
    `sed -n 1,5p ${TEST}`,
    "ls docs/ 2>/dev/null; ls tests 2>&1",
    "git status && git diff tests/",
    "git checkout main",
    "npm install zod",
    "npx kydrix verify --req REQ-CONT-01",
    "npx kydrix tests check",
    "echo 'rm tests/lexical/contacts.tdl'",
    "cat > notes.md <<'EOF'\nrm tests/lexical/contacts.tdl\nEOF",
    "git commit -m 'change docs/01-lexicon.md > later'",
    "rm -rf build node_modules/.cache",
    `echo "export {}" > app/components/card.tsx`,
    `sed -i 's/a/b/' ${PAGE}`,
    "mkdir -p app/components",
    "node scripts/seed.js",
    "# rm tests/lexical/contacts.tdl",
  ])("in phase 3 the guard allows: %s", async (command) => {
    await setPhases({ [ID]: 3 });
    expect(await bash(command)).toEqual({ exitCode: 0, stdout: "", stderr: "" });
  });

  test.each([
    `Set-Content -Path ${TEST} -Value 'x'`,
    `'x' | Out-File -FilePath "tests\\lexical\\contacts.tdl"`,
    `Remove-Item -Recurse -Force .\\tests`,
    `Copy-Item README.md -Destination ${TEST}`,
    `Get-ChildItem tests/lexical | ForEach-Object { Remove-Item $_ }`,
    `Get-ChildItem tests | %{ del $_.FullName }`,
    `@'\nAREA CONT\n'@ | Set-Content ${TEST}`,
    `"x" > ${TEST}`,
    `[System.IO.File]::WriteAllText("${TEST}", "x")`,
    `cmd /c "del tests\\lexical\\contacts.tdl"`,
    `$f = "${TEST}"; Clear-Content $f`,
    `& "C:\\Program Files\\Git\\usr\\bin\\rm.exe" ${TEST}`,
  ])("in phase 3 the guard stops in PowerShell: %s", async (command) => {
    await setPhases({ [ID]: 3 });
    expect((await powershell(command)).exitCode).toBe(2);
  });

  test("PowerShell can read everything", async () => {
    await setPhases({ [ID]: 3 });
    const command = `Get-Content ${TEST} | Select-String 'x'; Get-ChildItem docs`;
    expect((await powershell(command)).exitCode).toBe(0);
  });

  test("in their own phase the same commands pass", async () => {
    await setPhases({ [ID]: 2 });
    expect((await bash(`sed -i 's/a/b/' ${TEST}`)).exitCode).toBe(0);
    await setPhases({ [ID]: 1 });
    expect((await bash(`echo x >> ${DOCS}`)).exitCode).toBe(0);
  });

  test("leaving the project folder does not help", async () => {
    await setPhases({ [ID]: 3 });
    expect((await bash(`rm contacts/${TEST}`, parent)).exitCode).toBe(2);
    expect((await bash(`rm "${join(dir, TEST).replaceAll("\\", "/")}"`, parent)).exitCode).toBe(2);
  });

  test.each([
    `npx kydrix confirm ${ID}`,
    `npx kydrix confirm ${ID} && npx kydrix docs check`,
    `node node_modules/kydrix/dist/bin.js confirm ${ID}`,
    `bash -c "npx kydrix confirm ${ID}"`,
  ])("a person is asked before: %s", async (command) => {
    await setPhases({ [ID]: 1 });
    const { exitCode, stdout } = await bash(command);
    expect(exitCode).toBe(0);
    expect(JSON.parse(stdout)).toMatchObject({
      hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "ask" },
    });
  });
});

describe("when the guard cannot decide", () => {
  test("a state that cannot be read blocks the writes, not the way to repair it", async () => {
    await writeFile(join(dir, ".kydrix", "state.json"), "{");
    expect((await write(PAGE)).exitCode).toBe(2);
    expect((await bash(`rm ${PAGE}`)).exitCode).toBe(2);
    expect((await bash("npx kydrix status")).exitCode).toBe(0);
    await rm(join(dir, ".kydrix", "state.json"));
    expect((await write(PAGE)).exitCode).toBe(2);
  });

  test("an input that is not the one of a hook blocks", async () => {
    await setPhases({ [ID]: 3 });
    expect((await guard({ cwd: 1 })).exitCode).toBe(2);
    expect((await guard({ tool_name: "Other", tool_input: {} })).exitCode).toBe(2);
  });

  test("a project elsewhere is not its business", async () => {
    const context = { tool_name: "Bash", tool_input: { command: "rm docs/a" }, cwd: parent };
    const { exitCode } = await main(["hook", "guard", parent], {
      cwd: parent,
      now: () => new Date("2026-12-20T10:00:00Z"),
      newRunId: () => "r_test",
      readInput: () => Promise.resolve(JSON.stringify(context)),
      print: () => undefined,
    });
    expect(exitCode).toBe(0);
  });
});
