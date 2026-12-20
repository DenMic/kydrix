import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const TEMPLATES_DIR = fileURLToPath(new URL("../templates/", import.meta.url));

export type TemplateName = "app" | "workflow";

type Copy = {
  readonly template: TemplateName;
  readonly targetDir: string;
  readonly values: Readonly<Record<string, string>>;
};

/** npm drops or renames dotfiles when it publishes, so templates write them with an underscore. */
function targetPath(templatePath: string): string {
  return templatePath.replaceAll("\\", "/").replace(/(^|\/)_/g, "$1.");
}

function fill(text: string, values: Copy["values"]): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    const value = values[key];
    if (value === undefined) throw new Error(`The template uses an unknown value: ${key}`);
    return value;
  });
}

async function writeNewFile(path: string, text: string): Promise<boolean> {
  await mkdir(dirname(path), { recursive: true });
  try {
    await writeFile(path, text, { flag: "wx" });
    return true;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "EEXIST") return false;
    throw error;
  }
}

/** Copies a template without ever overwriting a file. Returns the files that already existed. */
export async function copyTemplate({ template, targetDir, values }: Copy): Promise<string[]> {
  const root = join(TEMPLATES_DIR, template);
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  const skipped: string[] = [];
  for (const entry of entries.filter((candidate) => candidate.isFile())) {
    const source = join(entry.parentPath, entry.name);
    const path = targetPath(relative(root, source));
    const text = fill(await readFile(source, "utf8"), values);
    if (!(await writeNewFile(join(targetDir, path), text))) skipped.push(path);
  }
  return skipped;
}
