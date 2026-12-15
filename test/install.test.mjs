import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, readFile, rm, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

test("installer preserves config, extra files and modified skills", async (t) => {
  const home = await mkdtemp(join(tmpdir(), "uc-install-"));
  t.after(() => rm(home, { recursive: true, force: true, maxRetries: 6 }));
  const cmd = (action, code = 0) => {
    const p = spawnSync(process.execPath, ["src/cli.mjs", action], {
      env: { ...process.env, CODEX_HOME: home },
      encoding: "utf8",
    });
    assert.equal(p.status, code, p.stderr);
  };
  const config = join(home, "config.toml");
  const original =
    "# preserve comment\n[agents]\nmax_concurrent_threads_per_session = 2\n";
  await writeFile(config, original);
  const dir = join(home, "skills", "ultracodex");
  const skill = join(dir, "SKILL.md");
  await mkdir(dir, { recursive: true });
  await writeFile(skill, "personal");
  cmd("install", 1);
  assert.equal(await readFile(skill, "utf8"), "personal");
  await rm(dir, { recursive: true });
  cmd("install");
  cmd("doctor");
  cmd("install");
  cmd("update");
  const managed = await readFile(skill);
  await writeFile(skill, "changed");
  cmd("update", 1);
  cmd("uninstall", 1);
  assert.equal(await readFile(skill, "utf8"), "changed");
  await writeFile(skill, managed);
  await writeFile(join(dir, "notes"), "preserve");
  cmd("uninstall", 1);
  assert.equal(await readFile(join(dir, "notes"), "utf8"), "preserve");
  await rm(join(dir, "notes"));
  cmd("uninstall");
  cmd("uninstall");
  assert.equal(await readFile(config, "utf8"), original);
  await assert.rejects(readFile(skill), { code: "ENOENT" });
});

test("upgrade recognizes schema one, migrates scripts and preserves unknown schemas", async (t) => {
  const home = await mkdtemp(join(tmpdir(), "uc-legacy-"));
  t.after(() => rm(home, { recursive: true, force: true, maxRetries: 6 }));
  const run = (action) =>
    spawnSync(process.execPath, ["src/cli.mjs", action], {
      env: { ...process.env, CODEX_HOME: home },
      encoding: "utf8",
    });
  const dir = join(home, "skills", "ultracodex");
  const manifest = join(dir, ".ultracodex.json");
  assert.equal(run("install").status, 0);
  const record = JSON.parse(await readFile(manifest));
  record.schema = 99;
  await writeFile(manifest, JSON.stringify(record));
  assert.equal(run("update").status, 1);
  assert.equal(JSON.parse(await readFile(manifest)).schema, 99);
  record.schema = 1;
  delete record.footer;
  await rm(join(home, "config.toml"));
  for (const name of ["scripts/footer.mjs", "scripts/executable.mjs"]) {
    delete record.hashes[name];
    await rm(join(dir, name));
  }
  await writeFile(manifest, JSON.stringify(record));
  const upgraded = run("update");
  assert.equal(upgraded.status, 0, upgraded.stderr);
  assert.equal(JSON.parse(await readFile(manifest)).schema, 2);
  assert.equal(run("doctor").status, 0);
  assert.equal(run("uninstall").status, 0);
  await assert.rejects(readFile(join(home, "config.toml")), { code: "ENOENT" });
});
