import { accessSync, constants, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import { spawnSync } from "node:child_process";
import { parse } from "smol-toml";

export function openNative(args) {
  const binary =
    process.env.UC_NATIVE_BIN ||
    join(homedir(), ".local/share/ultracodex/native/codex");
  if (!isAbsolute(binary))
    throw new Error("UC_NATIVE_BIN must be an absolute path");
  try {
    accessSync(binary, constants.X_OK);
  } catch {
    throw new Error(
      "Missing patched Codex executable. Set UC_NATIVE_BIN to its absolute path.",
    );
  }
  const home = process.env.CODEX_HOME || join(homedir(), ".codex");
  let items;
  try {
    items = parse(readFileSync(join(home, "config.toml"), "utf8")).tui
      ?.status_line;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const status = [
    ...new Set([
      "ultra-codex",
      ...(items ?? ["model-with-reasoning", "current-dir"]),
    ]),
  ];
  const flags = [
    "--no-daemon",
    "-c",
    'tui.status_line_provider="default"',
    "-c",
    "tui.status_line=" + JSON.stringify(status),
    "-c",
    "features.tui_workspace=true",
    "-c",
    'tui.alternate_screen="always"',
    ...args,
  ];
  if (process.execve && process.platform !== "win32")
    process.execve(binary, [binary, ...flags], process.env);
  const result = spawnSync(binary, flags, { stdio: "inherit" });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
