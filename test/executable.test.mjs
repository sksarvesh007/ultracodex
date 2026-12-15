import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { codexCommand } from "../src/executable.mjs";
test("Windows discovery keeps a path containing spaces out of a shell", (t) => {
  const path = mkdtempSync(join(tmpdir(), "with spaces "));
  t.after(() => rmSync(path, { recursive: true, force: true }));
  const entry = join(
    path,
    "node_modules",
    "@openai",
    "codex",
    "bin",
    "codex.js",
  );
  mkdirSync(dirname(entry), { recursive: true });
  writeFileSync(entry, "");
  const find = () => codexCommand("codex", "win32", [".", path]);
  assert.throws(find, /Could not locate/);
  writeFileSync(join(path, "codex.cmd"), "");
  assert.deepEqual(find(), { file: process.execPath, args: [entry] });
  const file = join(path, "codex.exe");
  writeFileSync(file, "");
  assert.deepEqual(find(), { file, args: [] });
});
