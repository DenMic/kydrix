import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { ifExists, projectFiles, retryTransient } from "@kydrix/core";

const FOLDERS = ["docs", "tests/lexical"];

async function filesIn(folder: string): Promise<string[]> {
  const entries =
    (await ifExists(
      retryTransient(() => readdir(folder, { withFileTypes: true, recursive: true })),
    )) ?? [];
  return entries
    .filter((entry) => entry.isFile())
    .map(({ parentPath, name }) => join(parentPath, name));
}

/**
 * A text that changes when one of the files behind the board changes. Asking a few times a second
 * behaves the same on every system, unlike the notifications of the file system.
 */
export async function projectSignature(dir: string): Promise<string> {
  const { state, confirmations, events, reportData } = projectFiles(dir);
  const inFolders = await Promise.all(FOLDERS.map((folder) => filesIn(join(dir, folder))));
  const paths = [state, confirmations, events, reportData, ...inFolders.flat().toSorted()];
  const marks = await Promise.all(
    paths.map(async (path) => {
      const found = await ifExists(retryTransient(() => stat(path)));
      return found === undefined ? "" : `${path} ${String(found.mtimeMs)} ${String(found.size)}`;
    }),
  );
  return marks.join("\n");
}
