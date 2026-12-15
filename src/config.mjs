import { parse } from "smol-toml";
import { join } from "node:path";
import {
  lstatSync,
  readFileSync,
  writeFileSync,
  renameSync,
  unlinkSync,
} from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { randomUUID } from "node:crypto";

function contents(path) {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat) return null;
  if (!stat.isFile() || stat.nlink !== 1)
    throw new Error("Refusing to edit linked Codex configuration");
  return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
    readFileSync(path),
  );
}

function swap(path, original, next) {
  if (original === next) return;
  if (contents(path) !== original)
    throw new Error("Codex configuration changed during setup");
  if (next === null) {
    unlinkSync(path);
    return;
  }
  const tmp = path + "." + randomUUID();
  try {
    writeFileSync(tmp, next, { flag: "wx", mode: 0o600 });
    if (contents(path) !== original)
      throw new Error("Concurrent Codex configuration update");
    renameSync(tmp, path);
  } finally {
    if (lstatSync(tmp, { throwIfNoEntry: false })) unlinkSync(tmp);
  }
}

const mode =
  "UltraCodex coordination: On substantive engineering requests with independent workstreams, use the ultracodex skill and native agents when authorized. Keep simple tasks local. A child should report to its lead without further delegation. Respect explicit delegation restrictions, permissions and user edits.";
const entries = (dest, home) => [
  [
    "features",
    "multi_agent_v2",
    "{ enabled = true, multi_agent_mode_hint_text = " +
      JSON.stringify(mode) +
      " }",
  ],
  ["features", "tui_extensions_statusline", "true"],
  [
    "tui",
    "status_line_provider",
    '{ server = "ultracodex", tool = "statusline" }',
  ],
  [
    "mcp_servers",
    "ultracodex",
    "{ command = " +
      JSON.stringify(process.execPath) +
      ", args = " +
      JSON.stringify([join(dest, "scripts", "footer.mjs"), home]) +
      " }",
  ],
];

export function planFooter(home, dest, previous, remove = false) {
  const path = join(home, "config.toml");
  const before = contents(path);
  let text = before ?? "";
  const record = previous?.footer ?? { created: before === null, lines: [] };
  parse(text);
  if (remove || previous?.footer) {
    for (const line of record.lines) {
      if (
        typeof line !== "string" ||
        !/^(?:(?:features\.)?(?:tui_extensions_statusline|multi_agent_v2)|(?:tui\.)?status_line_provider|(?:mcp_servers\.)?ultracodex) = /.test(
          line,
        ) ||
        !line.endsWith(" # ultracodex-managed-v1\n") ||
        line.slice(0, -1).includes("\n") ||
        !text.includes(line) ||
        text.indexOf(line) !== text.lastIndexOf(line)
      )
        throw new Error(
          "Managed footer settings changed. Preserving configuration and installation.",
        );
      const start = text.indexOf(line);
      if (start > 0 && text[start - 1] !== "\n")
        throw new Error("Managed setting moved");
      text = text.replace(line, "");
    }
    parse(text);
  }
  if (!remove) {
    record.lines = [];
    const base = parse(text);
    const preserveStatus =
      base.tui?.status_line_provider !== undefined ||
      (base.tui?.status_line !== undefined &&
        process.env.ULTRACODEX_ENABLE_FOOTER !== "1") ||
      base.features?.tui_extensions_statusline === false ||
      base.mcp_servers?.ultracodex !== undefined ||
      base.features?.multi_agent_v2 === false ||
      base.features?.multi_agent_v2?.enabled === false;
    if (preserveStatus) {
      console.log(
        "Preserving configured status line or MCP server. Use /subagents for inspection.",
      );
    }
    const expected = parse(text);
    for (const [section, key, value] of entries(dest, home)) {
      if (base[section]?.[key] !== undefined) continue;
      if (key === "multi_agent_v2") {
        if (
          base.agents?.enabled === false ||
          base.features?.multi_agent === false
        )
          continue;
      } else if (preserveStatus) continue;
      const header = new RegExp(
        "^\\s*\\[\\s*" + section + "\\s*\\][^\\n]*\\n",
        "m",
      ).exec(text);
      const pos = header ? header.index + header[0].length : 0;
      const line =
        (header ? "" : section + ".") +
        key +
        " = " +
        value +
        " # ultracodex-managed-v1\n";
      text = text.slice(0, pos) + line + text.slice(pos);
      record.lines.push(line);
      expected[section] ??= Object.create(null);
      expected[section][key] = parse("entry = " + value).entry;
    }
    if (!isDeepStrictEqual(parse(text), expected))
      throw new Error("Could not safely merge status settings");
  }
  const after = remove && record.created && text === "" ? null : text;
  return {
    record,
    apply: () => swap(path, before, after),
    rollback: () => swap(path, after, before),
  };
}
