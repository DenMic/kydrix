import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { acquireFileLock } from "./file-lock.js";
import { ifExists, retryTransient } from "./file-system.js";
import {
  confirmationsSchema,
  NO_CONFIRMATIONS,
  type Confirmations,
} from "./confirmations-schema.js";
import { projectFiles } from "./project-files.js";
import { fail, ok, parseJson, type Result } from "./result.js";
import { stateSchema, type State } from "./state-schema.js";

const STATE_FILE = ".kydrix/state.json";

/** Proof that the caller may change the project. Release it when the command ends. */
export type ProjectLock = {
  readonly writeState: (state: State) => Promise<void>;
  readonly writeConfirmations: (confirmations: Confirmations) => Promise<void>;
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

/** Reads .kydrix/confirmations.json. A project without the file has no confirmations yet. */
export async function readConfirmations(projectDir: string): Promise<Result<Confirmations>> {
  const path = projectFiles(projectDir).confirmations;
  const text = await ifExists(retryTransient(() => readFile(path, "utf8")));
  if (text === undefined) return ok(NO_CONFIRMATIONS);
  const parsed = parseJson(text, confirmationsSchema);
  if (parsed.ok) return ok(parsed.value);
  return fail({
    code: "CONFIRMATIONS_INVALID",
    file: ".kydrix/confirmations.json",
    message: `The file of the confirmations is not valid: ${parsed.reason}.`,
    hint: "Only the CLI writes this file. Restore the last valid version from git.",
  });
}

/** Replaces the whole file at once, so readers never see half of it. */
async function writeJson(path: string, value: unknown): Promise<void> {
  const text = `${JSON.stringify(value, null, 2)}\n`;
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
  return ok({
    writeState: async (state) => writeJson(files.state, stateSchema.parse(state)),
    writeConfirmations: async (confirmations) =>
      writeJson(files.confirmations, confirmationsSchema.parse(confirmations)),
    release: lock.release,
  });
}
