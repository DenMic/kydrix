import type { IncomingMessage, ServerResponse } from "node:http";
import { text } from "node:stream/consumers";
import { z } from "zod";

export const SERVER_NAME = "kydrix";
export const ASK_TOOL = "ask_person";

export type PermissionRequest = { readonly tool: string; readonly input: unknown };

/** Asks the person. The signal ends the question when nobody waits for the answer any more. */
export type AskPerson = (request: PermissionRequest, signal: AbortSignal) => Promise<boolean>;

const requestSchema = z.object({
  id: z.union([z.string(), z.number()]).optional(),
  method: z.string(),
  params: z.unknown().optional(),
});
const initializeSchema = z.object({ protocolVersion: z.string() });
const callSchema = z.object({
  name: z.literal(ASK_TOOL),
  arguments: z.object({ tool_name: z.string(), input: z.unknown() }),
});

const TOOL = {
  name: ASK_TOOL,
  description: "Asks the person at the Kydrix board to allow an action.",
  inputSchema: {
    type: "object",
    properties: { tool_name: { type: "string" }, input: { type: "object" } },
    required: ["tool_name", "input"],
  },
};

const METHOD_NOT_FOUND = -32_601;
const KEEP_ALIVE_MS = 15_000;

/**
 * Claude Code gives up on a server that does not start to answer within a minute, and a person can
 * take longer. So the answer starts at once, as a stream, and its content comes with their choice.
 */
async function stream(response: ServerResponse, content: () => Promise<string>): Promise<void> {
  response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" });
  response.flushHeaders();
  const timer = setInterval(() => {
    response.write(": waiting for the person\n\n");
  }, KEEP_ALIVE_MS);
  try {
    response.end(`event: message\ndata: ${await content()}\n\n`);
  } finally {
    clearInterval(timer);
  }
}

async function callTool(params: unknown, ask: AskPerson, signal: AbortSignal): Promise<object> {
  const { tool_name: tool, input } = callSchema.parse(params).arguments;
  const answer = (await ask({ tool, input }, signal))
    ? { behavior: "allow", updatedInput: input }
    : { behavior: "deny", message: "The person said no. Ask them what to do instead." };
  return { content: [{ type: "text", text: JSON.stringify(answer) }] };
}

/** Undefined for a method this server does not have. */
async function handle(
  { method, params }: z.infer<typeof requestSchema>,
  ask: AskPerson,
  signal: AbortSignal,
): Promise<object | undefined> {
  switch (method) {
    case "initialize": {
      const { protocolVersion } = initializeSchema.parse(params);
      const serverInfo = { name: SERVER_NAME, version: "1" };
      return { protocolVersion, capabilities: { tools: {} }, serverInfo };
    }
    case "ping":
      return {};
    case "tools/list":
      return { tools: [TOOL] };
    case "tools/call":
      return callTool(params, ask, signal);
    default:
      return undefined;
  }
}

/**
 * The smallest MCP server that Claude Code needs to ask for a permission. It only passes the
 * question to the person, so the agent gains nothing by calling it by itself.
 */
export async function answerPermission(
  request: IncomingMessage,
  response: ServerResponse,
  ask: AskPerson,
): Promise<void> {
  if (request.method !== "POST") {
    response.writeHead(405).end();
    return;
  }
  const message = requestSchema.parse(JSON.parse(await text(request)));
  const { id } = message;
  if (id === undefined) {
    response.writeHead(202).end();
    return;
  }
  const gone = new AbortController();
  response.once("close", () => {
    gone.abort();
  });
  const reply = async (): Promise<string> => {
    const result = await handle(message, ask, gone.signal);
    const error = { code: METHOD_NOT_FOUND, message: "Method not found" };
    return JSON.stringify({
      jsonrpc: "2.0",
      id,
      ...(result === undefined ? { error } : { result }),
    });
  };
  if (message.method === "tools/call") {
    await stream(response, reply);
    return;
  }
  const content = await reply();
  response.writeHead(200, { "content-type": "application/json" }).end(content);
}
