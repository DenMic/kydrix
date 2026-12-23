import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { ifExists, projectFiles } from "@kydrix/core";
import { BoardStream, type BoardSource } from "./board-stream.js";

/** The page, built by Vite. */
const APP_DIR = fileURLToPath(new URL("../dist/app/", import.meta.url));
const HOST = "127.0.0.1";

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

async function answer(
  { method, url = "/" }: IncomingMessage,
  response: ServerResponse,
  { dir, token, stream }: BoardServerOptions & { readonly stream: BoardStream },
): Promise<void> {
  const { pathname, searchParams } = new URL(url, `http://${HOST}`);
  if (method !== "GET") {
    response.writeHead(405, HEADERS).end("Method not allowed");
  } else if (!pathname.startsWith("/project/")) {
    await sendFile(response, APP_DIR, pathname === "/" ? "index.html" : pathname);
  } else if (searchParams.get("token") !== token) {
    response.writeHead(403, HEADERS).end("Open the address printed by `kydrix ui`.");
  } else if (pathname === "/project/board") {
    stream.add(response);
  } else {
    const isScreenshot = pathname === "/project/screenshot";
    const name = (searchParams.get("file") ?? "").replace(/^\.kydrix\/report\//, "");
    await sendFile(
      response,
      projectFiles(dir).report,
      isScreenshot && name.endsWith(".png") ? name : "",
    );
  }
}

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

/** Serves the board to the browser of this computer only. It never writes in the project. */
export async function startBoardServer(options: BoardServerOptions): Promise<BoardServer> {
  const stream = new BoardStream(options);
  const server = createServer((request, response) => {
    answer(request, response, { ...options, stream }).catch(() => {
      if (!response.headersSent) response.writeHead(500, HEADERS);
      response.end();
    });
  });
  const port = await listen(server, options.port ?? 0);
  return {
    // After the #, so the token never appears in a request or in a log.
    url: `http://${HOST}:${String(port)}/#${options.token}`,
    close: async () => {
      stream.close();
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}
