import { fileURLToPath } from "node:url";

/**
 * Files that teach Claude Code the Kydrix workflow: AGENTS.md, CLAUDE.md and the .claude/ folder.
 * A leading underscore in a name stands for a dot.
 */
export const CLAUDE_KIT_DIR: string = fileURLToPath(
  new URL("../templates/claude/", import.meta.url),
);
