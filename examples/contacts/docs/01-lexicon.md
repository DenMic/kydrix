# Lexicon

The closed list of words that requirements, tests and code can use. Each term has a type and a canonical name. Names are unique within a type: the field "Message" and the entity "Message" are two different terms.

## Pages

### Page "Contacts"

- type: page
- code: Contacts
- path: /contacts
- synonyms: "Contact page"
- description: the page with the form for leaving a message

## Elements

### Form "Contact form"

- type: element
- page: Contacts
- description: collects the data of a message

### Field "Name"

- type: element
- page: Contacts
- synonyms: "Full name"
- description: name of the person writing, required

### Field "Email"

- type: element
- page: Contacts
- synonyms: "Email address"
- description: address to reply to, required

### Field "Message"

- type: element
- page: Contacts
- description: text of the message, required, 2000 characters at most

### Button "Send"

- type: element
- page: Contacts
- synonyms: "Send message"
- description: submits the contact form

## Texts

### Text "Thanks, we will get back to you soon"

- type: text
- page: Contacts
- description: shown after a message has been saved

### Text "Enter a valid email"

- type: text
- page: Contacts
- description: shown when the email is not a valid address

## Entities

### Entity "Message"

- type: entity
- code: Message
- fields: name, email, body
- description: a message left by a visitor

## Roles

### Role "Visitor"

- type: role
- code: visitor
- description: anyone who opens the site, without signing in
