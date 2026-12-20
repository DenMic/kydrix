import { parseShell, type Shell, type ShellCommand, type Word } from "./parse-shell.js";
import {
  GIT_WRITERS,
  programKind,
  programName,
  SHELL_KEYWORDS,
  type ProgramKind,
} from "./shell-programs.js";

/** A path that a command writes, as it is in the command. */
export type ShellTarget = Word & {
  /** Folder in which the command runs. */
  readonly base: string;
  /** What is copied or moved here, when the target can be a folder. */
  readonly sources?: readonly string[];
};

export type ShellWrites = {
  readonly targets: readonly ShellTarget[];
  /** Code for another language, whose effects cannot be read here. */
  readonly code: readonly string[];
  /** True when the command confirms a requirement or a test, which only a person can do. */
  readonly hasConfirmation: boolean;
};

type Scan = {
  readonly shell: Shell;
  base: string;
  readonly found: { targets: ShellTarget[]; code: string[]; hasConfirmation: boolean };
};

const ASSIGNMENT = /^\w+=/;
const IN_PLACE = /^(--in-place|--write|--fix)(=|$)/;
const OUTPUT_FLAG = /^(-o|-O|--out|--output|--outfile|--out-file|-outfile|-filepath)$/;
const DESTINATION_FLAG = /^(-t|--target-directory|-destination)$/i;
const INLINE_CODE = /^(-\w*[cep]|-|--(eval|print)(=.*)?)$/;
/** Values known from the context of the command. */
const CURRENT_FOLDER = /^\$(PWD|\{PWD\}|\(pwd\)|\{?pwd\}?)(?=\/|\\|$)/i;

const isFlag = ({ text }: Word): boolean => /^-./.test(text);

/** Arguments that can be paths, including those joined to a flag, as in `-Path:x` and `of=x`. */
function operands(words: readonly Word[]): Word[] {
  return words.flatMap((word) => {
    const joined = /^(?:-[\w-]+[:=]|of=)(.+)$/.exec(word.text)?.[1];
    if (joined !== undefined) return [{ ...word, text: joined }];
    return isFlag(word) ? [] : [word];
  });
}

function joinPath(base: string, path: string): string {
  return /^([\\/~$]|[a-z]:)/i.test(path) ? path : `${base}/${path}`;
}

function addTargets(scan: Scan, words: readonly Word[], sources?: readonly string[]): void {
  const { base, found } = scan;
  for (const { text, isDynamic } of words) {
    const path = text.replace(CURRENT_FOLDER, ".");
    const isKnown = path !== text && !path.includes("$");
    const target = { text: path, isDynamic: isDynamic && !isKnown, base };
    found.targets.push(sources === undefined ? target : { ...target, sources });
  }
}

function addCopy(scan: Scan, args: readonly Word[], isMove: boolean): void {
  const flag = args.findIndex(({ text }) => DESTINATION_FLAG.test(text));
  const named = flag === -1 ? undefined : args[flag + 1];
  const paths = operands(args).filter((word) => word !== named);
  const destination = named ?? paths.at(-1);
  const sources = named === undefined ? paths.slice(0, -1) : paths;
  if (destination === undefined) return;
  const names = sources.map(({ text }) => text.split(/[\\/]/).at(-1) ?? "");
  addTargets(scan, [destination], names);
  if (isMove) addTargets(scan, sources);
}

function runShell(scan: Scan, args: readonly Word[], command: ShellCommand): void {
  const at = args.findIndex(({ text }) => /^(-\w*c|-command|\/c)$/i.test(text));
  const name = programName(command.words[0]?.text ?? "");
  // The paths of cmd have backslashes, as in PowerShell.
  const shell = /^(pwsh|powershell|cmd)$/.test(name) ? "powershell" : "bash";
  const code =
    at === -1
      ? command.input
      : args
          .slice(at + 1)
          .map(({ text }) => text)
          .join(" ");
  // With neither a script nor code, it runs what comes from the pipe.
  if (code === "" && operands(args).length === 0) scan.found.code.push("");
  else scanText({ ...scan, shell }, code);
}

function runInterpreter(scan: Scan, args: readonly Word[], { input }: ShellCommand): void {
  const [script] = operands(args).filter(({ text }) => text !== "-");
  if (script !== undefined && /kydrix[\\/].*bin\.js$/.test(script.text)) {
    runKydrix(scan, args.slice(args.indexOf(script) + 1));
    return;
  }
  const options = script === undefined ? args : args.slice(0, args.indexOf(script));
  if (script === undefined || options.some(({ text }) => INLINE_CODE.test(text))) {
    scan.found.code.push([...args.map(({ text }) => text), input].join("\n"));
  }
}

function runKydrix({ found }: Scan, args: readonly Word[]): void {
  found.hasConfirmation ||= operands(args)[0]?.text === "confirm";
}

function runGit(scan: Scan, args: readonly Word[]): void {
  const [first, folder] = args;
  if (first?.text === "-C" && folder !== undefined) {
    runGit({ ...scan, base: joinPath(scan.base, folder.text) }, args.slice(2));
    return;
  }
  const [name, ...rest] = operands(args);
  if (name !== undefined && GIT_WRITERS.has(name.text)) addTargets(scan, rest);
}

function runFind(scan: Scan, args: readonly Word[], command: ShellCommand): void {
  const first = args.findIndex(isFlag);
  const named = args.slice(0, first === -1 ? args.length : first);
  const folders = named.length === 0 ? [{ text: ".", isDynamic: false }] : named;
  if (args.some(({ text }) => text === "-delete")) addTargets(scan, folders);
  const exec = args.findIndex(({ text }) => /^-(exec|ok)(dir)?$/.test(text));
  if (exec === -1) return;
  const words = args.slice(exec + 1).filter(({ text }) => !/^[;+]$/.test(text));
  const full = words.flatMap((word) => (word.text.includes("{}") ? folders : [word]));
  scanCommand(scan, { ...command, words: full, outputs: [], nested: [] });
}

/** Programs that are not in the list: only their well known flags say that they write. */
function runOther(scan: Scan, name: string, args: readonly Word[]): void {
  const isSed = name === "sed" && args.some(({ text }) => /^-[a-zA-Z]*i/.test(text));
  if (isSed || args.some(({ text }) => IN_PLACE.test(text))) addTargets(scan, operands(args));
  if (/grep$|^rg$/.test(name)) return;
  const outputs = args.filter((_, index) => OUTPUT_FLAG.test(args[index - 1]?.text ?? ""));
  addTargets(scan, outputs);
  addTargets(scan, operands(args.filter(({ text }) => /^--out(put|-?file)?=/.test(text))));
}

/** The command that a wrapper runs: its own flags, numbers and variables come before. */
function unwrap(name: string, args: readonly Word[]): Word[] {
  const skipped = /^(-.*|\d+\w?|\w+=.*|exec|dlx|run|x|--)$/;
  const at = args.findIndex(({ text }) => !skipped.test(text));
  const inner = at === -1 ? [] : args.slice(at);
  // The last arguments come from the pipe.
  return name === "xargs" ? [...inner, { text: "$", isDynamic: true }] : inner;
}

type Run = (scan: Scan, args: readonly Word[], command: ShellCommand) => void;

const RUN: Readonly<Record<Exclude<ProgramKind, "other">, Run>> = {
  writer: (scan, args) => {
    addTargets(scan, operands(args));
  },
  copier: (scan, args) => {
    addCopy(scan, args, false);
  },
  mover: (scan, args) => {
    addCopy(scan, args, true);
  },
  shell: runShell,
  interpreter: runInterpreter,
  evaluator: (scan, args) => {
    scanText(scan, args.map(({ text }) => text).join(" "));
  },
  wrapper: (scan, args, command) => {
    const name = programName(command.words[0]?.text ?? "");
    scanCommand(scan, { ...command, words: unwrap(name, args), outputs: [], nested: [] });
  },
  directory: (scan, args) => {
    const [folder] = operands(args);
    if (folder !== undefined) scan.base = joinPath(scan.base, folder.text);
  },
  git: runGit,
  find: runFind,
  awk: ({ found }, args) => {
    const code = args.map(({ text }) => text).join("\n");
    if (/>|inplace/.test(code)) found.code.push(code);
  },
  kydrix: runKydrix,
};

function scanCommand(scan: Scan, command: ShellCommand): void {
  for (const nested of command.nested) scanText({ ...scan }, nested);
  addTargets(scan, command.outputs);
  const start = command.words.findIndex(
    ({ text }) => !SHELL_KEYWORDS.has(text) && !ASSIGNMENT.test(text),
  );
  if (start === -1) return;
  const words = command.words.slice(start);
  const [program, ...args] = words;
  const name = programName(program?.text ?? "");
  const kind = programKind(name);
  if (kind === "other") runOther(scan, name, args);
  else RUN[kind](scan, args, { ...command, words });
}

function scanText(scan: Scan, text: string): void {
  // .NET calls such as [IO.File]::WriteAllText are code, not commands.
  if (scan.shell === "powershell" && /\[(system\.)?io\./i.test(text)) scan.found.code.push(text);
  for (const command of parseShell(text, scan.shell)) scanCommand(scan, command);
}

/**
 * Finds what a command line writes. It is a safety net, not a proof: a command built on purpose
 * can escape it. The fingerprints of the confirmed files are the last defence.
 */
export function findShellWrites(
  command: string,
  { shell, cwd }: { readonly shell: Shell; readonly cwd: string },
): ShellWrites {
  const found: Scan["found"] = { targets: [], code: [], hasConfirmation: false };
  scanText({ shell, base: cwd, found }, command);
  return found;
}
