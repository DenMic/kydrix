const DECLARATION = /\bimplements["']?\s*:\s*(\[[^\]]*\]|[^\n]*)/g;

/**
 * The requirements that a file of app/ declares in `implements`. The hooks run at every change, so
 * they look only at the text: `kydrix build` is the one that checks the declarations.
 */
export function declaredRequirements(code: string): string[] {
  const ids = [...code.matchAll(DECLARATION)].flatMap(
    ([, list = ""]) => list.match(/\bREQ-[A-Z]{2,8}-\d{2}\b/g) ?? [],
  );
  return [...new Set(ids)];
}
