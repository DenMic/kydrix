# Kydrix

Build a website with an AI by describing in plain words what you want.

Kydrix is a layer on top of Vite, React, React Router and Zod. It adds a fixed workflow in four phases (documentation, tests, code, verification), the guards that enforce it, and a kit for Claude Code.

> This is a beta: commands and files can change between versions.

The [Kydrix website](https://kydrix-site.vercel.app/) is built with Kydrix.

## Start

You need Node.js 22.22 or later and [Claude Code](https://code.claude.com).

```bash
npx kydrix@beta init my-site
cd my-site
npm install
npx playwright install chromium
claude
```

`init --site-language it` creates a site in Italian. Claude Code asks whether you trust the folder: the rules of Kydrix work only if you accept.

Then write what you want, for example "I want a contact page with a form". The AI asks what it needs to know, shows you the requirements and the tests, and writes the code only after you confirm them.

`npx kydrix status` shows where you are, and `npx kydrix dev` opens the site.

The documentation is on [GitHub](https://github.com/DenMic/kydrix), where you can also [report a problem](https://github.com/DenMic/kydrix/issues).
