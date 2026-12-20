---
name: kydrix-new-requirement
description: Turns a request into a Kydrix requirement, without touching tests or code.
argument-hint: "<what you want, in your words>"
disable-model-invocation: true
allowed-tools: Bash(npx kydrix *) PowerShell(npx kydrix *)
---

Request of the person: $ARGUMENTS

1. Look in `docs/requirements/` for a requirement that the request changes.
2. If there is one, run `npx kydrix reopen <ID>`: it goes back to phase 1, and the rest of the project stays where it is.
3. If there is none, choose the area and the next free number, then run `npx kydrix reopen <ID> --new`.
4. Delegate the writing to the `kydrix-analyst` agent, with the request and the ID. If it returns questions, ask them to the person, one at a time.
5. Show the person the new requirement, or what changes in the old one, and wait for a clear yes. Then run `npx kydrix confirm <ID>` and `npx kydrix docs check`.
6. Tell the person that the next step is `/kydrix-next`.

Do not write in `tests/` or `app/`. Never delete a requirement: one that is no longer needed keeps its ID and gets the line `Status: retired`.
