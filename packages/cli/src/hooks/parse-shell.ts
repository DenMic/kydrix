export type Shell = "bash" | "powershell";

export type Word = {
  readonly text: string;
  /** The value is known only when the command runs, because of a variable or a substitution. */
  readonly isDynamic: boolean;
};

/** One command of a line, between two separators such as `;`, `|` or `&&`. */
export type ShellCommand = {
  readonly words: readonly Word[];
  /** Files after `>` and `>>`. */
  readonly outputs: readonly Word[];
  /** Commands inside `$( )`, backticks and parentheses. */
  readonly nested: readonly string[];
  /** Text of the here-documents. */
  readonly input: string;
};

type Builder = {
  readonly words: Word[];
  readonly outputs: Word[];
  readonly nested: string[];
  input: string;
};

type Scanner = {
  readonly text: string;
  readonly shell: Shell;
  at: number;
  command: Builder;
  readonly commands: Builder[];
  /** Here-documents whose text starts on the next line. */
  readonly waiting: { readonly command: Builder; readonly end: string }[];
};

const newCommand = (): Builder => ({ words: [], outputs: [], nested: [], input: "" });

const CLOSING: Readonly<Record<string, string>> = { "(": ")", "{": "}" };
const SPACE = /[ \t\r]/;
const WORD_END = /[\s;|&<>()]/;

/** Position after the bracket that closes the one at `start`, without counting quoted ones. */
function closingBracket(text: string, start: number): number {
  const open = text[start] ?? "";
  const close = CLOSING[open];
  let depth = 0;
  let quote = "";
  for (let at = start; at < text.length; at += 1) {
    const char = text[at] ?? "";
    if (quote !== "") {
      if (char === quote) quote = "";
    } else if (char === '"' || char === "'") quote = char;
    else if (char === open) depth += 1;
    else if (char === close) {
      depth -= 1;
      if (depth === 0) return at + 1;
    }
  }
  return text.length + 1;
}

/** Reads `$(...)`, `(...)` or `{...}` at the current position and keeps its commands aside. */
function readNested(scanner: Scanner, bracketAt: number): void {
  const end = closingBracket(scanner.text, bracketAt);
  scanner.command.nested.push(scanner.text.slice(bracketAt + 1, end - 1));
  scanner.at = Math.min(end, scanner.text.length);
}

function readBackticks(scanner: Scanner): void {
  const end = scanner.text.indexOf("`", scanner.at + 1);
  const stop = end === -1 ? scanner.text.length : end;
  scanner.command.nested.push(scanner.text.slice(scanner.at + 1, stop));
  scanner.at = stop + 1;
}

type Piece = { readonly text: string; readonly isDynamic?: boolean };

/** A variable or a substitution. Its text stays in the word, so the rest of the path is known. */
function readDollar(scanner: Scanner): Piece {
  const { text, at } = scanner;
  if (text[at + 1] === "(") {
    readNested(scanner, at + 1);
    return { text: "$", isDynamic: true };
  }
  scanner.at = at + 1;
  return { text: "$", isDynamic: true };
}

function readDoubleQuotes(scanner: Scanner): Piece {
  const { text, shell } = scanner;
  const escape = shell === "bash" ? "\\" : "`";
  let value = "";
  let isDynamic = false;
  scanner.at += 1;
  while (scanner.at < text.length && text[scanner.at] !== '"') {
    const char = text[scanner.at] ?? "";
    if (char === escape && /["\\$`\n]/.test(text[scanner.at + 1] ?? "")) {
      value += text[scanner.at + 1] ?? "";
      scanner.at += 2;
    } else if (char === "$") {
      value += readDollar(scanner).text;
      isDynamic = true;
    } else if (char === "`" && shell === "bash") {
      readBackticks(scanner);
      value += "$";
      isDynamic = true;
    } else {
      value += char;
      scanner.at += 1;
    }
  }
  scanner.at += 1;
  return { text: value, isDynamic };
}

/** A PowerShell here-string: @' ... '@ on lines of its own. */
function readHereString(scanner: Scanner): Piece {
  const { text, at } = scanner;
  const end = text.indexOf(`\n${text[at + 1] ?? ""}@`, at);
  const stop = end === -1 ? text.length : end;
  scanner.at = stop + 3;
  return { text: text.slice(at + 2, stop) };
}

function readPiece(scanner: Scanner): Piece {
  const { text, at, shell } = scanner;
  const char = text[at] ?? "";
  if (shell === "powershell" && /^@['"]/.test(text.slice(at, at + 2)))
    return readHereString(scanner);
  if (char === "'") {
    const end = text.indexOf("'", at + 1);
    const stop = end === -1 ? text.length : end;
    scanner.at = stop + 1;
    return { text: text.slice(at + 1, stop) };
  }
  if (char === '"') return readDoubleQuotes(scanner);
  if (char === "$") return readDollar(scanner);
  if (char === (shell === "bash" ? "\\" : "`")) {
    scanner.at = at + 2;
    // A line that ends with the escape character continues on the next one.
    return { text: (text[at + 1] ?? "").replace(/[\r\n]/, "") };
  }
  if (char === "`") {
    readBackticks(scanner);
    return { text: "$", isDynamic: true };
  }
  if (char === "{" && shell === "powershell") {
    readNested(scanner, at);
    return { text: "" };
  }
  scanner.at = at + 1;
  return { text: char };
}

function readWord(scanner: Scanner): Word {
  let value = "";
  let isDynamic = false;
  while (scanner.at < scanner.text.length && !WORD_END.test(scanner.text[scanner.at] ?? "")) {
    const piece = readPiece(scanner);
    value += piece.text;
    isDynamic ||= piece.isDynamic ?? false;
  }
  return { text: value, isDynamic };
}

function skipSpaces(scanner: Scanner): void {
  while (SPACE.test(scanner.text[scanner.at] ?? "")) scanner.at += 1;
}

function endCommand(scanner: Scanner): void {
  scanner.commands.push(scanner.command);
  scanner.command = newCommand();
}

function readHereDocuments(scanner: Scanner): void {
  for (const { command, end } of scanner.waiting.splice(0)) {
    const rest = scanner.text.slice(scanner.at);
    const lines = rest.split("\n");
    const last = lines.findIndex((line) => line.trim() === end);
    const body = lines.slice(0, last === -1 ? lines.length : last);
    command.input += body.join("\n");
    const length = lines.slice(0, body.length + 1).join("\n").length + 1;
    scanner.at = Math.min(scanner.at + length, scanner.text.length);
  }
}

/** Reads an operator such as `>`, `2>>`, `>&2`, `&>`, `<` or `<<EOF`. */
function readRedirection(scanner: Scanner, operator: string): void {
  scanner.at += operator.length;
  if (/^<<-?$/.test(operator)) {
    skipSpaces(scanner);
    scanner.waiting.push({ command: scanner.command, end: readWord(scanner).text });
    return;
  }
  if (scanner.text[scanner.at] === "(") {
    readNested(scanner, scanner.at);
    return;
  }
  skipSpaces(scanner);
  const word = readWord(scanner);
  const isDescriptor = operator.endsWith("&") && /^(\d+|-)$/.test(word.text);
  if (operator.includes(">") && !isDescriptor) scanner.command.outputs.push(word);
}

const REDIRECTION = /(?:\d*|&|\*)(?:>>|>\||>&|<>|>|<<<|<<-?|<&|<)/y;

function matchRedirection({ text, at }: Scanner): string | undefined {
  REDIRECTION.lastIndex = at;
  return REDIRECTION.exec(text)?.[0];
}

function readNext(scanner: Scanner): void {
  const char = scanner.text[scanner.at] ?? "";
  const redirection = matchRedirection(scanner);
  if (redirection !== undefined) readRedirection(scanner, redirection);
  else if (char === "#") {
    const end = scanner.text.indexOf("\n", scanner.at);
    scanner.at = end === -1 ? scanner.text.length : end;
  } else if (char === "(" || (char === "{" && scanner.shell === "powershell")) {
    readNested(scanner, scanner.at);
  } else if (/[\n;|&)]/.test(char)) {
    scanner.at += 1;
    endCommand(scanner);
    if (char === "\n") readHereDocuments(scanner);
  } else scanner.command.words.push(readWord(scanner));
}

/**
 * Splits a command line into its commands. It understands what is needed to find the files a
 * command writes: quotes, redirections, substitutions and here-documents.
 */
export function parseShell(text: string, shell: Shell): readonly ShellCommand[] {
  const command = newCommand();
  const scanner: Scanner = { text, shell, at: 0, command, commands: [], waiting: [] };
  skipSpaces(scanner);
  while (scanner.at < text.length) {
    readNext(scanner);
    skipSpaces(scanner);
  }
  endCommand(scanner);
  return scanner.commands.filter(
    ({ words, outputs, nested }) => words.length + outputs.length + nested.length > 0,
  );
}
