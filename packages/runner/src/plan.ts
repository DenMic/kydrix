import { z } from "zod";

type Target = { readonly name: string };
type EntityMatch = { readonly entity: string; readonly field: string; readonly value: string };
type Counted = { readonly count: number };

/** A step with every name of the lexicon already resolved, so the browser needs no lexicon. */
export type Operation =
  | { readonly verb: "open-page" | "see-page"; readonly path: string }
  | ({ readonly verb: "press-button" | "button-disabled" | "button-enabled" } & Target)
  | ({ readonly verb: "type-text" | "choose-option"; readonly value: string } & Target)
  | ({ readonly verb: "count-elements" } & Target & Counted)
  | { readonly verb: "see-text" | "not-see-text" | "wait-for-text"; readonly text: string }
  | {
      readonly verb: "create-entity";
      readonly entity: string;
      readonly data: Readonly<Record<string, unknown>>;
    }
  | ({ readonly verb: "entity-exists" } & EntityMatch)
  | ({ readonly verb: "count-entities"; readonly entity: string } & Counted)
  | ({ readonly verb: "count-entities-with" } & EntityMatch & Counted);

export type StepPlan = {
  readonly text: string;
  readonly line: number;
  readonly operation: Operation;
};

/** A lexical test ready to run. */
export type TestPlan = {
  readonly id: string;
  readonly title: string;
  readonly file: string;
  readonly steps: readonly StepPlan[];
};

/** What the Playwright process needs to know. It reads it from the file named by KYDRIX_RUN. */
export const runSettingsSchema = z.object({
  projectDir: z.string(),
  specDir: z.string(),
  outputDir: z.string(),
  databaseDir: z.string(),
  serverBin: z.string(),
  browsers: z.array(z.enum(["chromium", "firefox", "webkit"])),
  timeoutMs: z.int(),
  retries: z.int(),
});
export type RunSettings = z.infer<typeof runSettingsSchema>;
