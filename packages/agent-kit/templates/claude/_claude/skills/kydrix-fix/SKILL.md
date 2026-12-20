---
name: kydrix-fix
description: Corrects the code starting from the last report that is not green.
argument-hint: "[test or requirement ID]"
disable-model-invocation: true
allowed-tools: Bash(npx kydrix *) PowerShell(npx kydrix *) Read
---

Test or requirement asked for: $ARGUMENTS

1. Read `.kydrix/report/latest.json`. Take the test asked for, or the first one that is not green. If there is no report, run `npx kydrix verify`.
2. Ask the `kydrix-verifier` agent for the cause.
3. If the cause is the code, give the `kydrix-developer` agent the ID of the requirement, the failed step, what was found and the files involved.
4. If the cause is the test or the requirement, correct nothing. Explain the problem to the person and propose to review the test in phase 2 or to run `/kydrix-new-requirement`.
5. At the end run `npx kydrix verify --req <ID>` and report the result.

Never change a test. After three attempts on the same test stop, and ask the person how to go on.
