---
name: kydrix-develop
description: Writes the minimum React code that makes the lexical tests of one Kydrix requirement pass. Use it when a requirement is in phase 3 or when working in app/.
allowed-tools: Bash(npx kydrix *) PowerShell(npx kydrix *)
---

# Phase 3: development

The code is normal React on Vite and React Router. Kydrix adds only its folders, the `data-kydrix` attributes and the `implements` declarations. Write only in `app/`. The folders, the functions and a complete example are in [code.md](code.md): read it before you write.

1. Run `npx kydrix status` and take one requirement: the one under "Work on".
2. Read the requirement, its tests and the lexicon. Note which pages, elements, entities and actions they need.
3. Create or change the files in the right folder: page, component, data, action, style.
4. Give the fields of an entity the names in brackets in the lexicon: `nome (name)` is `name` in the code. Declare the requirement in the `implements` of every file you touch. When you extend a file of another requirement, add the new ID in the same edit.
5. Put `data-kydrix="<canonical name>"` on every element named in the tests, and visible texts in `app/texts.ts`. `siteName` starts as the name of the folder: write there the name of the site.
6. After each change in `app/` the tests of the requirement run on their own, and you receive the result. While the files are still incomplete, failures are normal.
7. When the tests are green, run `npx kydrix verify --req <ID>` and `npx kydrix build`. Go on to another requirement only when both are green.
8. Tell the person how to see the result: `npx kydrix dev` starts the site, and the page is at the address it prints followed by the URL of the page.

Write nothing that no test asks for, and work on one requirement only. Never change a test: if one looks impossible to satisfy, stop and tell the person why. If an element is missing from the lexicon, go back to phase 1 for that term. Propose new dependencies and changes to `vite.config.ts` to the person, do not add them alone.
