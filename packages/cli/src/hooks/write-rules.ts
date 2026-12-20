import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { Phase, State } from "@kydrix/core";
import { declaredRequirements } from "./declared-requirements.js";
import type { Location } from "./locate.js";

/** A write that the current phase does not allow. */
export type Block = {
  readonly file: string;
  readonly phase: Phase;
  readonly reason: string;
  /** What the AI can do instead. */
  readonly hint: string;
};

type Write = Location & {
  readonly state: State;
  /** Text of the file after the write, when it is known. */
  readonly content?: string | undefined;
};

type Verdict = Omit<Block, "file" | "phase"> & { readonly phase?: Phase };

const KIT_FILE = /^(agents\.md|claude\.md|\.claude(\/.*)?|node_modules\/@?kydrix(\/.*)?)$/;
const CONFIG_FILE = /(^|\/)kydrix\.config\.ts$/;
const STATE_FOLDER = /(^|\/)\.kydrix(\/|$)/;
/** Folders that a project can have besides its own. */
const EXTRA_FOLDERS: readonly string[] = ["public", "node_modules"];

function readText(dir: string, file: string): string {
  const path = join(dir, file);
  return existsSync(path) && statSync(path).isFile() ? readFileSync(path, "utf8") : "";
}

const inPhase = ({ requirements }: State, phase: Phase): string[] =>
  Object.keys(requirements).filter((id) => requirements[id]?.phase === phase);

const listed = (ids: readonly string[], { requirements }: State): string =>
  ids.map((id) => `${id} (phase ${String(requirements[id]?.phase ?? 1)})`).join(", ");

function checkDocs({ state }: Write): Verdict | undefined {
  if (state.phase === 1) return undefined;
  return {
    reason: "The documentation changes only while a requirement is in phase 1.",
    hint: "Propose the change to the person you work with. They can start it with /kydrix-new-requirement, which takes the requirement to phase 1.",
  };
}

function checkTests({ dir, file, state, content = "" }: Write): Verdict | undefined {
  const areas = [readText(dir, file), content].flatMap(
    (text) => /^\s*AREA\s+([A-Z]{2,8})\b/m.exec(text)?.[1] ?? [],
  );
  const writable = inPhase(state, 2);
  const isOpen = (area: string): boolean => writable.some((id) => id.startsWith(`REQ-${area}-`));
  const closed = areas.filter((area) => !isOpen(area));
  if (writable.length > 0 && closed.length === 0) return undefined;
  const own = Object.keys(state.requirements).filter((id) =>
    closed.some((area) => id.startsWith(`REQ-${area}-`)),
  );
  const [first] = own;
  const phase = first === undefined ? state.phase : state.requirements[first]?.phase;
  if (phase === undefined || phase < 3) {
    const reason = "Tests are written in phase 2, after their requirements are confirmed.";
    return { reason, hint: "Complete phase 1 first, with `npx kydrix docs check`." };
  }
  const subject = first === undefined ? "the requirement" : own.join(", ");
  return {
    phase,
    reason: "A test is never changed to make it pass.",
    hint: `If the test is wrong, tell the person you work with. If the requirement is wrong, propose /kydrix-new-requirement to reopen ${subject} in phase 1.`,
  };
}

function checkCode({ dir, file, state, content = "" }: Write): Verdict | undefined {
  const writable = inPhase(state, 3);
  const ids = declaredRequirements(`${readText(dir, file)}\n${content}`);
  const [first] = ids;
  // A page often belongs to several requirements: one of them in development is enough.
  if (writable.length > 0 && (first === undefined || ids.some((id) => writable.includes(id)))) {
    return undefined;
  }
  if (writable.length > 0) {
    return {
      phase: state.requirements[first ?? ""]?.phase ?? 1,
      reason: `The file implements only ${listed(ids, state)}.`,
      hint: `To work on ${writable.join(", ")}, add it to the \`implements\` of the file in the same edit. To change another requirement, propose /kydrix-new-requirement.`,
    };
  }
  const isDone = state.phase === 4;
  return {
    reason: "No requirement is in phase 3, and code is written only in that phase.",
    hint: isDone
      ? "Every requirement is done. For something new or different, propose /kydrix-new-requirement to the person you work with."
      : "Run `npx kydrix status` and complete the current phase first.",
  };
}

function checkProtected({ file }: Write): Verdict | undefined {
  const path = file.toLowerCase();
  if (STATE_FOLDER.test(path)) {
    const hint = "Use the `npx kydrix` commands, which update it on their own.";
    return { reason: "Only the Kydrix commands write in .kydrix/.", hint };
  }
  if (!KIT_FILE.test(path) && !CONFIG_FILE.test(path)) return undefined;
  const hint = "Tell the person you work with which change is needed and why.";
  return { reason: "Only a person changes the rules and the configuration of Kydrix.", hint };
}

function checkFolder({ dir, file }: Write): Verdict | undefined {
  const [folder = "", ...rest] = file.split("/");
  const isKnown = EXTRA_FOLDERS.includes(folder) || existsSync(join(dir, folder));
  if (rest.length === 0 || isKnown) return undefined;
  return {
    reason: `${folder}/ is not a folder of the project.`,
    hint: "Use docs/, tests/lexical/ or app/. If a new folder is needed, ask the person you work with to create it.",
  };
}

function judge(write: Write): Verdict | undefined {
  const [folder = ""] = write.file.toLowerCase().split("/");
  const found = checkProtected(write);
  if (found !== undefined) return found;
  if (folder === "docs") return checkDocs(write);
  if (folder === "tests") return checkTests(write);
  if (folder === "app") return checkCode(write);
  return checkFolder(write);
}

/** Applies the rules of the phases to one file. Undefined means that the write is allowed. */
export function checkWrite(write: Write): Block | undefined {
  const verdict = judge(write);
  if (verdict === undefined) return undefined;
  return { phase: write.state.phase, ...verdict, file: write.file };
}

/** Names that a command cannot write freely, also when the rest of the path is not known. */
const PROTECTED =
  /(?:^|[^\w.-])((?:docs|tests|app|\.kydrix|\.claude)(?:[\\/][^\s"'`;|&<>()]*|(?=["']|$))|(?:AGENTS\.md|CLAUDE\.md|kydrix\.config\.ts))/gi;

/** The protected paths named in a text, from the project folder. */
export function protectedPaths(text: string): string[] {
  return [...text.matchAll(PROTECTED)].map(([, path = ""]) => path.replaceAll("\\", "/"));
}
