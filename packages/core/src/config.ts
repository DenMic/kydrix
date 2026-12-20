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
      /** How long a step waits for the page before it fails. */
      timeoutMs: z.int().min(100).max(60_000).default(5000),
      /** A failed test runs again only to find out whether it is flaky. */
      retries: z.int().min(0).max(5).default(2),
      /** Language of keywords and verbs in the .tdl tests. English is always accepted. */
      language: z.enum(["en", "it"]).default("en"),
    })
    .prefault({}),
});

/** What the user writes in kydrix.config.ts. */
export type KydrixConfig = z.input<typeof configSchema>;

/** The configuration with every default filled in. */
export type KydrixSettings = z.output<typeof configSchema>;
