import { parseSync, Visitor, type ESTree } from "vite";

export type Position = { readonly line: number; readonly column: number };

/** A value the plugin can check only when it is written in full in the source. */
export type Literal = Position & { readonly value: string | undefined };

export type DeclarationKind = "page" | "action" | "entity";

export type Declaration = Position & {
  readonly kind: DeclarationKind;
  /** Name in the lexicon. Actions have none. */
  readonly name?: string | undefined;
  readonly implements?: readonly Literal[] | undefined;
  readonly roles?: readonly Literal[] | undefined;
};

/** What a module of app/ says about itself. */
export type ModuleFacts = {
  readonly elements: readonly Literal[];
  readonly declarations: readonly Declaration[];
  /** From a comment such as: implements: REQ-CONT-01, REQ-CONT-02 */
  readonly commented: readonly Literal[];
};

const KINDS: readonly DeclarationKind[] = ["page", "action", "entity"];
const IMPLEMENTS_COMMENT = /^[\s*]*implements:[ \t]*(.+)$/gm;

type Locate = (offset: number) => Position;

function locator(code: string): Locate {
  return (offset) => {
    const before = code.slice(0, offset).split("\n");
    return { line: before.length, column: (before.at(-1)?.length ?? 0) + 1 };
  };
}

function textOf(node: ESTree.Node | null | undefined): string | undefined {
  if (node?.type === "JSXExpressionContainer") return textOf(node.expression);
  return node?.type === "Literal" && typeof node.value === "string" ? node.value : undefined;
}

function property(node: ESTree.Node | undefined, name: string): ESTree.Node | undefined {
  if (node?.type !== "ObjectExpression") return undefined;
  return node.properties
    .filter((item) => item.type === "Property")
    .find(({ key }) => (key.type === "Identifier" ? key.name : textOf(key)) === name)?.value;
}

function list(node: ESTree.Node | undefined, locate: Locate): Literal[] | undefined {
  if (node?.type !== "ArrayExpression") return undefined;
  return node.elements.map((item) => ({
    ...locate(item?.start ?? node.start),
    value: textOf(item),
  }));
}

function readDeclaration(
  kind: DeclarationKind,
  node: ESTree.CallExpression,
  locate: Locate,
): Declaration {
  const [first, second] = node.arguments;
  const position = locate(node.start);
  if (kind === "entity") return { ...position, kind, name: textOf(first) };
  const options = kind === "page" ? second : first;
  const declared = { ...position, kind, implements: list(property(options, "implements"), locate) };
  if (kind === "action") return declared;
  const roles = list(property(options, "roles"), locate);
  return { ...declared, name: textOf(property(options, "name")), roles };
}

function readComments(
  comments: ReturnType<typeof parseSync>["comments"],
  locate: Locate,
): Literal[] {
  return comments.flatMap(({ value, start }) =>
    [...value.matchAll(IMPLEMENTS_COMMENT)].flatMap((match) =>
      (match[1] ?? "")
        .split(/[\s,]+/)
        .filter((id) => id !== "")
        // Two characters open the comment.
        .map((id) => ({ ...locate(start + 2 + match.index), value: id })),
    ),
  );
}

/** Reads a module without running it. Undefined means that its syntax is wrong: Vite reports it. */
export function analyzeModule(file: string, code: string): ModuleFacts | undefined {
  const { program, comments, errors } = parseSync(file, code);
  if (errors.length > 0) return undefined;
  const locate = locator(code);
  const elements: Literal[] = [];
  const declarations: Declaration[] = [];
  const imported = new Map<string, DeclarationKind>();
  new Visitor({
    ImportDeclaration({ source, specifiers }) {
      if (!/^kydrix(\/|$)/.test(source.value)) return;
      for (const specifier of specifiers) {
        if (specifier.type !== "ImportSpecifier" || specifier.imported.type !== "Identifier")
          continue;
        const { name } = specifier.imported;
        const kind = KINDS.find((candidate) => candidate === name);
        if (kind !== undefined) imported.set(specifier.local.name, kind);
      }
    },
    CallExpression(node) {
      const kind = node.callee.type === "Identifier" ? imported.get(node.callee.name) : undefined;
      if (kind !== undefined) declarations.push(readDeclaration(kind, node, locate));
    },
    JSXAttribute({ name, value, start }) {
      if (name.type !== "JSXIdentifier" || name.name !== "data-kydrix") return;
      elements.push({ ...locate(start), value: textOf(value) });
    },
  }).visit(program);
  return { elements, declarations, commented: readComments(comments, locate) };
}
