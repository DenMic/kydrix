import { mkdir } from "node:fs/promises";
import {
  appendEvent,
  configSchema,
  lockProject,
  STATE_VERSION,
  type EventInput,
  type State,
} from "@kydrix/core";
import { EXIT, stopped, type Command, type CommandContext } from "../command.js";
import { copyTemplate } from "../copy-template.js";
import { findInitTarget, type InitTarget } from "../init-target.js";
import { CLI_VERSION } from "../version.js";

const EMPTY_STATE: State = { version: STATE_VERSION, phase: 1, requirements: {} };

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

function eventWriter({ now, newRunId }: CommandContext, dir: string) {
  const run = newRunId();
  return async (event: DistributiveOmit<EventInput, "run" | "source">): Promise<void> => {
    const written = await appendEvent(dir, { ...event, run, source: "cli" }, { now });
    if (!written.ok) throw new Error(written.problem.message);
  };
}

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
  run: async (context, { args: [argument = ""], options }) => {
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
    const lock = await lockProject(dir);
    if (!lock.ok) return stopped(EXIT.busy, lock.problem);
    try {
      const start = context.now().getTime();
      const writeEvent = eventWriter(context, dir);
      await writeEvent({ type: "command.start", data: { command: "init", args: [argument] } });
      const skipped = await copyFiles(target.value, language.data);
      await lock.value.writeState(EMPTY_STATE);
      await writeEvent({ type: "project.created", data: { name } });
      const durationMs = context.now().getTime() - start;
      await writeEvent({ type: "command.end", data: { command: "init", exitCode: 0, durationMs } });
      const lines = report(target.value, argument, skipped);
      return { exitCode: EXIT.ok, lines, state: EMPTY_STATE };
    } finally {
      await lock.value.release();
    }
  },
};
