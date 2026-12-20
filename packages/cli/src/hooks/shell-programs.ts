/** What a program does to the paths in its arguments. Names are in lower case, without `.exe`. */
export type ProgramKind =
  | "writer"
  | "copier"
  | "mover"
  | "shell"
  | "interpreter"
  | "evaluator"
  | "wrapper"
  | "directory"
  | "git"
  | "find"
  | "awk"
  | "kydrix"
  | "other";

const PROGRAMS: Readonly<Record<Exclude<ProgramKind, "other">, string>> = {
  // Every argument is a file that changes.
  writer: `rm rmdir unlink shred touch mkdir truncate tee dd patch chmod
    set-content add-content clear-content out-file tee-object remove-item new-item
    sc ac clc ri rd del erase ni md`,
  // Only the destination changes.
  copier: "cp copy copy-item cpi install ln rsync scp xcopy robocopy",
  mover: "mv move move-item mi ren rename rename-item rni",
  shell: "bash sh zsh dash ksh fish pwsh powershell cmd",
  interpreter: "node nodejs deno bun tsx ts-node python python3 py perl ruby php",
  evaluator: "eval iex invoke-expression",
  // They run the command in their arguments.
  wrapper: `sudo env command builtin exec nohup time timeout nice xargs winpty npx pnpx bunx
    npm pnpm yarn dlx start-process`,
  directory: "cd pushd chdir set-location push-location sl",
  git: "git",
  find: "find",
  awk: "awk gawk mawk",
  kydrix: "kydrix",
};

const KINDS: ReadonlyMap<string, ProgramKind> = new Map(
  (Object.keys(PROGRAMS) as (keyof typeof PROGRAMS)[]).flatMap((kind) =>
    PROGRAMS[kind].split(/\s+/).map((name) => [name, kind] as const),
  ),
);

/** The name of a program without folder and extension, in lower case. */
export function programName(path: string): string {
  const name = path.split(/[\\/]/).at(-1) ?? "";
  return name.toLowerCase().replace(/\.(exe|cmd|bat|ps1)$/, "");
}

export function programKind(name: string): ProgramKind {
  return KINDS.get(name) ?? "other";
}

/** Git commands that replace or remove the files they name. */
export const GIT_WRITERS: ReadonlySet<string> = new Set(
  "checkout restore reset stash clean rm mv apply".split(" "),
);

/** Words of the shell that can come before a command. */
export const SHELL_KEYWORDS: ReadonlySet<string> = new Set(
  "if then else elif do while until ! { } time".split(" "),
);
