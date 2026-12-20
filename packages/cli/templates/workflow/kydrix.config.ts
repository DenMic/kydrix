import type { KydrixConfig } from "kydrix/config";

export default {
  name: "{{name}}",
  // Language of the documentation, the lexicon and the visible texts.
  siteLanguage: "{{siteLanguage}}",
  test: { browsers: ["chromium"] },
} satisfies KydrixConfig;
