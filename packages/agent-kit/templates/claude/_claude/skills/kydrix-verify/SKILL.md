---
name: kydrix-verify
description: Runs the Kydrix tests and explains the results. Use it when a requirement is in phase 4, when a test is not green, or when the person asks whether the site works.
allowed-tools: Bash(npx kydrix *) PowerShell(npx kydrix *)
---

# Phase 4: verification

Find out whose fault each failed test is: the code, the test or the requirement. Change no file.

1. Run `npx kydrix verify`, or `npx kydrix verify --req <ID>` for one requirement.
2. For each test that is not green read the failed step, what was found, the files involved and the screenshot. The details are in `.kydrix/report/latest.json`.
3. Find the cause with this table.
4. Tell the person, in plain words: what works, what does not, why, and the next step.

| Result                                                   | Probable cause | Next step                          |
| -------------------------------------------------------- | -------------- | ---------------------------------- |
| `red`                                                    | code           | phase 3, with `/kydrix-fix`        |
| `missing-element`                                        | code           | phase 3, with `/kydrix-fix`        |
| `invalid`                                                | test           | phase 2                            |
| the test agrees with the code, not with the requirement  | test           | phase 2                            |
| test and code agree, but the person wants something else | requirement    | phase 1, `/kydrix-new-requirement` |
| `flaky`                                                  | to be found    | tell the person; never skip a test |

Never decide alone that a test is wrong: propose it to the person.
