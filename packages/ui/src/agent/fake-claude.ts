import { chmod, mkdir, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * Speaks as `claude -p --output-format stream-json` does, without a model behind. What it does
 * depends on a word of the message: confirm, wait, fail, crash, or else it says what it received.
 */
const PROGRAM = String.raw`#!/usr/bin/env node
import { randomUUID } from "node:crypto";
import { text } from "node:stream/consumers";

const args = process.argv.slice(2);
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const session_id = option("--resume") ?? randomUUID();
const write = (line) => process.stdout.write(JSON.stringify({ ...line, session_id }) + "\n");
const say = (message) => {
  for (const piece of message.split(/(?<= )/)) {
    const delta = { type: "text_delta", text: piece };
    write({ type: "stream_event", event: { type: "content_block_delta", index: 0, delta } });
  }
  write({ type: "assistant", message: { content: [{ type: "text", text: message }] } });
};
const end = (result, is_error = false) => write({ type: "result", is_error, result });

async function useTool(id, command) {
  const { url, headers } = Object.values(JSON.parse(option("--mcp-config")).mcpServers)[0];
  const input = { command };
  const tool = { type: "tool_use", id, name: "Bash", input };
  write({ type: "assistant", message: { content: [tool] } });
  const [, , name] = option("--permission-prompt-tool").split("__");
  const params = { name, arguments: { tool_name: "Bash", input, tool_use_id: id } };
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params });
  const response = await fetch(url, { method: "POST", headers, body });
  const [, answer] = /^data: (.*)$/m.exec(await response.text());
  const { behavior } = JSON.parse(JSON.parse(answer).result.content[0].text);
  const result = { type: "tool_result", tool_use_id: id, is_error: behavior !== "allow" };
  write({ type: "user", message: { content: [result] } });
  return behavior;
}

const prompt = await text(process.stdin);
if (prompt.startsWith("crash")) {
  console.error("It cannot start.");
  process.exit(1);
}
write({ type: "system", subtype: "init" });
if (prompt.startsWith("confirm")) {
  const behavior = await useTool(randomUUID(), "npx kydrix confirm REQ-CONT-01");
  say("The answer is " + behavior + ".");
  end("");
} else if (prompt.startsWith("wait")) {
  say("I wait.");
  setInterval(() => undefined, 1000);
} else if (prompt.startsWith("fail")) {
  say("Not logged in");
  end("Not logged in", true);
  process.exit(1);
} else {
  const mode = option("--permission-mode") ?? "default";
  say("The mode is **" + mode + "**. I received:\n\n" + prompt);
  end("");
}
`;

/** Puts a program that replaces Claude Code in a folder for the PATH, in the tests only. */
export async function installFakeClaude(folder: string): Promise<void> {
  const root = join(folder, "node_modules", "@anthropic-ai", "claude-code");
  await mkdir(root, { recursive: true });
  const manifest = { type: "module", bin: { claude: "cli.js" } };
  await writeFile(join(root, "package.json"), JSON.stringify(manifest));
  await writeFile(join(root, "cli.js"), PROGRAM);
  await chmod(join(root, "cli.js"), 0o755);
  // On Windows npm installs no link, and Kydrix looks for the program in the package.
  if (process.platform !== "win32") await symlink(join(root, "cli.js"), join(folder, "claude"));
}
