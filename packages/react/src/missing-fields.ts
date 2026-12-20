type Field = { readonly safeParse: (value: unknown) => { readonly success: boolean } };

/** The part of a Zod object, or of an entity, that a form needs. */
export type FormSchema = { readonly shape: Readonly<Record<string, Field>> };

const isEmpty = (value: FormDataEntryValue | null): boolean =>
  value === null || (typeof value === "string" ? value.trim() === "" : value.size === 0);

/** The required fields that are still empty. It does not say whether the others are valid. */
export function missingFields({ shape }: FormSchema, form: FormData): string[] {
  return Object.entries(shape)
    .filter(([name, field]) => !field.safeParse(undefined).success && isEmpty(form.get(name)))
    .map(([name]) => name);
}
