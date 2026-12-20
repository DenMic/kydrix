import type { KydrixConfig } from "kydrix/config";

export default {
  name: "{{name}}",
  // Language of the documentation, the lexicon and the visible texts.
  siteLanguage: "{{siteLanguage}}",
  // Set language: "it" to write the .tdl tests with the Italian keywords.
  test: { browsers: ["chromium"], language: "en" },
} satisfies KydrixConfig;
