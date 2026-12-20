---
name: kydrix-lexical-tests
description: Writes and validates Kydrix .tdl lexical tests from the acceptance criteria. Use it when a requirement is in phase 2 or when working in tests/lexical/.
allowed-tools: Bash(npx kydrix *) PowerShell(npx kydrix *)
---

# Phase 2: lexical tests

Write the tests that prove each acceptance criterion. Write only in `tests/lexical/`, one `.tdl` file for each area. The grammar and the complete list of verbs are in [language.md](language.md): read it before you write.

1. Run `npx kydrix status` and take the requirements in phase 2.
2. Read the requirement and `docs/01-lexicon.md`. Do not read `app/`: tests come from the requirement, not from the code.
3. For each acceptance criterion write at least one `TEST`, with a new ID `T-<AREA>-<NN>` and the line `COVERS <REQ> criterion <n>`.
4. Use only the verbs of the list and the terms of the lexicon. Input values stay in quotes. To prove that something was not saved or is no longer in the page, count it: `there are 0 "Message"`, `I see 0 "Send"`. Do not press a button that the requirement wants disabled at that moment: nobody can, so the test would always be red. Check that it is disabled.
5. Run `npx kydrix tests check` and correct every error except the missing confirmations.
6. Show the tests to the person as sentences, one criterion at a time, and ask for a clear yes. Then confirm them all with one command: `npx kydrix confirm T-CONT-01 T-CONT-02`.
7. Run `npx kydrix tests check` again. When it is green, the requirement moves to phase 3. The command also says which tests are red: before development, they should all be.

Never invent a verb and never add a term to the lexicon here. If a word is missing, or a criterion cannot be written with these verbs, the requirement must go back to phase 1: explain it to the person. A test that is already green before development proves nothing: discuss it with the person.
