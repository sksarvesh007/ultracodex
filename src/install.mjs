import { codexCommand } from "./executable.mjs";
import { checkThread, checkFooter } from "./doctor.mjs";
import { planFooter } from "./config.mjs";
import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
  rmdirSync,
} from "node:fs";
import { join, dirname } from "node:path";
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";

export const version = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url)),
).version;
const files = [
  "SKILL.md",
  "agents/openai.yaml",
  "scripts/headless.mjs",
  "scripts/workflow.mjs",
  "scripts/footer.mjs",
  "scripts/executable.mjs",
];
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const manifest = ".ultracodex.json";

function validate(dir) {
  const path = join(dir, manifest);
  if (!lstatSync(path, { throwIfNoEntry: false })?.isFile())
    throw new Error("Unmanaged skill directory. Preserving existing files.");
  const record = JSON.parse(readFileSync(path));
  if (
    ![1, 2].includes(record.schema) ||
    record.owner !== "ultracodex-workflows"
  )
    throw new Error("Unsupported installation manifest");
  const managed =
    record.schema === 1
      ? files.filter((file, i) => i < 4 || Object.hasOwn(record.hashes, file))
      : files;
  if (Object.keys(record.hashes).length !== managed.length)
    throw new Error("Unexpected managed file list");
  const entries = readdirSync(dir, { recursive: true });
  const expected = [...managed, manifest, "agents", "scripts"];
  if (entries.length !== expected.length)
    throw new Error("Unexpected or missing skill files");
  for (const entry of entries) {
    const name = entry.replaceAll("\\", "/");
    const stat = lstatSync(join(dir, entry));
    if (
      !expected.includes(name) ||
      stat.isSymbolicLink() ||
      !(name === "agents" || name === "scripts"
        ? stat.isDirectory()
        : stat.isFile())
    )
      throw new Error("Unmanaged skill entry: " + name);
  }
  for (const file of managed)
    if (digest(readFileSync(join(dir, file))) !== record.hashes[file])
      throw new Error("Preserving modified file: " + file);
  return { ...record, managed };
}

function probe() {
  const [major, minor] = process.versions.node.split(".").map(Number);
  if (major < 22 || (major === 22 && minor < 14))
    throw new Error("Node 22.14+ required");
  const command = codexCommand();
  const run = (args) =>
    execFileSync(command.file, [...command.args, ...args], {
      encoding: "utf8",
      timeout: 15000,
      stdio: ["ignore", "pipe", "pipe"],
    });
  const release = run(["--version"]).trim();
  console.log(process.platform, process.arch, process.version, release);
  if (release !== "codex-cli 0.177.4")
    throw new Error("Only Codex CLI 0.177.4 has been exercised");
  const features = run(["features", "list"]);
  if (!/^multi_agent(?:_v2)?\s+\S+\s+true\s*$/m.test(features))
    throw new Error("Enable native Codex agents first");
  if (!run(["exec", "--help"]).includes("--json"))
    throw new Error("Codex exec JSON events unavailable");
  console.log(
    "Native agent feature and exec JSON available. Mouse controls require the experimental patch.",
  );
}

export async function manage(action) {
  const home = process.env.CODEX_HOME || join(homedir(), ".codex");
  const parent = join(home, "skills");
  const dest = join(parent, "ultracodex");
  if (action !== "uninstall") probe();
  if (existsSync(parent) && !lstatSync(parent).isDirectory())
    throw new Error("Expected a real skills directory");
  const installed = existsSync(dest);
  if (installed && !lstatSync(dest).isDirectory())
    throw new Error("Refusing to replace existing skill path");
  const previous = installed && validate(dest);
  if (previous?.schema === 1 && ["doctor", "install"].includes(action))
    throw new Error("Run update to migrate the schema-1 installation.");
  if (action === "doctor") {
    if (!installed) throw new Error("Skill is missing");
    const { record } = planFooter(home, dest, previous);
    console.log(
      record.lines.some((line) => line.includes("status_line_provider"))
        ? "Stock MCP footer configured"
        : "Using existing status settings",
    );
    checkFooter(dest, home);
    await checkThread();
    console.log("Verified managed files for version", previous.version);
    return;
  }
  if (action === "uninstall") {
    if (installed) {
      planFooter(home, dest, previous, true).apply();
      for (const name of [...previous.managed, manifest])
        rmSync(join(dest, name));
      for (const name of ["agents", "scripts", ""]) rmdirSync(join(dest, name));
    }
    console.log("UltraCodex removed. User settings preserved.");
    return;
  }
  if (action === "install" && installed) {
    if (previous.version !== version)
      throw new Error("Use update for a managed installation");
    console.log("Already installed", version);
    return;
  }
  if (action === "update" && !installed) throw new Error("Run install first");
  mkdirSync(parent, { recursive: true });
  const footer = planFooter(home, dest, previous);
  const stage = mkdtempSync(join(home, ".ultracodex-stage-"));
  const backup = join(stage, "previous");
  const next = join(stage, "next");
  const hashes = {};
  try {
    for (const name of files) {
      const data = readFileSync(
        new URL(
          name.startsWith("scripts/")
            ? "./" + name.slice(8)
            : "../skills/ultracodex/" + name,
          import.meta.url,
        ),
      );
      mkdirSync(dirname(join(next, name)), { recursive: true });
      writeFileSync(join(next, name), data, { flag: "wx" });
      hashes[name] = digest(data);
    }
    writeFileSync(
      join(next, manifest),
      JSON.stringify({
        owner: "ultracodex-workflows",
        schema: 2,
        version,
        hashes,
        footer: footer.record,
      }),
    );
    validate(next);
    if (installed) renameSync(dest, backup);
    try {
      renameSync(next, dest);
      try {
        checkFooter(dest, home);
        footer.apply();
        probe();
      } catch (err) {
        try {
          footer.rollback();
        } finally {
          renameSync(dest, next);
        }
        throw err;
      }
    } catch (err) {
      if (installed) renameSync(backup, dest);
      throw err;
    }
    if (installed) {
      const old = validate(backup);
      for (const name of [...old.managed, manifest]) rmSync(join(backup, name));
      for (const name of ["agents", "scripts", ""])
        rmdirSync(join(backup, name));
    }
    console.log(
      "Installed UltraCodex",
      version,
      "Restart Codex to discover $ultracodex.",
    );
  } finally {
    if (!existsSync(backup)) rmSync(stage, { recursive: true, force: true });
    else console.error("Previous installation retained at", backup);
  }
}
