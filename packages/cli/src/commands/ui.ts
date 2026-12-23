import { createHash, randomBytes } from "node:crypto";
import { readState } from "@kydrix/core";
import { startBoardServer, type BoardServer } from "@kydrix/ui";
import { EXIT, stopped, type Command, type CommandResult } from "../command.js";
import { loadConfig } from "../load-config.js";
import { openPage } from "../open-page.js";
import { readBoard } from "../read-board.js";
import { runForBoard } from "../run-for-board.js";

const FIRST_PORT = 4820;
const PORTS = 180;

/** The same at every start, because the browser keeps the notes of a project by address. */
function usualPort(dir: string): number {
  return FIRST_PORT + (createHash("sha256").update(dir).digest().readUInt32BE() % PORTS);
}

/** Undefined when the text is not a port. */
function parsePort(text: string | boolean | undefined, dir: string): number | undefined {
  if (typeof text !== "string") return usualPort(dir);
  const port = Number(text);
  return /^\d+$/.test(text) && port <= 65_535 ? port : undefined;
}

function waitForStop(): Promise<void> {
  return new Promise((resolve) => {
    const stop = (): void => {
      process.off("SIGINT", stop);
      process.off("SIGTERM", stop);
      resolve();
    };
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
  });
}

function wrongPort(port: string, message: string): CommandResult {
  return stopped(EXIT.usage, {
    code: "USAGE_INVALID",
    file: "kydrix ui",
    message: `${message} (${port}).`,
    hint: "Choose another one, for example `kydrix ui --port 4900`.",
  });
}

const isPortTaken = (error: unknown): boolean =>
  error instanceof Error &&
  "code" in error &&
  ["EADDRINUSE", "EACCES"].includes(String(error.code));

/** Opens the board of the project. It takes no lock, so other commands can run. */
export const uiCommand: Command = {
  name: "ui",
  usage: "ui [--port <number>] [--no-open]",
  summary: "open the board of the project in the browser",
  options: { port: { type: "string" }, "no-open": { type: "boolean" } },
  maxArguments: 0,
  run: async ({ cwd, now, print }, { options }) => {
    const port = parsePort(options["port"], cwd);
    if (port === undefined) return wrongPort(String(options["port"]), "The port is not valid");
    const state = await readState(cwd);
    if (!state.ok) return stopped(EXIT.usage, state.problem);
    const config = await loadConfig(cwd);
    if (!config.ok) return stopped(EXIT.usage, config.problem);
    const stop = new AbortController();
    const start = (wanted: number): Promise<BoardServer> =>
      startBoardServer({
        dir: cwd,
        port: wanted,
        token: randomBytes(16).toString("hex"),
        readBoard: () => readBoard(cwd, config.value, now()),
        runCommand: (args) => runForBoard(cwd, args, stop.signal),
      });
    let server;
    try {
      server = await start(port);
    } catch (error) {
      if (!isPortTaken(error)) throw error;
      if (options["port"] !== undefined) return wrongPort(String(port), "The port is not free");
      // Another program has it, or a board of this project: any free port will do.
      server = await start(0);
    }
    print(`The board is at ${server.url}\nPress Ctrl+C to stop it.`);
    if (options["no-open"] !== true && options["json"] !== true) openPage(server.url);
    await waitForStop();
    stop.abort();
    await server.close();
    return { exitCode: EXIT.ok, lines: ["The board is closed."] };
  },
};
