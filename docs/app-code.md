# App code

Phase 3 of a Kydrix project lives in `app/`. It is a normal [React Router](https://reactrouter.com) app on Vite, with server rendering. Kydrix adds a Vite plugin, four functions and two commands. The full example is in [examples/contacts](../examples/contacts/app).

| Folder            | Contents                                                              |
| ----------------- | --------------------------------------------------------------------- |
| `app/pages/`      | one file for each page, `<name>.kydrix.tsx`, which ends with `page()` |
| `app/actions/`    | `action()`: the only place where data changes                         |
| `app/data/`       | `entity()`: the Zod schema of each entity                             |
| `app/components/` | normal React components                                               |
| `app/texts.ts`    | every text people can see                                             |
| `app/routes.ts`   | generated from `app/pages/`; a file written by hand is never replaced |

## Functions

- **`page(Component, { name, implements, roles })`** from `kydrix/react` declares a page of the lexicon. `roles` contains the codes of the lexicon. Kydrix does not enforce them yet: protecting a page is still up to the app.
- **`entity(name, schema)`** from `kydrix/data` ties a Zod object to an entity of the lexicon. The browser and the server share it.
- **`action({ implements, input, run })`** from `kydrix` creates the action of a route. `run` receives valid data and `db`. When the data is not valid, the page receives `{ ok: false, errors }`, with one message for each field.
- **`useEntityForm(entity)`** from `kydrix/react` returns the `props` of the form and `isComplete`, true when every required field has a value. Without JavaScript the form can always be sent, and the server checks it.

## URLs

The name of a page file is its URL: `contacts.kydrix.tsx` is `/contacts`, `index.kydrix.tsx` is `/`, `blog/[slug].kydrix.tsx` is `/blog/:slug`. It must be the same as the `path` in the lexicon.

## Checks

`kydrix dev` shows these errors in the terminal and in the browser when a wrong file is opened. `kydrix build` checks every file first and stops if there is an error.

- `data-kydrix` contains the canonical name of an element of the lexicon, written as plain text. A synonym is an error.
- The names in `page()` and `entity()` are in the lexicon, and the codes of the roles exist.
- Every file in a subfolder of `app/` declares the requirements it implements. Pages and actions use `implements`; the others use a comment: `// implements: REQ-CONT-01`. Files directly in `app/` belong to the whole site and need none.
- Every page of the lexicon has a file. Only `kydrix build` checks this.

## Data

`db.save()`, `db.find()` and `db.count()` work on entities. The data is in a SQLite file, `.kydrix/db/app.sqlite`, which is not versioned. The variable `KYDRIX_DB` names another file. Other databases can be added by implementing `DbAdapter`.
