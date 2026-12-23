import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import { text } from "node:stream/consumers";
import { fileURLToPath } from "node:url";
import { ifExists, projectFiles } from "@kydrix/core";
import { AgentChat } from "./agent/agent-chat.js";
import { chatRequestSchema } from "./agent/chat.js";
import { answerPermission } from "./agent/permission-server.js";
import { isBoardCommand } from "./board-command.js";
import type { CommandOutcome } from "./board.js";
import { BoardStream, type BoardSource } from "./board-stream.js";

/** The page, built by Vite. */
const APP_DIR = fileURLToPath(new URL("../dist/app/", import.meta.url));
const HOST = "127.0.0.1";
const PERMISSION_PATH = "/agent/permissions";

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

const HEADERS = {
  "content-security-policy": "default-src 'self'; frame-ancestors 'none'",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
} as const;

export type BoardServerOptions = BoardSource & {
  /** Only the page opened by the command knows it, so other sites cannot read the project. */
  readonly token: string;
  /** Runs one of the commands the board is allowed to start. */
  readonly runCommand: (args: readonly string[]) => Promise<CommandOutcome>;
  /** Undefined takes any free port. */
  readonly port?: number;
};

export type BoardServer = { readonly url: string; readonly close: () => Promise<void> };

async function sendFile(response: ServerResponse, root: string, name: string): Promise<void> {
  const path = normalize(join(root, name));
  const type = CONTENT_TYPES[extname(path)];
  const isInside = path.startsWith(root.endsWith(sep) ? root : root + sep);
  const content = isInside && type !== undefined ? await ifExists(readFile(path)) : undefined;
  if (content === undefined || type === undefined) {
    response.writeHead(404, HEADERS).end("Not found");
    return;
  }
  response.writeHead(200, { ...HEADERS, "content-type": type, "cache-control": "no-cache" });
  response.end(content);
}

/** Undefined when the body is not JSON. */
async function readJson(request: IncomingMessage): Promise<unknown> {
  try {
    return JSON.parse(await text(request));
  } catch {
    return undefined;
  }
}

type Parts = BoardServerOptions & {
  readonly stream: BoardStream;
  readonly chat: AgentChat;
  /** Only for the agent: with it, it can ask for a permission and nothing else. */
  readonly agentToken: string;
};

type Answer = (
  request: IncomingMessage,
  response: ServerResponse,
  parts: Parts,
) => void | Promise<void>;

const answerCommand: Answer = async (request, response, { runCommand }) => {
  const args = await readJson(request);
  if (!isBoardCommand(args)) {
    response.writeHead(400, HEADERS).end("The board cannot run this command.");
    return;
  }
  response.writeHead(200, { ...HEADERS, "content-type": "application/json" });
  // The tests can take minutes, and a browser gives up on a request without any answer.
  response.flushHeaders();
  response.end(JSON.stringify(await runCommand(args)));
};

const answerChat: Answer = async (request, response, { chat }) => {
  const parsed = chatRequestSchema.safeParse(await readJson(request));
  if (!parsed.success) response.writeHead(400, HEADERS).end("The chat cannot read this message.");
  else if (chat.handle(parsed.data)) response.writeHead(204, HEADERS).end();
  else response.writeHead(409, HEADERS).end("The agent cannot do it now.");
};

const answerScreenshot: Answer = async ({ url = "" }, response, { dir }) => {
  const file = new URL(url, `http://${HOST}`).searchParams.get("file") ?? "";
  const name = file.replace(/^\.kydrix\/report\//, "");
  await sendFile(response, projectFiles(dir).report, name.endsWith(".png") ? name : "");
};

/** What needs the token of the board. */
const PROJECT: Readonly<Record<string, { readonly method: string; readonly answer: Answer }>> = {
  "/project/board": {
    method: "GET",
    answer: (_request, response, { stream }) => {
      stream.add(response);
    },
  },
  "/project/screenshot": { method: "GET", answer: answerScreenshot },
  "/project/command": { method: "POST", answer: answerCommand },
  "/project/chat": { method: "POST", answer: answerChat },
};

const answer: Answer = async (request, response, parts) => {
  const { method, url = "/", headers } = request;
  const { pathname, searchParams } = new URL(url, `http://${HOST}`);
  const isAgent = pathname === PERMISSION_PATH;
  const route = PROJECT[pathname];
  if (isAgent && headers.authorization === `Bearer ${parts.agentToken}`) {
    await answerPermission(request, response, parts.chat.ask);
  } else if (!isAgent && method !== (route?.method ?? "GET")) {
    response.writeHead(405, HEADERS).end("Method not allowed");
  } else if (!isAgent && !pathname.startsWith("/project/")) {
    await sendFile(response, APP_DIR, pathname === "/" ? "index.html" : pathname);
  } else if (isAgent || searchParams.get("token") !== parts.token) {
    response.writeHead(403, HEADERS).end("Open the address printed by `kydrix ui`.");
  } else if (route === undefined) {
    response.writeHead(404, HEADERS).end("Not found");
  } else {
    await route.answer(request, response, parts);
  }
};

function listen(server: Server, port: number): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, HOST, () => {
      server.off("error", reject);
      const address = server.address();
      resolve(typeof address === "object" && address !== null ? address.port : port);
    });
  });
}

/** Serves the board to the browser of this computer only. Only `runCommand` changes the project. */
export async function startBoardServer(options: BoardServerOptions): Promise<BoardServer> {
  const stream = new BoardStream(options);
  const agentToken = randomBytes(16).toString("hex");
  let origin = "";
  const chat = await AgentChat.open({
    dir: options.dir,
    permissions: () => ({ url: origin + PERMISSION_PATH, token: agentToken }),
    onChange: (changed) => {
      stream.sendChat(changed);
    },
  });
  stream.sendChat(chat.chat);
  const server = createServer((request, response) => {
    Promise.resolve(answer(request, response, { ...options, stream, chat, agentToken })).catch(
      () => {
        if (!response.headersSent) response.writeHead(500, HEADERS);
        response.end();
      },
    );
  });
  origin = `http://${HOST}:${String(await listen(server, options.port ?? 0))}`;
  return {
    // After the #, so the token never appears in a request or in a log.
    url: `${origin}/#${options.token}`,
    close: async () => {
      await chat.close();
      stream.close();
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}
