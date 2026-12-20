import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { acquireFileLock } from "./file-lock.js";
import { ifExists, retryTransient } from "./file-system.js";
import { projectFiles } from "./project-files.js";
import { fail, ok, parseJson, type Result } from "./result.js";
import { stateSchema, type State } from "./state-schema.js";

const STATE_FILE = ".kydrix/state.json";

/** Proof that the caller may change the project. Release it when the command ends. */
export type ProjectLock = {
  readonly writeState: (state: State) => Promise<void>;
  readonly release: () => Promise<void>;
};

/** Reads and checks .kydrix/state.json. It never needs the lock, because writes are atomic. */
export async function readState(projectDir: string): Promise<Result<State>> {
  const path = projectFiles(projectDir).state;
  const text = await ifExists(retryTransient(() => readFile(path, "utf8")));
  if (text === undefined) {
    return fail({
      code: "STATE_NOT_FOUND",
      file: STATE_FILE,
      message: "This folder is not a Kydrix project: the state file is missing.",
      hint: "Move to the project folder, or create a project with `kydrix init`.",
    });
  }
  const parsed = parseJson(text, stateSchema);
  if (parsed.ok) return ok(parsed.value);
  return fail({
    code: "STATE_INVALID",
    file: STATE_FILE,
    message: `The state file is not valid: ${parsed.reason}.`,
    hint: "Only the CLI writes this file. Restore the last valid version from git.",
  });
}

async function writeState(path: string, state: State): Promise<void> {
  const text = `${JSON.stringify(stateSchema.parse(state), null, 2)}\n`;
  const temporary = `${path}.tmp`;
  try {
    await writeFile(temporary, text, { flush: true });
    await retryTransient(() => rename(temporary, path));
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}

/** Reserves the project for one command. Fails at once if another command is running. */
export async function lockProject(projectDir: string): Promise<Result<ProjectLock>> {
  const files = projectFiles(projectDir);
  await mkdir(files.directory, { recursive: true });
  const lock = await acquireFileLock(files.lock, 0);
  if (lock === undefined) {
    return fail({
      code: "STATE_LOCKED",
      file: ".kydrix/lock",
      message: "Another Kydrix command is working on this project.",
      hint: "Wait for it to finish, then try again.",
    });
  }
  return ok({ writeState: (state) => writeState(files.state, state), release: lock.release });
}
