import { relative, resolve } from "node:path";
import type { Problem } from "@kydrix/core";
import type { Plugin, ViteDevServer } from "vite";
import { checkApp } from "./check-app.js";
import { isPageFile, writeRoutes } from "./routes.js";

/**
 * Named here so Vite prepares them before the first page. When it finds them later it reloads the
 * page, and on a slow computer that page can stay without JavaScript.
 */
const BROWSER_LIBRARIES = ["zod", "kydrix/react", "kydrix/data"] as const;

const describeProblem = ({ code, file, line, message, hint }: Problem): string =>
  `${code}  ${file}${line === undefined ? "" : `:${String(line)}`}\n  ${message}\n  ${hint}`;

const toProjectFile = (root: string, path: string): string =>
  relative(root, path.split("?")[0] ?? path).replaceAll("\\", "/");

function toError(problems: readonly Problem[]): Error {
  const error = new Error(
    `Kydrix found errors.\n\n${problems.map(describeProblem).join("\n\n")}\n`,
  );
  // The stack would show the plugin, not the file to correct.
  error.stack = error.message;
  return error;
}

async function updateRoutes(projectDir: string): Promise<void> {
  const written = await writeRoutes(projectDir);
  if (!written.ok) throw toError([written.problem]);
}

/** Without its parent the server would keep running with nobody able to stop it. */
function stopWithParent(): void {
  if (process.send !== undefined) process.once("disconnect", () => process.exit());
}

/** Tells `kydrix dev` the address of the server, when it is the parent of this process. */
function announce({ httpServer, config }: ViteDevServer): void {
  httpServer?.once("listening", () => {
    const address = httpServer.address();
    if (address === null || typeof address === "string") return;
    const scheme = config.server.https === undefined ? "http" : "https";
    process.send?.({
      type: "server.started",
      url: `${scheme}://localhost:${String(address.port)}${config.base}`,
    });
  });
}

/** Keeps routes and errors up to date while the files change. */
function watchProject(server: ViteDevServer, root: string): void {
  server.watcher.on("all", (event, path) => {
    const file = toProjectFile(root, path);
    if ((event === "add" || event === "unlink") && isPageFile(file)) {
      updateRoutes(root).catch((error: unknown) => {
        server.config.logger.error(String(error));
      });
    }
    if (!file.startsWith("docs/")) return;
    // A module that was wrong can now be right, and the other way round.
    server.moduleGraph.invalidateAll();
    server.ws.send({ type: "full-reload" });
  });
}

/** Generates app/routes.ts and checks the app against the lexicon and the requirements. */
export function kydrix(): Plugin {
  let root = process.cwd();
  let isBuild = false;
  let buildCheck: Promise<readonly Problem[]> | undefined;

  return {
    name: "kydrix",
    // Before React Router, which reads app/routes.ts.
    enforce: "pre",
    async config({ root: configured }) {
      root = resolve(configured ?? process.cwd());
      await updateRoutes(root);
      return { optimizeDeps: { include: [...BROWSER_LIBRARIES] } };
    },
    configResolved({ command }) {
      isBuild = command === "build";
    },
    // Not in configResolved, which also runs when React Router only generates types.
    async buildStart() {
      if (!isBuild) return;
      // The browser and the server are built separately, but the source is the same.
      buildCheck ??= checkApp(root);
      const problems = await buildCheck;
      if (problems.length > 0) throw toError(problems);
    },
    configureServer(server) {
      announce(server);
      stopWithParent();
      watchProject(server, root);
    },
    // In development each file is checked when the browser asks for it, so one wrong page does not
    // stop the others.
    async transform(_, id) {
      const file = toProjectFile(root, id);
      if (isBuild || !/^app\/.+\.tsx?$/.test(file)) return;
      const problems = (await checkApp(root)).filter((problem) => problem.file === file);
      if (problems.length > 0) throw toError(problems);
    },
  };
}
