import { z } from "zod";

export const BROWSERS = ["chromium", "firefox", "webkit"] as const;

/** Shape of kydrix.config.ts. Unknown keys are errors, so a typing mistake never goes unnoticed. */
export const configSchema = z.strictObject({
  name: z.string().min(1),
  /** Language of the documentation, the lexicon and the visible texts, such as "en" or "it". */
  siteLanguage: z
    .string()
    .regex(/^[a-z]{2,3}(-[A-Z]{2})?$/, 'must be a language code such as "en" or "pt-BR"')
    .default("en"),
  test: z
    .strictObject({
      browsers: z.array(z.enum(BROWSERS)).min(1).default(["chromium"]),
      /** Language of keywords and verbs in the .tdl tests. English is always accepted. */
      language: z.enum(["en", "it"]).default("en"),
    })
    .prefault({}),
});

/** What the user writes in kydrix.config.ts. */
export type KydrixConfig = z.input<typeof configSchema>;

/** The configuration with every default filled in. */
export type KydrixSettings = z.output<typeof configSchema>;
