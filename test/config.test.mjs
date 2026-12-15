import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  rmSync,
  readFileSync,
  writeFileSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parse } from "smol-toml";
import { planFooter } from "../src/config.mjs";

function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), "uc settings "));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  return {
    file: join(home, "config.toml"),
    plan: (footer, remove = false) =>
      planFooter(
        home,
        join(home, "skills", "ultracodex"),
        footer && { footer },
        remove,
      ),
  };
}
test("respects provider selection, existing status items, explicit opt out and MCP server", (t) => {
  const { file, plan } = fixture(t);
  for (const config of [
    '[tui]\nstatus_line_provider = "default"',
    'tui.status_line = ["model"]',
    "features.tui_extensions_statusline=false",
    '[mcp_servers.ultracodex]\ncommand="custom"',
  ]) {
    writeFileSync(file, config);
    const change = plan();
    change.apply();
    assert.ok(
      change.record.lines.every((line) => line.includes("multi_agent_v2")),
    );
    plan(change.record, true).apply();
    assert.equal(readFileSync(file, "utf8"), config);
  }
});
test("reversible merge retains user changes and never removes an altered setting", (t) => {
  const { file, plan } = fixture(t);
  const original =
    '[tui] # comment\r\nanimations=false\r\n[features]\r\nmulti_agent_v2=true\r\n[mcp_servers.other]\r\ncommand="other"';
  writeFileSync(file, original);
  const change = plan();
  change.apply();
  const installed = readFileSync(file, "utf8");
  assert.equal(parse(installed).tui.status_line_provider.server, "ultracodex");
  assert.equal(parse(installed).mcp_servers.other.command, "other");
  change.rollback();
  assert.equal(readFileSync(file, "utf8"), original);
  change.apply();
  writeFileSync(
    file,
    installed.replace('tool = "statusline"', 'tool = "custom"'),
  );
  assert.throws(() => plan(change.record, true), /changed/);
  writeFileSync(file, installed + "\n# User edit");
  plan(change.record, true).apply();
  assert.equal(readFileSync(file, "utf8"), original + "\n# User edit");
});
test("fresh home is restored and concurrent writes abort the operation", (t) => {
  const { file, plan } = fixture(t);
  const change = plan();
  change.apply();
  plan(change.record, true).apply();
  assert.equal(existsSync(file), false);
  writeFileSync(file, "# personal");
  assert.throws(change.apply, /changed/);
  assert.equal(readFileSync(file, "utf8"), "# personal");
});
