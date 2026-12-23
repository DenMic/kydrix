import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { fail, ok, type Result } from "@kydrix/core";

export type InitTarget = {
  readonly kind: "new" | "existing";
  readonly dir: string;
  readonly name: string;
};

const NAME = /^[a-z0-9][a-z0-9-]*$/;
/** A new folder can already have these: Claude Code writes .claude/ when a permission is saved. */
const ALLOWED = [".git", ".claude"];

async function usesReactRouter(dir: string): Promise<boolean> {
  const path = join(dir, "package.json");
  if (!existsSync(path)) return false;
  const manifest = JSON.parse(await readFile(path, "utf8")) as {
    readonly dependencies?: object;
    readonly devDependencies?: object;
  };
  return "@react-router/dev" in { ...manifest.dependencies, ...manifest.devDependencies };
}

/** Decides where init works: a new folder, or a React Router project that already exists. */
export async function findInitTarget(cwd: string, argument: string): Promise<Result<InitTarget>> {
  if (argument !== "." && !NAME.test(argument)) {
    return fail({
      code: "USAGE_INVALID",
      file: argument || "kydrix",
      message:
        argument === ""
          ? "The name of the project is missing."
          : `"${argument}" cannot be used as a project name.`,
      hint: "Use lowercase letters, digits and hyphens, for example `kydrix init my-site`.",
    });
  }
  const dir = resolve(cwd, argument);
  const name = basename(dir);
  if (existsSync(join(dir, ".kydrix", "state.json"))) {
    return fail({
      code: "INIT_ALREADY_DONE",
      file: argument,
      message: "This folder is already a Kydrix project.",
      hint: "Run `kydrix status` in the folder to see what to do next.",
    });
  }
  if (await usesReactRouter(dir)) return ok({ kind: "existing", dir, name });
  const isFree = !existsSync(dir) || (await readdir(dir)).every((entry) => ALLOWED.includes(entry));
  if (isFree && NAME.test(name)) return ok({ kind: "new", dir, name });
  return fail({
    code: "INIT_TARGET_NOT_EMPTY",
    file: argument,
    message: "The folder is not empty and is not a React Router project in framework mode.",
    hint: "Choose a new name, for example `kydrix init my-site`.",
  });
}
