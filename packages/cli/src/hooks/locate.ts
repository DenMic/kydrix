import { existsSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";

/** A path inside a Kydrix project. */
export type Location = {
  readonly dir: string;
  /** Path from the project folder, with `/`. Empty for the folder itself. */
  readonly file: string;
};

/** The path without links and short names, which could hide the folder it is in. */
function realPath(path: string): string {
  if (existsSync(path)) return realpathSync.native(path);
  const parent = dirname(path);
  return parent === path ? path : join(realPath(parent), basename(path));
}

const isProject = (dir: string): boolean =>
  existsSync(join(dir, "kydrix.config.ts")) || existsSync(join(dir, ".kydrix", "state.json"));

/** The closest folder, from this one up, that contains a Kydrix project. */
export function findProjectDir(folder: string): string | undefined {
  if (isProject(folder)) return folder;
  const parent = dirname(folder);
  return parent === folder ? undefined : findProjectDir(parent);
}

/** Git Bash writes C:\site as /c/site. */
function toNativePath(path: string): string {
  const home = path.replace(/^~(?=$|[\\/])/, () => homedir());
  if (process.platform !== "win32") return home;
  return home.replace(/^\/([a-z])(?=\/|$)/i, "$1:/");
}

export function resolvePath(cwd: string, path: string): string {
  return realPath(resolve(toNativePath(cwd), toNativePath(path)));
}

/** The project that contains a path, or undefined when the path is not in a Kydrix project. */
export function locate(path: string): Location | undefined {
  const dir = findProjectDir(path);
  return dir === undefined ? undefined : { dir, file: relative(dir, path).replaceAll("\\", "/") };
}

/** True when the first path is the second one or a folder that contains it. */
export function contains(folder: string, path: string): boolean {
  const way = relative(folder, path);
  return way === "" || (!way.startsWith("..") && !isAbsolute(way));
}
