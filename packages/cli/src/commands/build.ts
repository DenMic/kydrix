import { buildProject } from "../build-project.js";
import { EXIT, type Command } from "../command.js";
import { changeProject } from "../record-command.js";

/** Checks the code against the lexicon and builds the app with Vite. */
export const buildCommand: Command = {
  name: "build",
  usage: "build",
  summary: "check the code against the lexicon and build the app",
  maxArguments: 0,
  run: (context) =>
    changeProject(context, { command: "build", args: [] }, async (project) => {
      const { dir, state } = project;
      const errors = await buildProject(dir, project);
      if (errors.length === 0) {
        return { exitCode: EXIT.ok, lines: ["The app is ready in build/."], state };
      }
      const lines = ["The app was not built."];
      return { exitCode: EXIT.red, lines, errors, state, nextStep: "kydrix build" };
    }),
};
