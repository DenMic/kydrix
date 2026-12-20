import { open, readFile, stat, unlink } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { hasCode, ifExists, retryTransient } from "./file-system.js";

const POLL_MS = 5;
/** A lock without a readable owner is being written right now, unless it is older than this. */
const UNREADABLE_LOCK_MAX_AGE_MS = 5000;

export type FileLock = { readonly release: () => Promise<void> };

async function createLock(path: string): Promise<boolean> {
  try {
    const file = await open(path, "wx");
    try {
      await file.writeFile(String(process.pid));
    } finally {
      await file.close();
    }
    return true;
  } catch (error) {
    // Windows answers EPERM while a lock that was just released is still being deleted.
    if (hasCode(error, "EEXIST") || (process.platform === "win32" && hasCode(error, "EPERM"))) {
      return false;
    }
    throw error;
  }
}

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return hasCode(error, "EPERM");
  }
}

async function isAbandoned(path: string): Promise<boolean> {
  const owner = await ifExists(retryTransient(() => readFile(path, "utf8")));
  if (owner === undefined) return false;
  if (/^\d+$/.test(owner)) return !isRunning(Number(owner));
  const info = await ifExists(stat(path));
  return info !== undefined && Date.now() - info.mtimeMs > UNREADABLE_LOCK_MAX_AGE_MS;
}

/**
 * Deletes the lock of a dead process. Cleaners take turns through a second lock, so none of them
 * can delete the new lock of a process that has just replaced the dead one.
 */
async function removeAbandoned(path: string): Promise<void> {
  const cleaning = `${path}.cleaning`;
  if (!(await createLock(cleaning))) {
    const info = await ifExists(stat(cleaning));
    const isOld = info !== undefined && Date.now() - info.mtimeMs > UNREADABLE_LOCK_MAX_AGE_MS;
    if (isOld) await ifExists(retryTransient(() => unlink(cleaning)));
    return;
  }
  try {
    if (await isAbandoned(path)) await ifExists(retryTransient(() => unlink(path)));
  } finally {
    await ifExists(retryTransient(() => unlink(cleaning)));
  }
}

/** Takes an exclusive lock between processes, or returns undefined if it stays busy for waitMs. */
export async function acquireFileLock(path: string, waitMs: number): Promise<FileLock | undefined> {
  const deadline = Date.now() + waitMs;
  for (;;) {
    if (await createLock(path)) return { release: () => retryTransient(() => unlink(path)) };
    if (await isAbandoned(path)) {
      await removeAbandoned(path);
      if (await createLock(path)) return { release: () => retryTransient(() => unlink(path)) };
    }
    if (Date.now() >= deadline) return undefined;
    await delay(POLL_MS);
  }
}
