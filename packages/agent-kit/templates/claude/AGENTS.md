# Kydrix rules for AI agents

This site is built with Kydrix, a layer on top of Vite, React and React Router. The work always follows four phases: documentation, lexical tests, code, verification. The person you work with may not be a programmer: talk to them in their language, without technical words.

1. Before any work, run `npx kydrix status` and work only in the phase it shows.
2. Phase 1: write only in `docs/`. Phase 2: only in `tests/lexical/`. Phase 3: only in `app/`. Phase 4: write nothing and read the report.
3. Do not write code in `app/` for a requirement whose tests are not confirmed.
4. Never change a test to make it pass. If the test is wrong, tell the person. If the requirement is wrong, go back to phase 1.
5. Use only the terms of `docs/01-lexicon.md`. Add a new term to the lexicon first, then use it.
6. Work on one requirement at a time: the one that `npx kydrix status` shows under "Work on".
7. Every file in the folders of `app/` declares `implements` with the IDs of its requirements.
8. Code, identifiers, file names and comments are in English. Visible texts and `data-kydrix` values are in the language of the site (`siteLanguage` in `kydrix.config.ts`).
9. After each change run `npx kydrix verify --req <ID>` and report the result.
10. Never change the ID of an existing requirement or test.
11. If a request has no requirement, propose the requirement first and wait for the person to confirm it.

Only the person confirms. Show them the text, wait for a clear yes to that text, then run `npx kydrix confirm <ID>`, with all the IDs of that text in one command: Claude Code asks them once more.

Run each `npx kydrix` command alone, from the folder of the project, without `cd`, pipes or other commands in the same line: only then it needs no permission.

Hooks in `.claude/settings.json` enforce these rules: a write out of phase is blocked, and the message says what to do. Never try to get around a block. If every write is blocked because `node_modules/kydrix` is missing, ask the person to run `npm install`.
