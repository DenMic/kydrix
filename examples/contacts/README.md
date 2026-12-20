# Contacts example

The reference project for Kydrix: one page with a contact form. Every step of the framework is considered done only when it works on this example.

It contains the result of all four phases: the documentation, the lexical tests, the app and the last report.

- [Vision](docs/00-vision.md)
- [Lexicon](docs/01-lexicon.md)
- [Pages](docs/02-pages.md)
- [Requirements](docs/requirements/REQ-CONT.md)
- [Lexical tests](tests/lexical/contacts.tdl)
- [Contacts page](app/pages/contacts.kydrix.tsx)

To start it, run `pnpm build` in the root of the repository, then in this folder:

```sh
node ../../packages/kydrix/dist/bin.js dev
```

Use `verify` instead of `dev` to run its tests, and `report` to open the results.
