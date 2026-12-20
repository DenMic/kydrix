import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { openSqlite, type DbAdapter } from "@kydrix/data";
import { APP_NOT_STARTED } from "./messages.js";
import type { RunSettings } from "./plan.js";

const HOST = "127.0.0.1";
const START_TIMEOUT_MS = 20_000;
const POLL_MS = 50;

/** The app of one worker, with a database that no other worker uses. */
export type AppServer = {
  readonly origin: string;
  readonly database: DbAdapter;
  readonly stop: () => Promise<void>;
};

async function freePort(): Promise<string> {
  const server = createServer().listen(0, HOST);
  await once(server, "listening");
  const address = server.address();
  server.close();
  await once(server, "close");
  if (address === null || typeof address === "string") throw new Error("No free port.");
  return String(address.port);
}

/** Any answer is enough, also an error page: the tests decide whether the pages are right. */
async function isAnswering(origin: string): Promise<boolean> {
  try {
    await fetch(origin, { redirect: "manual" });
    return true;
  } catch {
    // Nothing listens yet: the caller tries again until its time is over.
    return false;
  }
}

function startServer({ projectDir, serverBin }: RunSettings, env: Record<string, string>) {
  const child = spawn(process.execPath, [serverBin, "./build/server/index.js"], {
    cwd: projectDir,
    env: { ...process.env, NODE_ENV: "production", HOST, ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const chunks: string[] = [];
  const read = (chunk: Buffer): void => {
    chunks.push(chunk.toString());
  };
  child.stdout.on("data", read);
  child.stderr.on("data", read);
  const closed = once(child, "close");
  const stop = async (): Promise<void> => {
    child.kill();
    await closed;
  };
  const hasStopped = (): boolean => child.exitCode !== null;
  return { stop, hasStopped, output: () => chunks.join("").trim() };
}

/** Starts the production server of React Router on the build of the project. */
export async function startApp(settings: RunSettings, worker: string): Promise<AppServer> {
  const port = await freePort();
  const databasePath = join(settings.databaseDir, `test-${worker}.sqlite`);
  const server = startServer(settings, { PORT: port, KYDRIX_DB: databasePath });
  const origin = `http://${HOST}:${port}`;
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (!(await isAnswering(origin))) {
    if (server.hasStopped() || Date.now() > deadline) {
      await server.stop();
      throw new Error(`${APP_NOT_STARTED}\n${server.output()}`);
    }
    await delay(POLL_MS);
  }
  const database = openSqlite(databasePath);
  const stop = async (): Promise<void> => {
    await database.close();
    await server.stop();
  };
  return { origin, database, stop };
}
