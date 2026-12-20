export const LANGUAGES = ["en", "it"] as const;
export type Language = (typeof LANGUAGES)[number];

export const KEYWORD_NAMES = [
  "AREA",
  "TEST",
  "COVERS",
  "AS",
  "GIVEN",
  "WHEN",
  "THEN",
  "AND",
] as const;
export type Keyword = (typeof KEYWORD_NAMES)[number];

export type Words = Readonly<Record<Keyword | "criterion", string>>;

/** The grammar is one; a language is only a table of translations. */
export const KEYWORDS: Readonly<Record<Language, Words>> = {
  en: {
    AREA: "AREA",
    TEST: "TEST",
    COVERS: "COVERS",
    AS: "AS",
    GIVEN: "GIVEN",
    WHEN: "WHEN",
    THEN: "THEN",
    AND: "AND",
    criterion: "criterion",
  },
  it: {
    AREA: "AREA",
    TEST: "TEST",
    COVERS: "COPRE",
    AS: "COME",
    GIVEN: "DATO",
    WHEN: "QUANDO",
    THEN: "ALLORA",
    AND: "E",
    criterion: "criterio",
  },
};

export type FoundKeyword = {
  readonly keyword: Keyword;
  /** Undefined for the words that are the same in every language. */
  readonly language: Language | undefined;
};

export function findKeyword(word: string): FoundKeyword | undefined {
  const found = LANGUAGES.flatMap((language) =>
    KEYWORD_NAMES.filter((keyword) => KEYWORDS[language][keyword] === word).map((keyword) => ({
      keyword,
      language,
    })),
  );
  const [first] = found;
  if (first === undefined) return undefined;
  return { keyword: first.keyword, language: found.length === 1 ? first.language : undefined };
}
