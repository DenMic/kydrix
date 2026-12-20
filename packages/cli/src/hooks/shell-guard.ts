import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import type { State } from "@kydrix/core";
import { contains, resolvePath } from "./locate.js";
import type { ShellTarget, ShellWrites } from "./shell-writes.js";
import { checkWrite, protectedPaths, type Block } from "./write-rules.js";

type Project = { readonly dir: string; readonly state: State };

const PROTECTED_FOLDER = /^(docs|tests|app|\.kydrix|\.claude|node_modules\/@?kydrix)(\/|$)/i;
const PROTECTED_FILE = /^(agents\.md|claude\.md|kydrix\.config\.ts)$/i;

const isFolder = (path: string): boolean =>
  statSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false;

function filesIn(dir: string, file: string): string[] {
  if (!isFolder(join(dir, file))) return [file];
  const entries = readdirSync(join(dir, file), { recursive: true, withFileTypes: true });
  const files = entries
    .filter((entry) => !entry.isDirectory())
    .map(({ parentPath, name }) => join(parentPath, name).slice(dir.length + 1));
  return [file, ...files.map((path) => path.replaceAll("\\", "/"))];
}

function checkPath({ dir, state }: Project, path: string): Block | undefined {
  const file = path.replace(/^\.\//, "").replace(/\/+$/, "");
  if (!PROTECTED_FOLDER.test(file) && !PROTECTED_FILE.test(file)) return undefined;
  const blocks = filesIn(dir, file).map((own) => checkWrite({ dir, file: own, state }));
  return blocks.find((block) => block !== undefined);
}

function wholeProject(state: State): Block {
  return {
    file: "the whole project",
    phase: state.phase,
    reason: "The command also writes in folders that the current phase protects.",
    hint: "Name only the files to change.",
  };
}

/** A name such as `tests/*.tdl` stands for everything in the folder before the first wildcard. */
function beforeWildcard(path: string): string {
  const at = path.search(/[*?[{]/);
  return at === -1 ? path : path.slice(0, at).replace(/[^\\/]*$/, "");
}

function checkTarget(project: Project, target: ShellTarget): Block | undefined {
  const { dir, state } = project;
  const { text, base, sources = [] } = target;
  if (text === "") return undefined;
  const path = resolvePath(base, beforeWildcard(text) || ".");
  // Only names that start with a wildcard can stand for the folders of the project.
  if (contains(path, dir)) return wholeProject(state);
  if (!contains(dir, path)) return undefined;
  const isInside = isFolder(path) && sources.length > 0;
  const files = isInside ? sources.map((name) => join(path, name)) : [path];
  return files
    .map((file) => checkPath(project, file.slice(dir.length + 1).replaceAll("\\", "/")))
    .find((block) => block !== undefined);
}

/** A target that is known only at run time could be any protected path named in the command. */
function checkDynamic(project: Project, target: ShellTarget, command: string): Block | undefined {
  const own = protectedPaths(`${target.base}/${target.text}`);
  const words = command.split(/[\s"'`;|&<>(){}=,]+/).map((word) => word.replace(/^\.[\\/]/, ""));
  const paths = own.length > 0 ? own : [...protectedPaths(command), ...words];
  return paths
    .map((path) => checkPath(project, beforeWildcard(path)))
    .find((block) => block !== undefined);
}

function checkInlineCode({ state }: Project, code: string): Block | undefined {
  const [file] = protectedPaths(code);
  if (file === undefined) return undefined;
  return {
    file,
    phase: state.phase,
    reason: "Kydrix cannot tell what this code writes.",
    hint: "Use the Edit or Write tool to change a file, and Read or Grep to read it.",
  };
}

/** Applies the rules of the phases to a command of the terminal. */
export function checkShell(
  project: Project,
  command: string,
  writes: ShellWrites,
): Block | undefined {
  const blocks = [
    ...writes.targets.map((target) =>
      target.isDynamic || target.base.includes("$")
        ? checkDynamic(project, target, command)
        : checkTarget(project, target),
    ),
    // Empty code comes from a pipe, so it is somewhere in the command.
    ...writes.code.map((code) => checkInlineCode(project, code === "" ? command : code)),
  ];
  return blocks.find((block) => block !== undefined);
}
