<p align="center">
  <img src="docs/images/logo.png" alt="Kydrix, AI-guided web framework" width="480">
</p>

# Kydrix

A framework for building websites with an AI, guided by someone who describes in plain words what they want.

Kydrix is not a new rendering engine: it is a layer on top of **Vite + React** with TypeScript, **React Router** and **Zod**. It adds what vibecoding lacks: a fixed workflow (documentation, tests, code, verification), the guards that enforce it, and a kit for AI agents.

> **Status: beta.** Only `init`, `status`, `docs check`, `tests check`, `confirm`, `reopen`, `dev`, `build`, `verify`, `report` and the kit for Claude Code work so far, and the beta is on npm as `kydrix@beta`. The other commands and examples below describe the intended behavior.

The [Kydrix website](https://kydrix-site.vercel.app/) is built with Kydrix: it was made from an empty project with the beta, through Claude Code.

## Why

AI writes code quickly, but without a stable reference the project drifts and requirements get lost. In Kydrix the documentation is the source of truth, and the tests are the contract the code must honor. Requirement, test, code and result are linked by an identifier, for example `REQ-CONT-01`.

## The 4-phase workflow

Each phase ends with an automatic check (gate): you move on to the next one only when it is green.

| Phase            | What it produces                     | Folder            | Gate                 |
| ---------------- | ------------------------------------ | ----------------- | -------------------- |
| 1. Documentation | vision, lexicon, pages, requirements | `docs/`           | `kydrix docs check`  |
| 2. Lexical tests | `.tdl` tests written as sentences    | `tests/lexical/`  | `kydrix tests check` |
| 3. Development   | pages, components, data, actions     | `app/`            | `kydrix build`       |
| 4. Verification  | results and requirement coverage     | `.kydrix/report/` | `kydrix verify`      |

If a test fails, you go back to development. If a requirement is wrong, you go back to the documentation.

## Quick start

```bash
npx kydrix@beta init my-site
cd my-site
npm install
npx playwright install chromium
claude
```

`init` creates the project structure, the rules for the AI (`AGENTS.md`) and the kit for the chosen agent: Claude Code for now, Cursor and Copilot later.

## Lexical tests

A test reads like a specification and runs in the browser with Playwright:

```text
TEST T-CONT-02 "Invalid email"
  COVERS REQ-CONT-01 criterion 2
  AS Visitor
  GIVEN I open the page "Contacts"
  WHEN I type "mario@" in the field "Email"
  AND I press the button "Send"
  THEN I see the text "Enter a valid email"
```

Quoted terms that are not input values must exist in the project lexicon. In the code, elements are found through the `data-kydrix` attribute. Keywords are in English, with Italian aliases that can be enabled in the configuration.

## Main commands

| Command                 | What it does                                                        |
| ----------------------- | ------------------------------------------------------------------- |
| `kydrix init <name>`    | creates a project                                                   |
| `kydrix status`         | shows the phase, the requirements and the next step                 |
| `kydrix docs check`     | validates the documentation                                         |
| `kydrix tests generate` | has the AI draft the tests                                          |
| `kydrix tests check`    | validates the tests and checks that they are red before development |
| `kydrix confirm <ID>`   | records the confirmation of requirements or tests                   |
| `kydrix reopen <ID>`    | takes a requirement back to phase 1; with `--new`, opens a new one  |
| `kydrix dev`            | starts the development server                                       |
| `kydrix build`          | builds the app and checks requirements and lexicon                  |
| `kydrix verify`         | runs the tests and writes the report                                |
| `kydrix report`         | opens the report with the coverage matrix                           |
| `kydrix ui`             | opens the board of the project in the browser                       |

## AI agent kit

- **Hooks**: block writes that are out of phase. During development, for example, the AI cannot edit a test to make it pass.
- **Skills**: teach the AI how to work in each phase.
- **Agents**: separate the roles, so whoever writes the tests is not the one writing the code.
- **Commands**: `/kydrix-status`, `/kydrix-next`, `/kydrix-new-requirement` and `/kydrix-fix`.

Details are in [docs/agent-kit.md](docs/agent-kit.md).

## Visual suite

`kydrix ui` opens a board in the browser, with the four phases and the requirements in each one. It follows the project in real time, while the AI works in Claude Code or you run commands in the terminal.

- A colored shape shows the status: green is passed, yellow is in progress or waiting for you, red is to fix, grey is not started.
- **Next step** says what to do now, and runs the gate when it is time.
- Open a requirement to read its criteria and its tests, with the sentence that failed and the screenshot.
- **History** lists what happened, the most recent first.
- Drag a card to an earlier phase to reopen it: the board asks first, and it always goes back to Documentation. A card never goes forward by hand, because only a green gate can move it. Drop it there and the board says what is missing.
- Read a requirement or its tests, then confirm them with **I read it, confirm**.
- Drag the cards of a phase to put them in order, and use **Add note** for your own reminders. Both stay in your browser, and the project does not know them.

### Chat with the agent

The chat beside the board works with the [Claude Code](https://code.claude.com) installed on your computer, with the account you already use there. Kydrix has no keys to set and never sees your login. The messages count towards the limits of your Claude plan, as in the terminal.

- Drag the left edge of the chat to make it wider or narrower. **»** hides it, and the strip that stays says when the agent works or waits for you.
- Write what you want, or pick a command such as `/kydrix-next`. **Stop** interrupts the agent, and the next message goes on from there.
- Drag a card or a test to the chat to talk about it. **Ask the agent** in an open requirement does the same, and a red test has **Ask the agent to fix it**.
- When the agent needs a permission, the chat shows what it wants to do and waits for you. Only you can confirm a requirement or a test.
- **Edit files without asking me each time** lets the agent write the files without a question for each one. The rules of the phases still apply.
- The conversations stay on your computer, in `node_modules/.cache/kydrix/`. The chat goes on from the last one, and **Older chats** has the others.

The board changes the project only by running the same commands you use in the terminal, or through the agent. It is visible only from your computer. Each project has its own address, so the browser finds its notes again. Use `--port` to choose the port and `--no-open` to not open the browser.

## Development

You need Node.js 22.22 or later and [pnpm](https://pnpm.io/installation).

```bash
pnpm install
pnpm check
```

The packages are described in [docs/architecture.md](docs/architecture.md), the coding rules in [CLAUDE.md](CLAUDE.md). The reference project is [examples/contacts](examples/contacts/README.md).

## License

[MIT](LICENSE)
