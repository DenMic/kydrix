import { createServer, type Server } from "node:http";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { answerPermission, type PermissionRequest } from "./permission-server.js";

let server: Server;
let url: string;
let asked: PermissionRequest[];
/** Undefined while the person thinks. */
let choose: ((isAllowed: boolean) => void) | undefined;

beforeEach(async () => {
  asked = [];
  choose = undefined;
  server = createServer((request, response) => {
    void answerPermission(request, response, (permission) => {
      asked.push(permission);
      return new Promise((resolve) => {
        choose = resolve;
      });
    });
  });
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  url = `http://127.0.0.1:${typeof address === "object" ? String(address?.port) : ""}`;
});
afterEach(() => {
  server.closeAllConnections();
  server.close();
});

const send = (message: object): Promise<Response> =>
  fetch(url, { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", ...message }) });
const call = async (message: object): Promise<unknown> =>
  (await send({ id: 1, ...message })).json();

test("answers what Claude Code asks when it starts, in the same order", async () => {
  // Newer versions try this first, and go on with the usual start when it does not exist.
  expect(await call({ method: "server/discover", params: {} })).toMatchObject({
    error: { code: -32_601 },
  });
  const params = { protocolVersion: "2025-11-25" };
  expect(await call({ method: "initialize", params })).toMatchObject({
    result: { protocolVersion: "2025-11-25", capabilities: { tools: {} } },
  });
  expect((await send({ method: "notifications/initialized" })).status).toBe(202);
  expect((await fetch(url)).status).toBe(405);
  expect(await call({ method: "tools/list" })).toMatchObject({
    result: { tools: [{ name: "ask_person" }] },
  });
});

test("starts to answer at once, and ends when the person has chosen", async () => {
  const input = { command: "ls" };
  const params = { name: "ask_person", arguments: { tool_name: "Bash", input, tool_use_id: "1" } };
  // It resolves with the headers. Claude Code waits only a minute for them.
  const response = await send({ id: 1, method: "tools/call", params });
  expect(response.headers.get("content-type")).toBe("text/event-stream");
  await vi.waitFor(() => {
    expect(asked).toEqual([{ tool: "Bash", input }]);
  });
  choose?.(true);
  const [, data = ""] = /^data: (.*)$/m.exec(await response.text()) ?? [];
  const text = JSON.stringify({ behavior: "allow", updatedInput: input });
  expect(JSON.parse(data)).toEqual({
    jsonrpc: "2.0",
    id: 1,
    result: { content: [{ type: "text", text }] },
  });
});
