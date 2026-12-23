#!/usr/bin/env node
import { randomBytes } from "node:crypto";
import { text } from "node:stream/consumers";
import { main } from "./main.js";

const { exitCode, stdout, stderr } = await main(process.argv.slice(2), {
  cwd: process.cwd(),
  now: () => new Date(),
  newRunId: () => `r_${randomBytes(4).toString("hex")}`,
  readInput: () => (process.stdin.isTTY ? Promise.resolve("") : text(process.stdin)),
  print: (line) => {
    process.stdout.write(`${line}\n`);
  },
});
process.stdout.write(stdout);
process.stderr.write(stderr);
// Setting the code instead of calling exit() lets Node finish writing the output.
process.exitCode = exitCode;
