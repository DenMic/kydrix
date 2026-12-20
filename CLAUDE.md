# Kydrix repository

Kydrix is a layer on top of Vite + React, not a rendering engine. This repository contains the framework. See [docs/architecture.md](docs/architecture.md) for the packages and their allowed dependencies.

## Commands

- `pnpm install`: install dependencies (Node.js 22.13 or later)
- `pnpm check`: formatting, type check and build, lint, unit tests. Run it before every commit.
- `pnpm test:e2e`: end-to-end tests. The first time, run `pnpm exec playwright install chromium`.
- `pnpm changeset`: describe a change to a package for the changelog

## Workflow

- Test first: write a failing test, then the minimum code that makes it pass, then refactor with the tests green.
- Never weaken a test, a type or a lint rule to get to green. If a test is wrong, say so.
- A step is done when its gate passes on `examples/contacts`.
- Use what React, React Router, Zod, Vite and Playwright already offer before adding code.
- No abstraction until the same code is needed in three places.

## Language

- Everything in this repository is in English: code, comments, documentation, commit messages.
- Italian appears only as data, for example the Italian aliases of the `.tdl` keywords.

## TypeScript

- No `any`, `as any` or `@ts-ignore`. Use `unknown` and narrow it with a Zod schema or a type guard. `@ts-expect-error` needs a comment that says why.
- No `enum`: use unions of string literals or `as const` objects.
- Derive types from Zod schemas instead of writing them twice.
- `type` for shapes and unions; `interface` only for contracts that plugins extend.
- `readonly` parameters and props. Prefer `map`, `filter` and spread to mutation.
- Exported functions declare their return type.
- States with variants are discriminated unions (`kind` or `ok`), with an exhaustive `switch`.
- Express absence with `undefined` or an optional field, not `null`.

## Functions and modules

- One function does one thing, in about 40 lines. Files stay under 300 lines.
- Three parameters at most; beyond that, pass a named object.
- `async`/`await`, never `.then()` chains. No floating promises.
- Named exports only, except where a tool requires a default export.
- Import order: external libraries, then `@kydrix/*`, then relative paths. No circular imports.
- No side effects at import time. Dates, random IDs and network access are injected, so tests can control them.

## Names

- `camelCase` for variables and functions, `PascalCase` for types and components, `UPPER_SNAKE_CASE` for module constants, `kebab-case` for files.
- Zod schemas end in `Schema`. Booleans start with `is`, `has`, `can` or `should`.
- No abbreviations except universal ones such as `id`, `url` and `db`.

## Errors, logs and comments

- Expected errors are returned values. Exceptions are for unexpected errors.
- Every error shown to the user has a code, a file, a line and the action to take.
- Never leave a `catch` empty: handle the error or rethrow it with `cause`.
- No `console.log`. Never log personal data.
- Comments explain why, not what. Exported functions have one or two lines of TSDoc.
- No commented-out code.

## Tests

- Unit tests use Vitest and sit next to the file they check: `parse-lexicon.test.ts`.
- End-to-end tests use Playwright with web-first assertions. Never use `waitForTimeout`.
- No retries: a flaky test is a bug to fix.
- Code must work the same on Windows, macOS and Linux. Build paths with `node:path` and do not assume `\n` line endings in files written by users.
