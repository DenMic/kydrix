import { access, constants, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";
import { z } from "zod";

/** A program to start, and the arguments that always come first. */
export type Program = { readonly file: string; readonly args: readonly string[] };

const packageSchema = z.object({ bin: z.object({ claude: z.string() }) });

async function isProgram(file: string): Promise<boolean> {
  try {
    await access(file, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * On Windows npm installs a script that only a shell can start. This finds the program behind it,
 * so nothing a person writes ever goes through a shell.
 */
async function findInNpm(folder: string): Promise<Program | undefined> {
  const root = join(folder, "node_modules", "@anthropic-ai", "claude-code");
  try {
    const { bin } = packageSchema.parse(
      JSON.parse(await readFile(join(root, "package.json"), "utf8")),
    );
    const file = join(root, bin.claude);
    if (!(await isProgram(file))) return undefined;
    return /\.[cm]?js$/.test(file) ? { file: process.execPath, args: [file] } : { file, args: [] };
  } catch {
    return undefined;
  }
}

/** The Claude Code installed on this computer. Undefined when there is none. */
export async function findClaude(env: NodeJS.ProcessEnv): Promise<Program | undefined> {
  const isWindows = process.platform === "win32";
  const name = isWindows ? "claude.exe" : "claude";
  const path = Object.entries(env).find(([key]) => key.toUpperCase() === "PATH")?.[1] ?? "";
  // The installer puts it in the last one, which an old terminal does not know yet.
  const folders = [...path.split(delimiter), join(homedir(), ".local", "bin")];
  for (const folder of folders.filter((entry) => entry !== "")) {
    const file = join(folder, name);
    if (await isProgram(file)) return { file, args: [] };
    const installed = isWindows ? await findInNpm(folder) : undefined;
    if (installed !== undefined) return installed;
  }
  return undefined;
}
