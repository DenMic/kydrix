# Kit for AI agents

`kydrix init` adds the files that teach Claude Code the Kydrix workflow and enforce it. The kits for Cursor and Copilot do not exist yet.

| Files                                | Purpose                                                                                                               |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `AGENTS.md`, imported by `CLAUDE.md` | the rules, always read by the AI                                                                                      |
| `.claude/settings.json`              | registers the hooks                                                                                                   |
| `.claude/skills/`                    | one skill for each phase, and the commands `/kydrix-status`, `/kydrix-next`, `/kydrix-new-requirement`, `/kydrix-fix` |
| `.claude/agents/`                    | one agent for each phase, with only the tools it needs                                                                |

Skills and agents contain instructions only. The rules are in the CLI, and the hooks call it.

`init` never overwrites a file. In a project that already has a `CLAUDE.md` or a `.claude/settings.json`, it says what to add by hand: until then the guard is not active.

## Hooks

`kydrix hook <name> [project folder]` reads the JSON of Claude Code from its input. The settings start it with `node` from `node_modules/kydrix`, not with `npx`, which is slower and would look for the package on npm when the dependencies are not installed yet.

| Hook         | When                                      | What it does                                                                                      |
| ------------ | ----------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `context`    | a session starts, also after a compaction | tells the AI the phase, the requirement to work on, the folders it can write in and the next step |
| `guard`      | before each write and each command        | blocks what the current phase does not allow                                                      |
| `after-edit` | after an edit in `app/`                   | runs the tests of the requirements in `implements` and gives the result to the AI                 |
| `event`      | after an edit, and when an agent stops    | adds a line to `.kydrix/events.log`                                                               |

## What the guard allows

| Path                                                     | Allowed when                                                |
| -------------------------------------------------------- | ----------------------------------------------------------- |
| `docs/`                                                  | a requirement is in phase 1, or there are none yet          |
| `tests/`                                                 | a requirement of the area of the file is in phase 2         |
| `app/`                                                   | a requirement in the `implements` of the file is in phase 3 |
| `app/`, files without `implements`                       | any requirement is in phase 3                               |
| `.kydrix/`                                               | never: only the CLI writes there                            |
| `AGENTS.md`, `CLAUDE.md`, `.claude/`, `kydrix.config.ts` | never: a person changes them                                |
| a new folder at the top of the project, except `public/` | never: a person creates it                                  |
| other files of the project, and files outside it         | always                                                      |

- The `implements` of the text being written counts too, so a page that is already done can be extended for a new requirement by adding its ID in the same edit.
- A blocked write ends with exit code 2, and the AI reads what was blocked, why and what to do instead. The block is recorded in the event log as `hook.blocked`.
- If the guard itself fails, for example because the state cannot be read, the write is blocked. This needs Claude Code 2.1.295 or later.
- `kydrix confirm` always asks the person for permission, because only a person confirms. The other `npx kydrix` commands and the skills of the phases are allowed in `.claude/settings.json`, once the person trusts the folder.

### Commands of the terminal

The guard reads the commands of Bash and PowerShell. It recognizes redirections, programs that change files (`rm`, `mv`, `cp`, `tee`, `sed -i`, `git checkout`, `Set-Content` and others), also inside `$( )`, `bash -c`, `xargs` and `find -exec`. Code written in the command for another language, such as `node -e`, is blocked when it names a protected path, in every phase.

This is a safety net, not a proof. A script file that changes the tests, or a command built on purpose, can escape it, and tools of MCP servers are not checked. The last defence is the fingerprint of every confirmed requirement and test: if the text changes, `kydrix tests check` and `kydrix verify` are red until a person confirms it again.

## A new requirement

When every requirement is past phase 1, `docs/` is closed. `kydrix reopen <ID>` reopens a requirement to change it. `kydrix reopen <ID> --new` opens phase 1 for a requirement that is not written yet. If it is never written, the next green `kydrix docs check` forgets it. `/kydrix-new-requirement` does this for you.
