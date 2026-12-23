# kydrix

## 0.1.0-beta.3

### Minor Changes

- 9298c97: Add `kydrix ui`: a board in the browser that shows the phases, the requirements, the tests and the history of the project in real time. From the board you can run the gates, confirm what you have read, reopen a requirement by dragging it back, put the cards in order and add notes. In the chat beside it you work with the agent, through the Claude Code installed on your computer: you see each step, answer its permissions, stop it and drag cards and tests into the message. You can hide the chat or change its width. The kit now asks the agent to write one requirement for each thing a visitor can do or see, and to show you the list first.

### Patch Changes

- @kydrix/agent-kit@0.1.0-beta.3
  - @kydrix/cli@0.1.0-beta.3
  - @kydrix/core@0.1.0-beta.3
  - @kydrix/data@0.1.0-beta.3
  - @kydrix/react@0.1.0-beta.3
  - @kydrix/runner@0.1.0-beta.3
  - @kydrix/tdl@0.1.0-beta.3
  - @kydrix/ui@0.1.0-beta.3
  - @kydrix/vite-plugin@0.1.0-beta.3

## 0.1.0-beta.2

### Patch Changes

- 526ee71: `kydrix init .` accepts a folder where Claude Code has already saved its settings in `.claude/`.
- @kydrix/agent-kit@0.1.0-beta.2
  - @kydrix/cli@0.1.0-beta.2
  - @kydrix/core@0.1.0-beta.2
  - @kydrix/data@0.1.0-beta.2
  - @kydrix/react@0.1.0-beta.2
  - @kydrix/runner@0.1.0-beta.2
  - @kydrix/tdl@0.1.0-beta.2
  - @kydrix/ui@0.1.0-beta.2
  - @kydrix/vite-plugin@0.1.0-beta.2

## 0.1.0-beta.1

### Patch Changes

- 6854cf5: Every package has a README for npm.
- @kydrix/agent-kit@0.1.0-beta.1
  - @kydrix/cli@0.1.0-beta.1
  - @kydrix/core@0.1.0-beta.1
  - @kydrix/data@0.1.0-beta.1
  - @kydrix/react@0.1.0-beta.1
  - @kydrix/runner@0.1.0-beta.1
  - @kydrix/tdl@0.1.0-beta.1
  - @kydrix/ui@0.1.0-beta.1
  - @kydrix/vite-plugin@0.1.0-beta.1

## 0.1.0-beta.0

### Minor Changes

- 79b5d3e: `kydrix init` creates the kit for Claude Code: `AGENTS.md`, `CLAUDE.md` and `.claude/` with hooks, skills, commands and agents. The guard blocks writes that are out of phase, also from the terminal. Add `kydrix hook` and `kydrix reopen <ID> --new`, and `kydrix status` shows the requirement to work on.
- d0f0666: Add the `kydrix` command with `init` and `status`, the `--json` output and `kydrix.config.ts`.
- ae40a07: Add `kydrix docs check`, `kydrix confirm` and `kydrix reopen`, with the parsers for the lexicon, the page map and the requirements.
- 35ecf5f: Add the `.tdl` language for lexical tests, with Italian aliases, and `kydrix tests check`. `kydrix confirm` now accepts tests too.
- 19063ad: `kydrix confirm` accepts many IDs in one command. The kit for Claude Code allows the `npx kydrix` commands and the skills of the phases. `kydrix init` creates a readable base style. `kydrix verify --no-retries` does not repeat failed tests, and the hook after each change uses it. `kydrix verify` runs at most two browsers at the same time, and explains a test that stopped without a result.
- 9889947: Add `kydrix verify`, which runs the lexical tests with Playwright and moves green requirements to phase 4, and `kydrix report`. `kydrix.config.ts` accepts `test.timeoutMs` and `test.retries`.
- 8f51559: Add `page()`, `entity()`, `action()` and `useEntityForm()`, the Vite plugin `kydrix/vite`, a SQLite database, and the commands `kydrix dev` and `kydrix build`.

### Patch Changes

- 8df4da3: `kydrix dev` prepares the browser libraries before the first page, which could stay without JavaScript on a slow computer.
- Updated dependencies [eb9cb8b]
  - @kydrix/core@0.1.0-beta.0
  - @kydrix/agent-kit@0.1.0-beta.0
  - @kydrix/cli@0.1.0-beta.0
  - @kydrix/data@0.1.0-beta.0
  - @kydrix/react@0.1.0-beta.0
  - @kydrix/runner@0.1.0-beta.0
  - @kydrix/tdl@0.1.0-beta.0
  - @kydrix/ui@0.1.0-beta.0
  - @kydrix/vite-plugin@0.1.0-beta.0
