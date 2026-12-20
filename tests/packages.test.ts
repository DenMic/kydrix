import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

type Manifest = {
  readonly name: string;
  readonly version: string;
  readonly dependencies?: Readonly<Record<string, string>>;
};

type TsConfig = { readonly references?: readonly { readonly path: string }[] };

const PACKAGES_DIR = new URL("../packages/", import.meta.url);

/** Internal packages each package may depend on. See docs/architecture.md. */
const ALLOWED_DEPENDENCIES: Readonly<Record<string, readonly string[]>> = {
  core: [],
  tdl: ["core"],
  data: ["core"],
  "vite-plugin": ["core"],
  react: ["core"],
  ui: ["core"],
  "agent-kit": ["core"],
  runner: ["core", "tdl", "data"],
  cli: ["core", "tdl", "data", "vite-plugin", "react", "ui", "agent-kit", "runner"],
  kydrix: ["core", "tdl", "data", "vite-plugin", "react", "ui", "agent-kit", "runner", "cli"],
};

const folders = readdirSync(PACKAGES_DIR);

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(new URL(path, PACKAGES_DIR), "utf8"));
}

function internalDependencies(folder: string): string[] {
  const { dependencies = {} } = readJson(`${folder}/package.json`) as Manifest;
  return Object.keys(dependencies)
    .filter((name) => name.startsWith("@kydrix/") || name === "kydrix")
    .map((name) => name.replace("@kydrix/", ""));
}

test("the monorepo contains exactly the planned packages", () => {
  expect(folders.toSorted()).toEqual(Object.keys(ALLOWED_DEPENDENCIES).toSorted());
});

test("all packages share one version", () => {
  const versions = folders.map(
    (folder) => (readJson(`${folder}/package.json`) as Manifest).version,
  );
  expect(new Set(versions).size).toBe(1);
});

describe.each(folders)("package %s", (folder) => {
  test("only depends on the packages it is allowed to use", () => {
    const allowed = ALLOWED_DEPENDENCIES[folder] ?? [];
    expect(internalDependencies(folder).filter((name) => !allowed.includes(name))).toEqual([]);
  });

  test("references in TypeScript the same packages it depends on", () => {
    const { references = [] } = readJson(`${folder}/tsconfig.json`) as TsConfig;
    const referenced = references.map(({ path }) => path.replace("../", ""));
    expect(referenced.toSorted()).toEqual(internalDependencies(folder).toSorted());
  });
});
