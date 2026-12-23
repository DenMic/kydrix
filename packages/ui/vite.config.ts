import { defineConfig } from "vite";

/** Builds the page of the board. The server in src/ is compiled by TypeScript. */
export default defineConfig({
  root: "src/client",
  base: "./",
  // Images and fonts stay files: the page accepts nothing inline.
  build: {
    outDir: "../../dist/app",
    emptyOutDir: true,
    assetsInlineLimit: 0,
    license: { fileName: "licenses.md" },
  },
});
