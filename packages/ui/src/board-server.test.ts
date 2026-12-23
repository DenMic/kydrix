import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { BoardMessage, CommandOutcome } from "./board.js";
import { startBoardServer, type BoardServer } from "./board-server.js";

const TOKEN = "secret";
let dir: string;
let server: BoardServer;
let origin: string;
let project: string;
let hasError: boolean;
let commands: (readonly string[])[];

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "kydrix-ui-"));
  await mkdir(join(dir, ".kydrix", "report"), { recursive: true });
  await writeFile(join(dir, ".kydrix", "state.json"), "{}");
  await writeFile(join(dir, ".kydrix", "report", "T-CONT-01.png"), "image");
  project = "first";
  hasError = false;
  commands = [];
  const runCommand = (args: readonly string[]): Promise<CommandOutcome> => {
    commands.push(args);
    return Promise.resolve({ isGreen: true, problems: [] });
  };
  const readBoard = (): Promise<BoardMessage> => {
    if (hasError) return Promise.reject(new Error("The disk is full"));
    const nothing = { phases: [], requirements: [], history: [], damagedLines: 0 };
    return Promise.resolve({ kind: "board", board: { project, ...nothing } });
  };
  server = await startBoardServer({ dir, token: TOKEN, readBoard, runCommand });
  origin = new URL(server.url).origin;
});
afterEach(async () => {
  await server.close();
  await rm(dir, { recursive: true, force: true, maxRetries: 10 });
});

const status = async (path: string): Promise<number> => (await fetch(origin + path)).status;

/** fetch() cleans the path before sending it, and an attacker would not. */
const rawStatus = (path: string): Promise<number | undefined> =>
  new Promise((resolve, reject) => {
    request(origin, { path }, (response) => {
      response.resume();
      resolve(response.statusCode);
    })
      .once("error", reject)
      .end();
  });

/** The messages of the stream, one at each call. */
async function openStream(): Promise<() => Promise<BoardMessage>> {
  const { body } = await fetch(`${origin}/project/board?token=${TOKEN}`);
  if (body === null) throw new Error("The stream is empty.");
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  return async () => {
    for (;;) {
      const { value = "" } = await reader.read();
      // The chat travels on the same stream, as another event.
      const message = value.split("\n\n").find((event) => event.startsWith("data: "));
      if (message !== undefined) return JSON.parse(message.slice(6)) as BoardMessage;
      if (value === "") throw new Error("The stream has ended.");
    }
  };
}

test("listens only on this computer, and keeps the token out of the requests", () => {
  expect(server.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/#secret$/);
});

test("the project needs the token", async () => {
  expect(await status("/project/board")).toBe(403);
  expect(await status("/project/board?token=wrong")).toBe(403);
  expect(await status("/project/screenshot?file=.kydrix/report/T-CONT-01.png")).toBe(403);
});

test("shows the screenshots of the report and no other file", async () => {
  const screenshot = (file: string): Promise<number> =>
    status(`/project/screenshot?token=${TOKEN}&file=${encodeURIComponent(file)}`);
  expect(await screenshot(".kydrix/report/T-CONT-01.png")).toBe(200);
  expect(await screenshot("../state.json")).toBe(404);
  await writeFile(join(dir, "private.png"), "image");
  expect(await screenshot("../../private.png")).toBe(404);
});

test("does not leave the folder of the page", async () => {
  expect(await rawStatus("/../../package.json")).toBe(404);
  expect(await rawStatus("/..%2f..%2fREADME.md")).toBe(404);
});

test("sends the board, and again when a file of the project changes", async () => {
  const next = await openStream();
  expect(await next()).toMatchObject({ kind: "board", board: { project: "first" } });
  project = "second";
  await writeFile(join(dir, ".kydrix", "state.json"), "{ }");
  expect(await next()).toMatchObject({ kind: "board", board: { project: "second" } });
});

test("an unexpected error reaches the page, which recovers by itself", async () => {
  hasError = true;
  const next = await openStream();
  expect(await next()).toMatchObject({ kind: "problem", problem: { message: "The disk is full" } });
  hasError = false;
  expect(await next()).toMatchObject({ kind: "board" });
});

test("the agent can ask for a permission and do nothing else", async () => {
  const ask = (authorization: string): Promise<Response> =>
    fetch(`${origin}/agent/permissions`, {
      method: "POST",
      headers: { authorization },
      body: "{}",
    });
  expect((await ask("")).status).toBe(403);
  // The token of the board belongs to the person.
  expect((await ask(`Bearer ${TOKEN}`)).status).toBe(403);
});

test("the chat needs the token, and refuses what it does not know", async () => {
  const send = (body: string, token = TOKEN): Promise<Response> =>
    fetch(`${origin}/project/chat?token=${token}`, { method: "POST", body });
  expect((await send('{"type":"stop"}', "wrong")).status).toBe(403);
  expect((await send('{"type":"unknown"}')).status).toBe(400);
  expect((await send("not JSON")).status).toBe(400);
  expect((await send('{"type":"answer","id":"none","isAllowed":true}')).status).toBe(409);
  expect((await send('{"type":"stop"}')).status).toBe(204);
});

test("runs only the commands of the board, and only with the token", async () => {
  const send = (body: string, token = TOKEN): Promise<Response> =>
    fetch(`${origin}/project/command?token=${token}`, { method: "POST", body });
  expect((await send('["verify"]', "wrong")).status).toBe(403);
  expect((await send('["init", "."]')).status).toBe(400);
  expect((await send("not JSON")).status).toBe(400);
  expect(await status(`/project/command?token=${TOKEN}`)).toBe(405);
  expect(commands).toEqual([]);
  const response = await send('["confirm", "REQ-CONT-01"]');
  expect(await response.json()).toEqual({ isGreen: true, problems: [] });
  expect(commands).toEqual([["confirm", "REQ-CONT-01"]]);
});
