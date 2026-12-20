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
