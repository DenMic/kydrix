import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { z } from "zod";
import { main } from "./main.js";
import type { Output } from "./output.js";

const REPOSITORY = fileURLToPath(new URL("../../../", import.meta.url));

const PHASE_SKILLS = ["kydrix-develop", "kydrix-docs", "kydrix-lexical-tests", "kydrix-verify"];
const COMMANDS = ["kydrix-fix", "kydrix-new-requirement", "kydrix-next", "kydrix-status"];
const AGENTS = ["kydrix-analyst", "kydrix-developer", "kydrix-test-author", "kydrix-verifier"];

const hookSchema = z.object({
  type: z.literal("command"),
  command: z.string(),
  args: z.array(z.string()),
  timeout: z.number(),
  onFailure: z.string().optional(),
});
const settingsSchema = z.object({
  permissions: z.object({ allow: z.array(z.string()) }),
  hooks: z.record(
    z.string(),
    z.array(z.object({ matcher: z.string().optional(), hooks: z.array(hookSchema) })),
  ),
});

let cwd: string;

beforeEach(async () => {
  cwd = await mkdtemp(join(tmpdir(), "kydrix-kit-"));
});
afterEach(async () => {
  await rm(cwd, { recursive: true, force: true, maxRetries: 10 });
});

const run = (args: string, folder = "."): Promise<Output> =>
  main(args.split(" "), {
    cwd: join(cwd, folder),
    now: () => new Date("2026-12-20T10:00:00Z"),
    newRunId: () => "r_test",
    readInput: () => Promise.resolve(""),
    print: () => undefined,
  });

const read = (path: string): Promise<string> => readFile(join(cwd, "site", path), "utf8");
const readSource = async (path: string): Promise<string> =>
  (await readFile(join(REPOSITORY, path), "utf8")).replaceAll("\r\n", "\n");

/** The fields between the two lines of dashes. */
function frontmatter(text: string): Readonly<Record<string, string>> {
  const [, header = ""] = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text) ?? [];
  const fields = header.split(/\r?\n/).map((line) => /^([\w-]+): (.+)$/.exec(line));
  return Object.fromEntries(fields.map((field) => [field?.[1] ?? "", field?.[2] ?? ""]));
}

describe("the kit created by init", () => {
  beforeEach(async () => {
    expect((await run("init site")).exitCode).toBe(0);
  });

  test("CLAUDE.md imports the rules of AGENTS.md", async () => {
    expect((await read("CLAUDE.md")).trim()).toBe("@AGENTS.md");
    expect((await read("AGENTS.md")).match(/^\d+\. /gm)).toHaveLength(11);
  });

  test("contains the skills of the phases, which the AI can start", async () => {
    const skills = await readdir(join(cwd, "site", ".claude", "skills"));
    expect(skills.toSorted()).toEqual([...PHASE_SKILLS, ...COMMANDS].toSorted());
    for (const name of PHASE_SKILLS) {
      const fields = frontmatter(await read(`.claude/skills/${name}/SKILL.md`));
      expect(fields.name).toBe(name);
      expect(fields.description).toContain("Use it when");
      expect(fields).not.toHaveProperty("disable-model-invocation");
    }
  });

  test.each(COMMANDS)("only the person can start /%s", async (name) => {
    const fields = frontmatter(await read(`.claude/skills/${name}/SKILL.md`));
    expect(fields).toMatchObject({ name, "disable-model-invocation": "true" });
  });

  test("the agents have the skill of their phase, and the verifier cannot edit", async () => {
    const files = await readdir(join(cwd, "site", ".claude", "agents"));
    expect(files.toSorted()).toEqual(AGENTS.map((name) => `${name}.md`));
    const used = await Promise.all(
      AGENTS.map(async (name) => frontmatter(await read(`.claude/agents/${name}.md`))),
    );
    expect(used.map(({ name }) => name)).toEqual(AGENTS);
    expect(used.map(({ skills }) => skills).toSorted()).toEqual(PHASE_SKILLS);
    // Without a list an agent has every tool, including the one that starts other agents.
    for (const { tools } of used) expect(tools).not.toMatch(/\bAgent\b|^$/);
    expect(used.find(({ name }) => name === "kydrix-verifier")?.tools).not.toMatch(/Edit|Write/);
  });

  test("the AI can use the CLI and the skills of the phases without asking", async () => {
    const { permissions } = settingsSchema.parse(JSON.parse(await read(".claude/settings.json")));
    const skills = PHASE_SKILLS.map((name) => `Skill(${name})`);
    expect(permissions.allow.toSorted()).toEqual(
      ["Bash(npx kydrix *)", "PowerShell(npx kydrix *)", ...skills].toSorted(),
    );
  });

  test("the hooks call the CLI installed in the project", async () => {
    const { hooks } = settingsSchema.parse(JSON.parse(await read(".claude/settings.json")));
    const all = Object.entries(hooks).flatMap(([event, groups]) =>
      groups.flatMap(({ matcher, hooks: own }) =>
        own.map((hook) => ({ event, matcher, ...hook, name: hook.args[2] })),
      ),
    );
    expect(all.map(({ event, name }) => `${event} ${name ?? ""}`)).toEqual([
      "SessionStart context",
      "PreToolUse guard",
      "PostToolUse after-edit",
      "PostToolUse event",
      "SubagentStop event",
      "Stop event",
    ]);
    for (const { command, args, name } of all) {
      expect(command).toBe("node");
      const project = "${CLAUDE_PROJECT_DIR}";
      const bin = `${project}/node_modules/kydrix/dist/bin.js`;
      expect(args).toEqual([bin, "hook", name, project]);
    }
    expect(all.find(({ name }) => name === "guard")).toMatchObject({
      matcher: "Edit|Write|NotebookEdit|Bash|PowerShell",
      onFailure: "block",
    });
  });
});

describe("a project that already has files for AI agents", () => {
  beforeEach(async () => {
    await mkdir(join(cwd, "site", ".claude"), { recursive: true });
    const manifest = '{ "devDependencies": { "@react-router/dev": "^8.0.0" } }';
    await writeFile(join(cwd, "site", "package.json"), manifest);
  });

  test("keeps them, and init says what to add by hand", async () => {
    await writeFile(join(cwd, "site", "CLAUDE.md"), "My rules\n");
    await writeFile(join(cwd, "site", ".claude", "settings.json"), "{}\n");
    const { stdout } = await run("init .", "site");
    expect(await read("CLAUDE.md")).toBe("My rules\n");
    expect(await read(".claude/settings.json")).toBe("{}\n");
    expect(stdout).toContain("Add the line @AGENTS.md to your CLAUDE.md.");
    expect(stdout).toContain("The guard is not active");
  });

  test("without such files there is nothing to add", async () => {
    expect((await run("init .", "site")).stdout).not.toContain("guard");
  });
});

test("only the kit for Claude Code exists", async () => {
  expect((await run("init site --agent cursor")).exitCode).toBe(3);
  expect((await run("init site --agent claude")).exitCode).toBe(0);
});

describe("the references of the skills say the same as the documentation", () => {
  const skill = (path: string): Promise<string> =>
    readSource(`packages/agent-kit/templates/claude/_claude/skills/${path}`);
  const after = (text: string, start: string): string => text.slice(text.indexOf(start)).trim();

  test.each([
    ["kydrix-docs/format.md", "docs/documentation-format.md", "Phase 1 of"],
    ["kydrix-lexical-tests/language.md", "docs/lexical-tests.md", "```text\nAREA"],
  ])("%s", async (copy, source, start) => {
    expect(after(await skill(copy), start)).toBe(after(await readSource(source), start));
  });

  test("kydrix-develop/code.md", async () => {
    const text = await skill("kydrix-develop/code.md");
    expect(text).toContain(after(await readSource("docs/app-code.md"), "| Folder"));
    for (const file of [
      "data/message.ts",
      "actions/send-message.ts",
      "pages/contacts.kydrix.tsx",
    ]) {
      expect(text).toContain(await readSource(`examples/contacts/app/${file}`));
    }
  });
});
