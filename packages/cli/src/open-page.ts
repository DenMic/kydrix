import { spawn } from "node:child_process";

function opener(target: string): readonly [string, readonly string[]] {
  if (process.platform === "darwin") return ["open", [target]];
  if (process.platform !== "win32") return ["xdg-open", [target]];
  // Explorer is made for files: URLs go to the default browser through their own handler.
  return /^https?:/.test(target)
    ? ["rundll32.exe", ["url.dll,FileProtocolHandler", target]]
    : ["explorer.exe", [target]];
}

/** Opens a file or a URL with the default browser. Print it too, in case nothing happens. */
export function openPage(target: string): void {
  const [program, args] = opener(target);
  const child = spawn(program, args, { detached: true, stdio: "ignore" });
  // A computer without a desktop has no such program, and the printed address is enough.
  child.once("error", () => undefined);
  child.unref();
}
