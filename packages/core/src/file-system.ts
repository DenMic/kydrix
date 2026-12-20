import { setTimeout as delay } from "node:timers/promises";

const TRANSIENT_CODES = new Set(["EPERM", "EACCES", "EBUSY"]);
const RETRY_DELAY_MS = 10;
const MAX_RETRIES = 50;

/** True when the error comes from the file system with the given code. */
export function hasCode(error: unknown, code: string): boolean {
  return error instanceof Error && "code" in error && error.code === code;
}

function isTransient(error: unknown): boolean {
  return error instanceof Error && "code" in error && TRANSIENT_CODES.has(String(error.code));
}

/**
 * Windows refuses to rename or delete a file while another process has it open, usually for a few
 * milliseconds, so those errors are retried before being reported.
 */
export async function retryTransient<T>(operation: () => Promise<T>): Promise<T> {
  for (let retry = 0; retry < MAX_RETRIES; retry += 1) {
    try {
      return await operation();
    } catch (error) {
      if (!isTransient(error)) throw error;
      await delay(RETRY_DELAY_MS);
    }
  }
  return operation();
}

/** Resolves to undefined when the file does not exist. */
export async function ifExists<T>(operation: Promise<T>): Promise<T | undefined> {
  try {
    return await operation;
  } catch (error) {
    if (hasCode(error, "ENOENT")) return undefined;
    throw error;
  }
}
