import { createHash } from "node:crypto";
import { requirementIdSchema } from "../identifiers.js";
import type { Problem } from "../result.js";
import type { Parsed } from "./lexicon.js";
import {
  headingText,
  sections,
  type Document,
  type Line,
  type Section,
  type TextBlock,
} from "./markdown.js";

const PRIORITIES = ["high", "medium", "low"] as const;
export type Priority = (typeof PRIORITIES)[number];

export type Requirement = {
  readonly id: string;
  readonly title: string;
  readonly priority: Priority;
  readonly story: TextBlock;
  /** Criterion 1 is the first item. */
  readonly criteria: readonly TextBlock[];
  /** A retired requirement keeps its ID reserved, but is no longer developed. */
  readonly isRetired: boolean;
  /** SHA-256 of the text, without differences in spacing. */
  readonly hash: string;
  readonly file: string;
  readonly line: number;
};

function hashSection({ heading, body }: Section): string {
  const text = [heading, ...body]
    .map((line) => line.text.trim().replace(/\s+/g, " "))
    .filter((line) => line !== "")
    .join("\n");
  return createHash("sha256").update(text).digest("hex");
}

function readCriteria(lines: readonly Line[]): { items: Line[][]; numbers: number[] } {
  const items: Line[][] = [];
  const numbers: number[] = [];
  for (const line of lines) {
    const match = /^(\s*(\d+)[.)]\s+)(.*)$/.exec(line.text);
    if (match !== null) {
      // The number becomes spaces, so the columns of the text stay right.
      const text = " ".repeat(match[1]?.length ?? 0) + (match[3] ?? "");
      items.push([{ text, number: line.number }]);
      numbers.push(Number(match[2]));
    } else if (line.text.trim() !== "") items.at(-1)?.push(line);
  }
  return { items, numbers };
}

type Intro = {
  readonly story: TextBlock;
  readonly isRetired: boolean;
  /** Undefined when the document has a priority that does not exist. */
  readonly priority: Priority | undefined;
  readonly priorityLine: number | undefined;
};

/** Reads what comes before the criteria: the user story, the priority and the status. */
function readIntro(lines: readonly Line[]): Intro {
  const field = (name: string): Line | undefined =>
    lines.find(({ text }) => text.trim().toLowerCase().startsWith(`${name}:`));
  const value = (line: Line | undefined): string | undefined =>
    line?.text.split(":")[1]?.trim().toLowerCase();
  const [priorityLine, statusLine] = [field("priority"), field("status")];
  const priority = value(priorityLine) ?? "medium";
  return {
    story: lines.filter(
      (line) => line.text.trim() !== "" && line !== priorityLine && line !== statusLine,
    ),
    isRetired: value(statusLine) === "retired",
    priority: PRIORITIES.find((candidate) => candidate === priority),
    priorityLine: priorityLine?.number,
  };
}

type Finding = Pick<Problem, "code" | "message" | "hint"> & { readonly line?: number | undefined };

function checkCriteria(id: string, { items, numbers }: ReturnType<typeof readCriteria>): Finding[] {
  if (items.length === 0) {
    const hint = 'Add a numbered list after the line "Acceptance criteria:".';
    const message = `${id} has no acceptance criteria.`;
    return [{ code: "DOCS_MISSING_CRITERION", message, hint }];
  }
  const wrong = numbers.findIndex((number, index) => number !== index + 1);
  if (wrong === -1) return [];
  const hint = "Number the criteria 1, 2, 3 and so on: tests refer to these numbers.";
  const message = `${id}: expected criterion ${String(wrong + 1)} here.`;
  return [{ code: "DOCS_SYNTAX", message, hint, line: items[wrong]?.[0]?.number }];
}

function checkId(id: string, file: string): Finding[] {
  const area = /REQ-([A-Z]{2,8})\.md$/.exec(file)?.[1] ?? "";
  if (requirementIdSchema.safeParse(id).success && id.startsWith(`REQ-${area}-`)) return [];
  const hint = `Use REQ-${area}-<NN>, with two digits, for example REQ-${area}-01.`;
  return [
    { code: "DOCS_INVALID_ID", message: `"${id}" is not a valid identifier in this file.`, hint },
  ];
}

function parseRequirement(file: string, section: Section): Parsed<Requirement[]> {
  const { heading, body } = section;
  const [id = "", ...title] = headingText(heading).split(/\s+/);
  const toProblems = (findings: readonly Finding[]): Problem[] =>
    findings.map(({ line = heading.number, ...finding }) => ({ ...finding, file, line }));
  const idFindings = checkId(id, file);
  if (idFindings.length > 0) return { value: [], problems: toProblems(idFindings) };

  const start = body.findIndex(({ text }) => /^Acceptance criteria:/i.test(text.trim()));
  const { priority, priorityLine, ...intro } = readIntro(
    start === -1 ? body : body.slice(0, start),
  );
  const criteria = readCriteria(start === -1 ? [] : body.slice(start + 1));
  const findings = intro.isRetired ? [] : checkCriteria(id, criteria);
  if (priority === undefined) {
    const message = `${id}: the priority is not valid.`;
    const hint = "Use high, medium or low.";
    findings.unshift({ code: "DOCS_SYNTAX", message, hint, line: priorityLine });
  }
  const requirement: Requirement = {
    ...intro,
    id,
    title: title.join(" "),
    priority: priority ?? "medium",
    criteria: criteria.items,
    hash: hashSection(section),
    file,
    line: heading.number,
  };
  return { value: [requirement], problems: toProblems(findings) };
}

/** Reads one docs/requirements/REQ-<AREA>.md: one level 2 heading for each requirement. */
export function parseRequirements({ file, lines }: Document): Parsed<Requirement[]> {
  const parsed = sections(lines, 2).map((section) => parseRequirement(file, section));
  return {
    value: parsed.flatMap(({ value }) => value),
    problems: parsed.flatMap(({ problems }) => problems),
  };
}
