import { spawn, type ChildProcess } from "node:child_process";
import { createInterface } from "node:readline";
import type { AgentUpdate } from "./read-agent-line.js";
import { readAgentLine } from "./read-agent-line.js";
import type { Program } from "./find-claude.js";
import { ASK_TOOL, SERVER_NAME } from "./permission-server.js";

const MAX_ERROR = 1000;
const STOP_MS = 5000;

export type AgentRun = {
  /** Ends when the agent has finished, with what it wrote on its error output. */
  readonly finished: Promise<{ readonly exitCode: number | undefined; readonly stderr: string }>;
  readonly stop: () => void;
};

export type AgentOptions = {
  readonly program: Program;
  readonly dir: string;
  readonly prompt: string;
  readonly canEdit: boolean;
  /** The conversation to go on with. */
  readonly session: string | undefined;
  /** Where the agent asks for the permissions, and what it must show there. */
  readonly permissions: { readonly url: string; readonly token: string };
  readonly onUpdate: (update: AgentUpdate) => void;
};

function agentArguments({ canEdit, session, permissions }: AgentOptions): readonly string[] {
  const { url, token } = permissions;
  const server = { type: "http", url, headers: { Authorization: `Bearer ${token}` } };
  return [
    "--print",
    "--verbose",
    "--include-partial-messages",
    ...["--output-format", "stream-json"],
    ...["--mcp-config", JSON.stringify({ mcpServers: { [SERVER_NAME]: server } })],
    ...["--permission-prompt-tool", `mcp__${SERVER_NAME}__${ASK_TOOL}`],
    // The agent asks its questions in the chat, as text.
    ...["--disallowedTools", "AskUserQuestion"],
    ...(canEdit ? ["--permission-mode", "acceptEdits"] : []),
    ...(session === undefined ? [] : ["--resume", session]),
  ];
}

/** Stops the agent and what it started. Its conversation can go on later. */
function stopProcess(child: ChildProcess): void {
  if (child.pid === undefined || child.exitCode !== null) return;
  if (process.platform === "win32") {
    const args = ["/pid", String(child.pid), "/t", "/f"];
    // Without taskkill only the agent is stopped.
    spawn("taskkill", args, { stdio: "ignore", windowsHide: true }).once("error", () => {
      child.kill();
    });
    return;
  }
  child.kill("SIGINT");
  const timer = setTimeout(() => child.kill("SIGKILL"), STOP_MS);
  child.once("close", () => {
    clearTimeout(timer);
  });
}

/** Sends one message to Claude Code, as a person does with `claude -p` in the terminal. */
export function runAgent(options: AgentOptions): AgentRun {
  const { program, dir, prompt, onUpdate } = options;
  const child = spawn(program.file, [...program.args, ...agentArguments(options)], {
    cwd: dir,
    // A person can take all the time they need to answer.
    env: { ...process.env, CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT: "0" },
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
  });
  let stderr = "";
  child.stderr.setEncoding("utf8").on("data", (piece: string) => {
    stderr = (stderr + piece).slice(-MAX_ERROR);
  });
  createInterface({ input: child.stdout }).on("line", (line) => {
    readAgentLine(line).forEach(onUpdate);
  });
  // The process can end before it reads the message: `finished` says why.
  child.stdin.on("error", () => undefined);
  child.stdin.end(prompt);
  const finished = new Promise<{ exitCode: number | undefined; stderr: string }>((resolve) => {
    child.once("error", (error) => {
      resolve({ exitCode: undefined, stderr: error.message });
    });
    child.once("close", (exitCode) => {
      resolve({ exitCode: exitCode ?? undefined, stderr: stderr.trim() });
    });
  });
  return {
    finished,
    stop: () => {
      stopProcess(child);
    },
  };
}
