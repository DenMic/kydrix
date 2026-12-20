import { z } from "zod";

const text = z.string();

/** The part of the JSON from Claude Code that the hooks use. It has many other fields. */
const hookInputSchema = z.object({
  cwd: text.min(1),
  hook_event_name: text.optional(),
  agent_type: text.optional(),
  tool_name: text.optional(),
  tool_input: z
    .object({
      file_path: text.optional(),
      notebook_path: text.optional(),
      command: text.optional(),
      content: text.optional(),
      old_string: text.optional(),
      new_string: text.optional(),
      replace_all: z.boolean().optional(),
    })
    .optional(),
});
export type HookInput = z.infer<typeof hookInputSchema>;
export type ToolInput = NonNullable<HookInput["tool_input"]>;

/** Throws when the input is not the one of a hook: each hook decides what a failure means. */
export function parseHookInput(json: string): HookInput {
  return hookInputSchema.parse(JSON.parse(json));
}

/** The file that a tool changes. */
export function editedFile({ file_path, notebook_path }: ToolInput = {}): string | undefined {
  return file_path ?? notebook_path;
}
