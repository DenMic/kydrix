---
name: kydrix-next
description: Performs the next correct step of the Kydrix workflow.
argument-hint: "[requirement ID]"
disable-model-invocation: true
allowed-tools: Bash(npx kydrix *) PowerShell(npx kydrix *)
---

Requirement asked for: $ARGUMENTS

1. Run `npx kydrix status`. Work on the requirement asked for, or on the one under "Work on". If the command shows an error, report it and stop.
2. Delegate the step to the agent of its phase, and give it only the ID and the goal:
   - phase 1, or no requirements yet: `kydrix-analyst`
   - phase 2: `kydrix-test-author`
   - phase 3: `kydrix-developer`
   - phase 4: `kydrix-verifier`
3. If the agent returns questions, ask them to the person, one at a time, and give it the answers.
4. If the step needs a confirmation, show the person the full text of the requirement or of the tests and wait for a clear yes. Then run `npx kydrix confirm <ID>` and the gate of the phase.
5. Run `npx kydrix status` again and tell the person what changed and what comes next.

Do one step only, then stop. Never skip a phase.
