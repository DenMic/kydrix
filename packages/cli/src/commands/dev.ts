import { readState } from "@kydrix/core";
import { z } from "zod";
import {
  EXIT,
  stopped,
  type Command,
  type CommandContext,
  type CommandResult,
} from "../command.js";
import { loadConfig } from "../load-config.js";
import { findReactRouter, startReactRouter, waitForExit } from "../react-router.js";
import { eventWriter } from "../record-command.js";

/** Sent by the Vite plugin, which is the one that knows the address. */
const startedSchema = z.object({ type: z.literal("server.started"), url: z.url() });

async function serve(
  context: CommandContext,
  bin: string,
  args: readonly string[],
): Promise<CommandResult> {
  const { cwd, now } = context;
  const start = now().getTime();
  const writeEvent = eventWriter(context, cwd);
  await writeEvent({ type: "command.start", data: { command: "dev", args: [...args] } });
  const child = startReactRouter({ bin, command: "dev", args, cwd, output: "terminal" });
  let lastEvent = Promise.resolve();
  child.on("message", (message) => {
    const { success, data } = startedSchema.safeParse(message);
    if (success) lastEvent = writeEvent({ type: "server.started", data: { url: data.url } });
  });
  // Ctrl+C reaches both processes: this one waits for the server, then closes the log.
  const ignore = (): void => undefined;
  process.on("SIGINT", ignore);
  const code = await waitForExit(child);
  process.off("SIGINT", ignore);
  await lastEvent;
  const exitCode = code === 0 || code === undefined ? EXIT.ok : EXIT.red;
  const data = { command: "dev", exitCode, durationMs: now().getTime() - start };
  await writeEvent({ type: "command.end", data });
  return { exitCode, lines: [exitCode === EXIT.ok ? "The server stopped." : "The server failed."] };
}

/** Starts the development server of React Router. It does not lock the project. */
export const devCommand: Command = {
  name: "dev",
  usage: "dev [--port <number>]",
  summary: "start the development server",
  options: { port: { type: "string" } },
  maxArguments: 0,
  run: async (context, { options: { port } }) => {
    const { cwd } = context;
    const state = await readState(cwd);
    if (!state.ok) return stopped(EXIT.usage, state.problem);
    const config = await loadConfig(cwd);
    if (!config.ok) return stopped(EXIT.usage, config.problem);
    const found = findReactRouter(cwd);
    if (!found.ok) return stopped(EXIT.usage, found.problem);
    const { writeRoutes } = await import("@kydrix/vite-plugin");
    const routes = await writeRoutes(cwd);
    if (!routes.ok) return stopped(EXIT.red, routes.problem);
    return serve(context, found.value, typeof port === "string" ? ["--port", port] : []);
  },
};
