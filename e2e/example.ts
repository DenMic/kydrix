import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect } from "@playwright/test";

export const BIN = fileURLToPath(new URL("../packages/kydrix/dist/bin.js", import.meta.url));
const EXAMPLE = fileURLToPath(new URL("../examples/contacts", import.meta.url));
/** Inside the repository, where Vite can read the linked packages. Vite ignores test-results/. */
const COPIES = fileURLToPath(new URL("../.e2e", import.meta.url));
const NOT_COPIED = /[\\/](node_modules|build|\.react-router|db|events[^\\/]*\.log)$/;

export const removeCopy = (path: string): void => {
  rmSync(path, { recursive: true, force: true, maxRetries: 10 });
};

/** A copy with its own node_modules folder, so parallel tests do not share the cache of Vite. */
export function copyExample(): string {
  mkdirSync(COPIES, { recursive: true });
  const target = mkdtempSync(join(COPIES, "contacts-"));
  cpSync(EXAMPLE, target, { recursive: true, filter: (source) => !NOT_COPIED.test(source) });
  const modules = join(EXAMPLE, "node_modules");
  mkdirSync(join(target, "node_modules"));
  for (const name of readdirSync(modules).filter((entry) => !entry.startsWith("."))) {
    symlinkSync(join(modules, name), join(target, "node_modules", name), "junction");
  }
  return target;
}

export function replaceIn(path: string, from: string, to: string): void {
  const text = readFileSync(path, "utf8");
  expect(text).toContain(from);
  writeFileSync(path, text.replace(from, to));
}
