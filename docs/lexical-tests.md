# Lexical tests

A lexical test is a sequence of sentences that use only the verbs of Kydrix and the terms of the lexicon. The tests of a project live in `tests/lexical/*.tdl`. The full example is [contacts.tdl](../examples/contacts/tests/lexical/contacts.tdl).

```text
AREA CONT

TEST T-CONT-03 "Empty fields"
  COVERS REQ-CONT-01 criterion 3
  AS Visitor
  GIVEN I open the page "Contacts"
  WHEN I type "Mario Rossi" in the field "Name"
  THEN the button "Send" is disabled
```

## Grammar

The language is read line by line. Indentation has no meaning, and a line that starts with `#` is a comment.

```text
file     = area, { test } ;
area     = "AREA", AREA_CODE ;                       (* the area of the IDs in the file *)
test     = "TEST", TEST_ID, STRING, covers, { covers }, [ role ],
           [ given ], [ when ], then ;
covers   = "COVERS", REQUIREMENT_ID, "criterion", INTEGER ;
role     = "AS", ( WORD | STRING ) ;
given    = "GIVEN", step, { "AND", step } ;
when     = "WHEN", step, { "AND", step } ;
then     = "THEN", step, { "AND", step } ;
step     = one of the phrases below ;
```

`COVERS` and `AS` can be in any order. Each step must match exactly one phrase, word by word, without regard to capital letters.

## Keywords in Italian

English always works. With `test: { language: "it" }` in `kydrix.config.ts`, a file can use the Italian keywords instead. One file uses one language.

| English     | Italian    |
| ----------- | ---------- |
| `AREA`      | `AREA`     |
| `TEST`      | `TEST`     |
| `COVERS`    | `COPRE`    |
| `criterion` | `criterio` |
| `AS`        | `COME`     |
| `GIVEN`     | `DATO`     |
| `WHEN`      | `QUANDO`   |
| `THEN`      | `ALLORA`   |
| `AND`       | `E`        |

## Verbs

The list is closed. `"value"` is free text, `field` is a field of the entity in the same step, and every other text in quotes is a term of the lexicon of that type.

| English                                                                               | Italian                                                                           | Allowed in        |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ----------------- |
| `I open the page "page"`                                                              | `apro la pagina "page"`                                                           | GIVEN, WHEN       |
| `I press the button "element"`<br>`I click "element"`                                 | `premo il pulsante "element"`<br>`clicco su "element"`                            | GIVEN, WHEN       |
| `I type "value" in the field "element"`                                               | `scrivo "value" nel campo "element"`                                              | GIVEN, WHEN       |
| `I choose "value" in "element"`                                                       | `scelgo "value" in "element"`                                                     | GIVEN, WHEN       |
| `I am signed in as "role"`                                                            | `sono autenticato come "role"`                                                    | GIVEN             |
| `there is a "entity" with field "value"`<br>`there is an "entity" with field "value"` | `esiste un "entity" con field "value"`<br>`esiste una "entity" con field "value"` | GIVEN, THEN       |
| `there is 1 "entity"`<br>`there are 1 "entity"`                                       | `c'è 1 "entity"`<br>`ci sono 1 "entity"`                                          | THEN              |
| `there is 1 "entity" with field "value"`<br>`there are 1 "entity" with field "value"` | `c'è 1 "entity" con field "value"`<br>`ci sono 1 "entity" con field "value"`      | THEN              |
| `I see the text "text"`                                                               | `vedo il testo "text"`                                                            | THEN              |
| `I don't see the text "text"`<br>`I do not see the text "text"`                       | `non vedo il testo "text"`                                                        | THEN              |
| `I see the page "page"`                                                               | `vedo la pagina "page"`                                                           | THEN              |
| `the button "element" is disabled`                                                    | `il pulsante "element" è disabilitato`                                            | THEN              |
| `the button "element" is enabled`                                                     | `il pulsante "element" è abilitato`                                               | THEN              |
| `I see 1 "element"`                                                                   | `vedo 1 "element"`                                                                | THEN              |
| `I wait for the text "text"`                                                          | `attendo il testo "text"`                                                         | GIVEN, WHEN, THEN |

The number can be 0: `there are 0 "Message"` proves that nothing was saved, and `I see 0 "Send"` that the button is no longer in the page.

## Checking and confirming

`kydrix tests check` is the gate of phase 2. It needs no browser. It is green when:

- every ID is unique and has the format `T-<AREA>-<NN>`;
- every acceptance criterion of the requirements that passed phase 1 has at least one test;
- every term is in the lexicon with the right type, and every step matches a verb;
- a person has confirmed every test with `kydrix confirm <ID>`, which accepts many IDs, and no test has changed since.

Then the requirements move to phase 3. The command also says which tests are red because the app does not contain a page or an element they use. When the app already contains everything a test uses, only running the test can tell, and the command says so.

To change a confirmed test, edit it and confirm it again. To drop one, remove it and confirm its ID. In both cases its requirements go back to phase 2.
