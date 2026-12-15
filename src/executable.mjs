import { statSync } from "node:fs";
import { join, delimiter, isAbsolute } from "node:path";

// Windows npm exposes codex.cmd. Invoke its JS entrypoint with Node directly,
// keeping prompts, paths and config overrides out of the shell.
export function codexCommand(
  executable = "codex",
  platform = process.platform,
  paths = process.env.PATH?.split(delimiter) ?? [],
) {
  if (platform !== "win32" || executable !== "codex")
    return { file: executable, args: [] };
  for (const raw of paths) {
    const dir = raw.replace(/^"|"$/g, "");
    if (!isAbsolute(dir)) continue;
    const binary = join(dir, "codex.exe");
    if (statSync(binary, { throwIfNoEntry: false })?.isFile())
      return { file: binary, args: [] };
    if (!statSync(join(dir, "codex.cmd"), { throwIfNoEntry: false })?.isFile())
      continue;
    const entry = join(
      dir,
      "node_modules",
      "@openai",
      "codex",
      "bin",
      "codex.js",
    );
    if (statSync(entry, { throwIfNoEntry: false })?.isFile())
      return { file: process.execPath, args: [entry] };
  }
  throw new Error(
    "Could not locate codex.exe or the official npm Codex CLI on PATH",
  );
}
