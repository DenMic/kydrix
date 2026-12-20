---
name: kydrix-status
description: Tells where the project is and what comes next.
disable-model-invocation: true
allowed-tools: Bash(npx kydrix status*) PowerShell(npx kydrix status*) Read
---

1. Run `npx kydrix status`.
2. Read `.kydrix/report/latest.json`, if it exists.
3. Answer in the language of the person, in a few plain sentences: the phase of the project, how many requirements are in each phase, which ones are not green and why, the next step.

Write no file and start no agent.
