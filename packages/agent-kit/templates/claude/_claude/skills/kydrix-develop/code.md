# Code of the app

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

## Example

`app/data/message.ts`:

```ts
// implements: REQ-CONT-01
import { entity } from "kydrix/data";
import { z } from "zod";

export const Message = entity(
  "Message",
  z.object({
    name: z.string().trim().min(1, "Enter your name"),
    email: z.email("Enter a valid email"),
    body: z.string().trim().min(1, "Enter a message").max(2000, "Use 2000 characters at most"),
  }),
);
```

`app/actions/send-message.ts`:

```ts
import { action } from "kydrix";
import { Message } from "../data/message";

export const sendMessage = action({
  implements: ["REQ-CONT-01"],
  input: Message,
  run: async (message, { db }) => {
    await db.save(Message, message);
    return { ok: true };
  },
});
```

`app/pages/contacts.kydrix.tsx`:

```tsx
import { page, useEntityForm } from "kydrix/react";
import { Form, useActionData } from "react-router";
import { sendMessage } from "../actions/send-message";
import { Message } from "../data/message";
import { texts } from "../texts";

export const action = sendMessage;

function FieldError({ text }: { readonly text: string | undefined }) {
  return text === undefined ? undefined : <p role="alert">{text}</p>;
}

function ContactsPage() {
  const result = useActionData<typeof action>();
  const form = useEntityForm(Message);
  const errors = result?.ok === false ? result.errors : {};
  return (
    <main>
      <h1>{texts.siteName}</h1>
      <Form method="post" {...form.props} data-kydrix="Contact form">
        <label>
          {texts.name}
          <input name="name" required data-kydrix="Name" />
        </label>
        <FieldError text={errors.name} />
        <label>
          {texts.email}
          <input name="email" type="email" required data-kydrix="Email" />
        </label>
        <FieldError text={errors.email} />
        <label>
          {texts.message}
          <textarea name="body" required maxLength={2000} data-kydrix="Message" />
        </label>
        <FieldError text={errors.body} />
        <button type="submit" disabled={!form.isComplete} data-kydrix="Send">
          {texts.send}
        </button>
      </Form>
      {result?.ok === true && <p role="status">{texts.thanks}</p>}
    </main>
  );
}

export default page(ContactsPage, {
  name: "Contacts",
  implements: ["REQ-CONT-01"],
  roles: ["visitor"],
});
```
