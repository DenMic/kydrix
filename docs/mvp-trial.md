# Trial of the MVP

Step 2.8 asks for a site made from an empty project and one sentence, "Voglio una pagina Contatti con un form", with nobody touching the code. Every session ran in Claude Code, with the packages installed as npm would install them. The answers and the confirmations of the person were simulated.

## Results

| Round | Kit                         | Sessions | Result                                                                                                 |
| ----- | --------------------------- | -------- | ------------------------------------------------------------------------------------------------------ |
| 1     | step 2.7                    | 1        | green after about 10 minutes of development, with a flaky test                                         |
| 2     | first corrections           | 3        | 3 green; development took 37, 80 and 37 seconds                                                        |
| 3     | base style, stricter docs   | 3        | 1 green, 1 waiting for a decision on a criterion no test can check, 1 stopped because checks were slow |
| 4     | faster checks, clearer docs | 3        | 3 green; development took 49 and 66 seconds, and the third went back to phase 1 once                   |
| 5     | final                       | 1        | green; development took 48 seconds                                                                     |

In round 4 the third session found that a confirmed test pressed a disabled button. It did not change the test: it explained the problem and asked the person what to do.

After round 4 the skills got two more sentences, about disabled buttons and the names of texts; round 5 checks them.

From the first sentence to green the person sends four messages and confirms twice, once for the requirement and once for the tests. The AI works for about two minutes in total. The time a person needs to read and decide was not measured: phase 3 does it with real users.

## What was in the way

| Problem                                                              | Correction                                                         |
| -------------------------------------------------------------------- | ------------------------------------------------------------------ |
| the AI needed permission for the skills and for `npx kydrix`         | they are allowed in `.claude/settings.json`                        |
| one confirmation for each test                                       | `kydrix confirm` accepts many IDs                                  |
| with many browsers, an antivirus stopped local connections for 20 s  | at most two browsers at the same time                              |
| a test that hung was an `INTERNAL_ERROR`                             | `RUN_INTERRUPTED`, with what to do                                 |
| every edit repeated the failed tests three times                     | the hook runs them once, with `--no-retries`                       |
| a finished site had no style, and its title was the name of a folder | a readable base style, and the skill asks for the name of the site |
| requirements did not say what happens with a value that is not valid | the skill asks for it                                              |
| requirements asked for things that no test can check                 | the skill lists what tests can check                               |

## Still open

- No verb checks the content of a field, for example that it is empty after sending.
- When one criterion changes, every test of the requirement must be confirmed again.
- The messages saved on the site can be read only in the database, until a requirement asks for a page.
