import { mkdir } from "node:fs/promises";
import { configSchema, STATE_VERSION, type State } from "@kydrix/core";
import { EXIT, stopped, type Command } from "../command.js";
import { copyTemplate } from "../copy-template.js";
import { findInitTarget, type InitTarget } from "../init-target.js";
import { recordCommand } from "../record-command.js";
import { CLI_VERSION } from "../version.js";

const EMPTY_STATE: State = { version: STATE_VERSION, phase: 1, requirements: {} };

/** Copies the files. Kydrix adds its own folders to an existing project and touches nothing else. */
async function copyFiles({ kind, dir, name }: InitTarget, siteLanguage: string): Promise<string[]> {
  const values = { name, siteLanguage, version: CLI_VERSION };
  const skipped = await copyTemplate({ template: "workflow", targetDir: dir, values });
  if (kind === "new") await copyTemplate({ template: "app", targetDir: dir, values });
  return skipped;
}

function report(
  { kind, name }: InitTarget,
  argument: string,
  skipped: readonly string[],
): string[] {
  const title = kind === "new" ? `Created the project ${name}.` : `Added Kydrix to ${name}.`;
  const commands = [
    ...(argument === "." ? [] : [`  cd ${argument}`]),
    ...(kind === "new" ? ["  npm install"] : []),
    "  npx kydrix status",
  ];
  const kept =
    skipped.length === 0 ? [] : ["", `Already there, not changed: ${skipped.join(", ")}`];
  return [title, ...kept, "", "Now run:", ...commands];
}

/** Creates a project, or adds the Kydrix workflow to a React Router project. */
export const initCommand: Command = {
  name: "init",
  usage: "init <name> [--site-language <code>]",
  summary: "create a project, or use `init .` to add Kydrix to this one",
  options: { "site-language": { type: "string" } },
  maxArguments: 1,
  run: async (context, { args, options }) => {
    const [argument = ""] = args;
    const language = configSchema.shape.siteLanguage.safeParse(options["site-language"]);
    if (!language.success) {
      return stopped(EXIT.usage, {
        code: "USAGE_INVALID",
        file: "--site-language",
        message: "The site language is not valid.",
        hint: 'Use a language code such as "en", "it" or "pt-BR".',
      });
    }
    const target = await findInitTarget(context.cwd, argument);
    if (!target.ok) return stopped(EXIT.usage, target.problem);
    const { dir, name } = target.value;
    await mkdir(dir, { recursive: true });
    const { data: siteLanguage } = language;
    return recordCommand(context, { dir, command: "init", args }, async ({ lock, writeEvent }) => {
      const skipped = await copyFiles(target.value, siteLanguage);
      await lock.writeState(EMPTY_STATE);
      await writeEvent({ type: "project.created", data: { name } });
      const lines = report(target.value, argument, skipped);
      return { exitCode: EXIT.ok, lines, state: EMPTY_STATE };
    });
  },
};
