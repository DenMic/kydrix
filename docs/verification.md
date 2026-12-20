# Verification

Phase 4 of a Kydrix project. `kydrix verify` runs the [lexical tests](lexical-tests.md) in a real browser and links every result to a requirement. `kydrix verify --req REQ-CONT-01` runs only the tests of one requirement.

## What happens

1. The documentation and the tests are checked again, with their confirmations.
2. The app is built, with the checks of `kydrix build`.
3. Every test becomes a [Playwright](https://playwright.dev) test. Each Playwright worker starts the production server with its own database, which is emptied before every test. Your development database is never touched.
4. A test stops at its first step that is not true. Kydrix saves a screenshot and what the page shows.
5. When every test of a requirement is green, the requirement moves to phase 4. A requirement of phase 4 that is no longer green goes back to phase 3.

The first time, install the browser. If it is missing, `kydrix verify` prints the command with the right version.

## Results

| Result            | Meaning                                            | What to do                          |
| ----------------- | -------------------------------------------------- | ----------------------------------- |
| `green`           | every step is true                                 | nothing                             |
| `red`             | a step is false, or an action is not possible      | correct the app                     |
| `missing-element` | no element has the `data-kydrix` value of the step | add the element or the attribute    |
| `invalid`         | the test is wrong, not confirmed or cannot run     | correct the test and run the checks |
| `flaky`           | the test failed, then passed when it was repeated  | find the cause; never skip the test |

A test that fails runs again, twice by default, only to tell `red` from `flaky`. `kydrix verify --no-retries` never repeats a test: it is faster, but a flaky test looks red. The hook that runs after each change of the AI uses it. A flaky test never opens the gate. At most two browsers run at the same time.

## Report

`kydrix report` opens `.kydrix/report/index.html`: the coverage of every criterion, then the steps of every test. Programs read `latest.json` in the same folder. The report describes the last run only, so after `--req` the other requirements appear as not run.

## Steps that use data

- `there is a "Message" with email "..."` in `GIVEN` creates the entity before the page is used. Kydrix finds its schema in `app/data/` and fills in the other fields with simple values. If it cannot guess a valid value, the test is `invalid`.
- In `THEN`, the same step and the steps that count entities read the database, not the page.
- `I am signed in as "..."` cannot run yet, because Kydrix has no sign-in. `AS` is only a description for now.

## Settings

In `kydrix.config.ts`, under `test`:

| Setting     | Default        | Meaning                                  |
| ----------- | -------------- | ---------------------------------------- |
| `browsers`  | `["chromium"]` | also `"firefox"` and `"webkit"`          |
| `timeoutMs` | `5000`         | how long a step waits before it fails    |
| `retries`   | `2`            | how many times a failed test is repeated |
