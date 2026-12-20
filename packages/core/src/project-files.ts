import { join } from "node:path";

type ProjectFiles = {
  readonly directory: string;
  readonly state: string;
  readonly confirmations: string;
  readonly events: string;
  readonly lock: string;
  readonly eventsLock: string;
  /** Folder with the screenshots of the last run. */
  readonly report: string;
  readonly reportData: string;
  readonly reportPage: string;
};

/** Paths of the files in .kydrix/ shared by the CLI, the hooks and the visual suite. */
export function projectFiles(projectDir: string): ProjectFiles {
  const directory = join(projectDir, ".kydrix");
  return {
    directory,
    state: join(directory, "state.json"),
    confirmations: join(directory, "confirmations.json"),
    events: join(directory, "events.log"),
    lock: join(directory, "lock"),
    eventsLock: join(directory, "events.lock"),
    report: join(directory, "report"),
    reportData: join(directory, "report", "latest.json"),
    reportPage: join(directory, "report", "index.html"),
  };
}
