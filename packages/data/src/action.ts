import type { z } from "zod";
import type { Database } from "./db-adapter.js";
import { projectDatabase } from "./project-database.js";

/** One message for each wrong field. "form" is about the fields together. */
export type FieldErrors<S extends z.ZodObject> = Readonly<
  Partial<Record<Extract<keyof z.output<S>, string> | "form", string>>
>;

export type InvalidInput<S extends z.ZodObject> = {
  readonly ok: false;
  readonly errors: FieldErrors<S>;
};

type ActionContext = { readonly db: Database; readonly request: Request };

export type ActionOptions<S extends z.ZodObject, R> = {
  /** The requirements this action belongs to. */
  readonly implements: readonly string[];
  readonly input: S;
  /** Runs only with valid data. It can return errors that only the server can find. */
  readonly run: (data: z.output<S>, context: ActionContext) => Promise<R>;
};

/** A React Router action. React Router calls it when a form is submitted to its route. */
export type Action<S extends z.ZodObject, R> = ((args: {
  readonly request: Request;
}) => Promise<R | InvalidInput<S>>) & { readonly implements: readonly string[] };

function readForm(form: FormData): Record<string, unknown> {
  const entries = [...new Set(form.keys())].map((name) => {
    const values = form.getAll(name);
    return [name, values.length === 1 ? values[0] : values] as const;
  });
  return Object.fromEntries(entries);
}

function toFieldErrors<S extends z.ZodObject>({ issues }: z.ZodError): FieldErrors<S> {
  const errors: Record<string, string> = {};
  for (const { path, message } of issues) errors[String(path[0] ?? "form")] ??= message;
  return errors as FieldErrors<S>;
}

/** Creates the React Router action of a page: it checks the form and runs only if it is valid. */
export function action<
  S extends z.ZodObject,
  const R extends { readonly ok: true } | InvalidInput<S>,
>(options: ActionOptions<S, R>): Action<S, R> {
  const handle = async ({ request }: { readonly request: Request }) => {
    // Deprecated in Node.js for large uploads only; it is how React Router reads a form.
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    const form = await request.formData();
    const parsed = await options.input.safeParseAsync(readForm(form));
    if (!parsed.success) return { ok: false, errors: toFieldErrors<S>(parsed.error) } as const;
    return options.run(parsed.data, { db: projectDatabase(), request });
  };
  return Object.assign(handle, { implements: options.implements });
}
