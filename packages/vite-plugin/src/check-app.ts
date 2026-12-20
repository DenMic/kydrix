import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { closest, ifExists, readDocs, type Docs, type Problem, type TermType } from "@kydrix/core";
import { analyzeModule, type Declaration, type Literal, type ModuleFacts } from "./analyze.js";
import { isPageFile, pageUrl } from "./routes.js";

const LEXICON = "docs/01-lexicon.md";

type Finding = Omit<Problem, "file">;
type Module = { readonly file: string; readonly facts: ModuleFacts };

/** Files directly in app/ belong to the whole site, so they implement no single requirement. */
const isSharedFile = (file: string): boolean => file.split("/").length === 2;

async function readModules(projectDir: string): Promise<Module[]> {
  const names = (await ifExists(readdir(join(projectDir, "app"), { recursive: true }))) ?? [];
  const files = names
    .map((name) => `app/${name.replaceAll("\\", "/")}`)
    .filter((file) => /\.tsx?$/.test(file) && !/\.(d|test|spec)\.tsx?$/.test(file))
    .toSorted();
  const modules = await Promise.all(
    files.map(async (file) => {
      const facts = analyzeModule(file, await readFile(join(projectDir, file), "utf8"));
      return facts === undefined ? [] : [{ file, facts }];
    }),
  );
  return modules.flat();
}

/** The code uses canonical names only, so tests and app always agree on one word. */
function checkName(type: TermType, { value, line, column }: Literal, { terms }: Docs): Finding[] {
  const place = { line, column };
  if (value === undefined) {
    const message = `The name of the ${type} is not a plain text.`;
    const hint = "Write the name of the lexicon directly, so it can be checked.";
    return [{ ...place, code: "BUILD_INVALID_DECLARATION", message, hint }];
  }
  const sameType = terms.filter((term) => term.type === type);
  if (sameType.some(({ name }) => name === value)) return [];
  const message = `"${value}" is not in the lexicon (type: ${type}).`;
  const similar =
    sameType.find(({ synonyms }) => synonyms.includes(value))?.name ??
    closest(
      value,
      sameType.map(({ name }) => name),
    );
  const hint =
    similar === undefined
      ? `Use a name of ${LEXICON}, or add this one, which is a change of phase 1.`
      : `Use "${similar}", its name in ${LEXICON}.`;
  return [{ ...place, code: "BUILD_UNKNOWN_TERM", message, hint }];
}

function checkImplements({ declarations, commented }: ModuleFacts, docs: Docs): Finding[] {
  const incomplete = declarations
    .filter(({ kind, implements: ids }) => kind !== "entity" && (ids?.length ?? 0) === 0)
    .map(({ kind, line, column }): Finding => {
      const message = `${kind}() does not declare the requirements it implements.`;
      const hint = 'Add a list written in full: implements: ["REQ-CONT-01"].';
      return { code: "BUILD_MISSING_IMPLEMENTS", line, column, message, hint };
    });
  const ids = [
    ...commented,
    ...declarations.flatMap((declaration) => declaration.implements ?? []),
  ];
  if (ids.length === 0 && incomplete.length === 0) {
    const message = "The file does not declare the requirements it implements.";
    const hint = "Add a comment such as: // implements: REQ-CONT-01";
    return [{ code: "BUILD_MISSING_IMPLEMENTS", line: 1, message, hint }];
  }
  const active = docs.requirements.filter(({ isRetired }) => !isRetired).map(({ id }) => id);
  const unknown = ids
    .filter(({ value }) => value === undefined || !active.includes(value))
    .map(({ value = "This value", line, column }): Finding => {
      const message = `${value} is not an active requirement.`;
      const hint = "Use an identifier of docs/requirements/, written in full.";
      return { code: "BUILD_UNKNOWN_REQUIREMENT", line, column, message, hint };
    });
  return [...incomplete, ...unknown];
}

function checkRoles({ roles, line, column }: Declaration, { terms }: Docs): Finding[] {
  const codes = terms.flatMap((term) => (term.type === "role" ? [term.code] : []));
  const place = { line, column };
  if (roles === undefined || roles.length === 0) {
    const message = "page() does not declare its roles.";
    const hint = `Add a list written in full, for example: roles: ["${codes[0] ?? "visitor"}"].`;
    return [{ ...place, code: "BUILD_INVALID_DECLARATION", message, hint }];
  }
  return roles
    .filter(({ value }) => value === undefined || !codes.includes(value))
    .map(({ value = "This value", ...position }): Finding => ({
      ...position,
      code: "BUILD_UNKNOWN_TERM",
      message: `${value} is not the code of a role in the lexicon.`,
      hint: `Use one of the codes in ${LEXICON}: ${codes.join(", ")}.`,
    }));
}

function checkPage({ file, facts }: Module, docs: Docs): Finding[] {
  const [page, ...others] = facts.declarations.filter(({ kind }) => kind === "page");
  if (page === undefined || others.length > 0) {
    const message = "A page file must call page() exactly once.";
    const hint = "End the file with: export default page(Component, { name, implements, roles }).";
    return [{ code: "BUILD_INVALID_DECLARATION", line: 1, message, hint }];
  }
  const term = docs.terms.find(({ type, name }) => type === "page" && name === page.name);
  if (term?.type !== "page" || term.path === pageUrl(file)) return checkRoles(page, docs);
  const message = `The URL of this file is ${pageUrl(file)}, but "${term.name}" is at ${term.path}.`;
  const hint = "Rename the file after the URL in the lexicon, or correct the lexicon.";
  const { line, column } = page;
  return [{ code: "BUILD_PAGE_URL", line, column, message, hint }, ...checkRoles(page, docs)];
}

function checkModule(module: Module, docs: Docs): Problem[] {
  const { file, facts } = module;
  const findings = [
    ...facts.elements.flatMap((element) => checkName("element", element, docs)),
    ...facts.declarations.flatMap(({ kind, name, line, column }) =>
      kind === "action" ? [] : checkName(kind, { value: name, line, column }, docs),
    ),
    ...(isPageFile(file) ? checkPage(module, docs) : []),
    ...(isSharedFile(file) ? [] : checkImplements(facts, docs)),
  ];
  return findings.map((finding) => ({ ...finding, file }));
}

function checkMissingPages(modules: readonly Module[], { terms }: Docs): Problem[] {
  const built = modules
    .filter(({ file }) => isPageFile(file))
    .flatMap(({ facts }) => facts.declarations.map(({ name }) => name));
  return terms
    .filter(({ type, name }) => type === "page" && !built.includes(name))
    .map(({ name, line }) => ({
      code: "BUILD_MISSING_PAGE",
      file: LEXICON,
      line,
      message: `The page "${name}" has no file in app/pages/.`,
      hint: "Create the page, or remove it from the lexicon and from the page map.",
    }));
}

/** The files in app/ that say they implement at least one of these requirements. */
export async function findImplementations(
  projectDir: string,
  requirements: readonly string[],
): Promise<string[]> {
  const isWanted = ({ value }: Literal): boolean =>
    value !== undefined && requirements.includes(value);
  return (await readModules(projectDir))
    .filter(({ facts: { commented, declarations } }) =>
      [...commented, ...declarations.flatMap((own) => own.implements ?? [])].some(isWanted),
    )
    .map(({ file }) => file);
}

/** Compares the code in app/ with the lexicon and the requirements, without running it. */
export async function checkApp(projectDir: string): Promise<Problem[]> {
  const [docs, modules] = await Promise.all([readDocs(projectDir), readModules(projectDir)]);
  // With a wrong lexicon every other error would be a consequence of that one.
  // A document still to be written is the concern of `kydrix docs check`.
  const wrong = docs.problems.filter(({ code }) => code !== "DOCS_EMPTY");
  if (wrong.length > 0) return wrong;
  return [
    ...modules.flatMap((module) => checkModule(module, docs)),
    ...checkMissingPages(modules, docs),
  ];
}
