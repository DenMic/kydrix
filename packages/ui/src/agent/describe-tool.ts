import { isAbsolute, relative } from "node:path";
import { z } from "zod";

const MAX_DETAIL = 6000;

const inputSchema = z
  .object({
    file_path: z.string(),
    notebook_path: z.string(),
    command: z.string(),
    pattern: z.string(),
    skill: z.string(),
    subagent_type: z.string(),
    old_string: z.string(),
    new_string: z.string(),
    content: z.string(),
    url: z.string(),
    query: z.string(),
  })
  .partial();

export type ToolDescription = { readonly text: string; readonly detail: string };

function shorten(text: string): string {
  if (text.length <= MAX_DETAIL) return text;
  return `${text.slice(0, MAX_DETAIL)}\n… and ${String(text.length - MAX_DETAIL)} more characters`;
}

const signed = (sign: string, text: string): string =>
  text
    .split("\n")
    .map((line) => `${sign} ${line}`)
    .join("\n");

/** Never shortened: a person must see all of what they allow. */
function describeCommand(command: string): ToolDescription {
  const isConfirmation = /\bkydrix\s+confirm\b/.test(command);
  return { text: isConfirmation ? "Confirm what you have read" : "Run a command", detail: command };
}

/** Says what a tool of Claude Code does, for a person who does not know the tools. */
export function describeTool(name: string, input: unknown, dir: string): ToolDescription {
  const known = inputSchema.safeParse(input).data ?? {};
  const path = known.file_path ?? known.notebook_path ?? "a file";
  const file = isAbsolute(path) ? relative(dir, path) || path : path;
  switch (name) {
    case "Read":
      return { text: `Read ${file}`, detail: path };
    case "Edit": {
      const { old_string: before = "", new_string: after = "" } = known;
      const detail = shorten(`${signed("-", before)}\n${signed("+", after)}`);
      return { text: `Change ${file}`, detail };
    }
    case "Write":
      return { text: `Write ${file}`, detail: shorten(known.content ?? "") };
    case "Bash":
    case "PowerShell":
      return describeCommand(known.command ?? "");
    case "Glob":
    case "Grep":
      return { text: `Search ${known.pattern ?? "the project"}`, detail: known.pattern ?? "" };
    case "Skill":
      return { text: `Use the skill ${known.skill ?? ""}`, detail: known.skill ?? "" };
    case "Agent":
    case "Task":
      return { text: `Ask ${known.subagent_type ?? "another agent"}`, detail: "" };
    case "WebFetch":
    case "WebSearch":
      return { text: "Look on the web", detail: known.url ?? known.query ?? "" };
    default:
      return { text: `Use ${name}`, detail: shorten(JSON.stringify(input ?? {}, undefined, 2)) };
  }
}
