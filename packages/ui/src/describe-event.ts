import type { KydrixEvent, Phase } from "@kydrix/core";
import type { Status } from "./board.js";

export type Description = { readonly status: Status; readonly text: string };

const PHASE_NAMES: Readonly<Record<Phase, string>> = {
  1: "Documentation",
  2: "Lexical tests",
  3: "Development",
  4: "Verification",
};

const errorCount = (errors: number): string =>
  errors === 1 ? "1 problem" : `${String(errors)} problems`;

function describeResult(name: string, result: "green" | "red", errors: number): Description {
  const text = result === "green" ? `${name} is green` : `${name} is red: ${errorCount(errors)}`;
  return { status: result, text };
}

function describeCommand(command: string, exitCode: number): Description | undefined {
  // Gates and requirements have events of their own: only what stopped a command is news.
  if (exitCode < 2) return undefined;
  return {
    status: "red",
    text: `kydrix ${command} stopped with exit code ${String(exitCode)}`,
  };
}

type TestEvent = Extract<KydrixEvent, { type: "test.generated" | "test.confirmed" | "test.end" }>;

function describeTest(event: TestEvent): Description {
  switch (event.type) {
    case "test.generated":
      return { status: "yellow", text: `${event.test} written in ${event.data.file}` };
    case "test.confirmed":
      return { status: "green", text: `${event.test} confirmed` };
    case "test.end": {
      const { result, browser } = event.data;
      const status = result === "green" ? "green" : result === "flaky" ? "yellow" : "red";
      return { status, text: `${event.test} is ${result} in ${browser}` };
    }
  }
}

/** One line of the history, or undefined for the events that would only add noise. */
export function describeEvent(event: KydrixEvent): Description | undefined {
  switch (event.type) {
    case "project.created":
      return { status: "grey", text: `Project ${event.data.name} created` };
    case "command.end":
      return describeCommand(event.data.command, event.data.exitCode);
    case "gate.start":
      return { status: "yellow", text: `kydrix ${event.data.gate} started` };
    case "gate.end":
      return describeResult(`kydrix ${event.data.gate}`, event.data.result, event.data.errors);
    case "requirement.phase": {
      const { from, to, reason } = event.data;
      const status = to > from ? "green" : "yellow";
      return { status, text: `${event.req} moved to ${PHASE_NAMES[to]}: ${reason}` };
    }
    case "test.generated":
    case "test.confirmed":
    case "test.end":
      return describeTest(event);
    case "server.started":
      return { status: "grey", text: `Development server started at ${event.data.url}` };
    case "hook.blocked": {
      const { file, reason } = event.data;
      return { status: "red", text: `Blocked a change to ${file}: ${reason}` };
    }
    case "agent.edit":
      return { status: "grey", text: `The agent changed ${event.data.file}` };
    case "error":
      return { status: "red", text: `${event.data.code}: ${event.data.message}` };
    case "command.start":
    case "test.start":
    case "step.start":
    case "step.end":
    case "build.start":
    case "build.end":
    case "agent.stop":
      return undefined;
  }
}
