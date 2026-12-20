import { readFileSync } from "node:fs";

const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
  readonly version: string;
};

/** All Kydrix packages share this version. */
export const CLI_VERSION = manifest.version;
