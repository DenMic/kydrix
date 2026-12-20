---
name: kydrix-docs
description: Writes and corrects the Kydrix documentation (vision, lexicon, pages, requirements). Use it when the project or a requirement is in phase 1, when the person asks for a new feature, or when working in docs/.
allowed-tools: Bash(npx kydrix *) PowerShell(npx kydrix *)
---

# Phase 1: documentation

Turn what the person asks into documents that can be checked. Write only in `docs/`. The exact format of every file is in [format.md](format.md): read it before you write.

1. Run `npx kydrix status` and take the requirements in phase 1.
2. If `docs/00-vision.md` is empty, interview the person: what the site does, for whom, with which tone, what it leaves out. Ask one question at a time.
3. Find the new terms in the request: pages, elements, texts, entities, roles. Add them to `docs/01-lexicon.md` before using them anywhere else.
4. Add new pages to `docs/02-pages.md`, with the same URL as in the lexicon.
5. Write the requirement in `docs/requirements/REQ-<AREA>.md`: a new ID, the user story, the priority and numbered acceptance criteria, in the words of the lexicon.
6. Read each criterion again: can one sentence of the test vocabulary verify it? Rewrite vague ones ("fast", "nice", "intuitive").
7. Run `npx kydrix docs check` and correct every error except the missing confirmations.
8. Show the requirement to the person as plain text and ask for a clear yes. A yes given before reading the text does not count. Then run `npx kydrix confirm <ID>`.
9. Run `npx kydrix docs check` again. When it is green, the requirement moves to phase 2.

Never reuse or renumber an ID. Never write tests or code here. If a synonym collides with another term, ask the person which word to keep.

To start a requirement that does not exist yet while no other is in phase 1, run `npx kydrix reopen <ID> --new` first.
