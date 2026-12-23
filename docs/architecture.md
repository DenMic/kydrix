# Repository architecture

Kydrix is a pnpm monorepo. All packages share one version. Users install only `kydrix`; the `@kydrix/*` packages are internal.

| Package       | Contents                                                     | May depend on         |
| ------------- | ------------------------------------------------------------ | --------------------- |
| `core`        | lexicon, requirements, state, events, gates                  | nothing               |
| `tdl`         | tokenizer, parser, AST and validator for `.tdl` files        | `core`                |
| `data`        | `entity()`, `action()`, database adapters                    | `core`                |
| `vite-plugin` | route generation, `data-kydrix` and `implements` checks      | `core`                |
| `react`       | `page()` and browser helpers                                 | `core`                |
| `ui`          | visual suite: React client and local server                  | `core`                |
| `agent-kit`   | templates for `AGENTS.md`, `CLAUDE.md` and `.claude/`        | `core`                |
| `runner`      | compiles `.tdl` tests into Playwright specs, reports results | `core`, `tdl`, `data` |
| `cli`         | the `kydrix` command, one module per subcommand              | all of the above      |
| `kydrix`      | public package: re-exports the API and installs the CLI      | all of the above      |

Two rules keep the design simple:

- **Dependencies go one way.** `tests/packages.test.ts` fails if a package depends on one it should not use.
- **Only the CLI writes in `.kydrix/`.** Hooks, skills and the visual suite call the CLI or read its files. They contain no rules of their own. The one exception is `.kydrix/db/`, where the app keeps its local database.

`react` uses only types from `core`, because it ends up in the browser bundle. For the same reason `kydrix/data` exports only `entity()`: the rest of `data` needs Node.js.

## State contract

The CLI, the hooks and the visual suite share the files in `.kydrix/`. Their format is defined in `core` and published as JSON Schema in `packages/core/schemas/`.

- **`state.json`** is the current snapshot. Only the holder of `.kydrix/lock` writes it. A write replaces the whole file at once, so readers need no lock.
- **`events.log`** is the history, one JSON event per line, at most 4 KB each. Commands and hooks append through a short lock of their own, `events.lock`, which also assigns the sequence number `seq`. Above 10 MB the file becomes `events.1.log`, and three files are kept.
- **Locks** contain the process ID of their owner. The lock of a process that no longer exists is replaced.

Event types and error codes are closed lists in `event-schema.ts` and `error-codes.ts`. The JSON Schema cannot express one rule, checked only by `core`: the project phase is the lowest phase among the requirements.

The format of the project documentation is described in [documentation-format.md](documentation-format.md), the language of the tests in [lexical-tests.md](lexical-tests.md), the code of the app in [app-code.md](app-code.md), the runs of the tests in [verification.md](verification.md), and the kit for AI agents in [agent-kit.md](agent-kit.md).

## Command line

Each subcommand is a module in `packages/cli/src/commands/` with a `run` function that returns a result. Only `main.ts` turns results into text or JSON and decides what is printed.

- With `--json` every command prints one object with the same keys: `command`, `result`, `exitCode`, `durationMs`, `errors`, `state`, `nextStep`.
- Exit codes: 0 success, 1 red gate or failed tests, 2 blocked action, 3 usage or configuration error, 4 project busy, 5 internal error.
- `kydrix verify` starts Playwright in a process of its own. That process sends its progress to the CLI, the only one that writes events, state and report. The generated specs are in `.kydrix/cache/spec/` and contain only data.
- `kydrix dev` and `kydrix build` start the React Router installed in the project, in a process of its own. `dev` does not lock the project, so other commands can run meanwhile. The Vite plugin tells it the address of the server, and stops the server when its parent ends.
- `kydrix ui` serves the board on `127.0.0.1` until it is stopped. By itself it writes nothing in the project, so it does not lock it. The buttons of the page start `kydrix` in a process of its own, with the usual lock and events. `board-command.ts` has the closed list of what they can start. The order of the cards and the notes are in the `localStorage` of the browser, which depends on the address: that is why the usual port comes from the path of the project. `packages/ui` turns the files of the project into one `Board`, and the server sends it whole at every change. The rules for the colors are in `judge-requirement.ts`. The address contains a random token, so other sites open in the browser can neither read the project nor run commands.
- The chat of `kydrix ui` is in `packages/ui/src/agent/`. Each message starts the Claude Code of the person, unchanged, with `claude --print` and its documented options, and `--resume` goes on with the same conversation. Kydrix never reads the login. Claude Code loads the kit of the project, so the guard and the events work as in the terminal. For a permission it calls `permission-server.ts`, a minimal MCP server on the same port, which passes the question to the page. The agent gets a token that opens only that address. It must never get the token of the board, because with it the agent could confirm in place of the person.
- `kydrix hook` is the exception: its output follows the protocol of Claude Code. The rules of the guard are in `packages/cli/src/hooks/`.
- `kydrix init` copies `packages/cli/templates/`, `workflow/` always and `app/` only for a new project, and the kit in `packages/agent-kit/templates/`. It never overwrites a file. A leading underscore in a template name becomes a dot, because npm does not publish every dotfile.

The page of `kydrix ui` is the only code built by Vite: `pnpm build` compiles all packages, then builds the page in `packages/ui/dist/app/`. React and the fonts end up in that folder, so users install nothing more.

To try the CLI from this repository, run `pnpm build` and then `node packages/kydrix/dist/bin.js`.

## Releases

Versions and changelogs are managed with [Changesets](https://github.com/changesets/changesets): run `pnpm changeset` in every pull request that changes a package. All packages are marked `private` until the first beta, so nothing can be published by mistake.
