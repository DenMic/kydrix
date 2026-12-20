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
- **Only the CLI writes in `.kydrix/`.** Hooks, skills and the visual suite call the CLI or read its files. They contain no rules of their own.

`react` uses only types from `core`, because it ends up in the browser bundle.

## Releases

Versions and changelogs are managed with [Changesets](https://github.com/changesets/changesets): run `pnpm changeset` in every pull request that changes a package. All packages are marked `private` until the first beta, so nothing can be published by mistake.
