# Format of the documents

Phase 1 of a Kydrix project lives in `docs/`. The texts are in the language of the site. Field names, types and the words `Priority`, `Status` and `Acceptance criteria` are always in English. HTML comments are ignored.

## `docs/00-vision.md`

Free text: what the site does, for whom, with which tone, and what it leaves out.

## `docs/01-lexicon.md`

One level 3 heading for each term, with the name in quotes, followed by its fields.

```markdown
### Button "Send"

- type: element
- page: Contacts
- synonyms: "Send message", "Submit"
- description: submits the contact form
```

| Type      | Required fields  | Notes                                                           |
| --------- | ---------------- | --------------------------------------------------------------- |
| `page`    | `code`, `path`   | `code` is the English name used in the code                     |
| `element` | `page`           | more than one page is allowed, separated by commas              |
| `text`    | none             | `page` is optional                                              |
| `entity`  | `code`, `fields` | a field can have a name for the code in brackets: `nome (name)` |
| `role`    | `code`           |                                                                 |

`synonyms` and `description` are always optional. Names and synonyms are unique within a type.

## `docs/02-pages.md`

A table with four columns, in this order: page, URL, roles, main elements. Every page of the lexicon has a row, and the URL is the same as in the lexicon. Element names are in quotes.

## `docs/requirements/REQ-<AREA>.md`

One file for each area, one level 2 heading for each requirement.

```markdown
## REQ-CONT-01 Sending a message

As a Visitor I want to send a message so that I can be contacted back.

Priority: high

Acceptance criteria:

1. With "Email" empty, the button "Send" is disabled.
```

- `Priority` is `high`, `medium` or `low`; without it, it is `medium`.
- Every text in quotes must be in the lexicon. In the criteria, so must every word with a capital letter that does not open a sentence, except acronyms. German is an exception: there only quoted texts are checked.
- An ID is never reused or renumbered. To drop a requirement, keep it and add the line `Status: retired`.

## Confirming

`kydrix docs check` is green only when the documents are consistent and a person has confirmed every requirement with `kydrix confirm <ID>`. The confirmation stores a fingerprint of the text in `.kydrix/confirmations.json`. If the text changes, it must be confirmed again, and the requirement goes back to phase 1.
