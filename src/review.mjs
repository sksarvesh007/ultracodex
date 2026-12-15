import { spawnSync } from "node:child_process";

function gitAt(cwd) {
  return (args, input) => {
    const result = spawnSync("git", args, {
      cwd,
      input,
      encoding: "utf8",
      timeout: 10000,
      maxBuffer: 4 * 1024 * 1024,
    });
    if (result.status !== 0) throw new Error("Git could not verify " + args[0]);
    return result.stdout;
  };
}

export function captureWorkspace(cwd) {
  const git = gitAt(cwd);
  const root = git(["rev-parse", "--show-toplevel"]).trimEnd();
  const info = git([
    "-C",
    root,
    "--no-optional-locks",
    "status",
    "--porcelain=v2",
    "--branch",
    "--untracked-files=no",
  ]).split("\n");
  const revision = info.find((line) => line.startsWith("# branch.oid "));
  const dirty = new Set(
    git([
      "-C",
      root,
      "--no-optional-locks",
      "status",
      "--porcelain=v1",
      "--no-renames",
      "-z",
      "-uall",
    ])
      .split("\0")
      .filter(Boolean)
      .map((row) => row.slice(3)),
  );
  return { root, revision, dirty };
}

// Only ask Git to parse and check proposals. Application belongs to the lead.
export function review(jobs, cwd, baseline) {
  const git = gitAt(cwd);
  const owners = new Map(),
    problems = [],
    patches = [];
  const { root, revision, dirty } = captureWorkspace(cwd);
  if (baseline) {
    if (baseline.root !== root || baseline.revision !== revision)
      problems.push({ issue: "Workspace revision changed during execution" });
    for (const file of baseline.dirty) dirty.add(file);
  }
  const apply = (args, input) =>
    git(["-C", root, "apply", ...args, "-"], input);
  for (const job of jobs) {
    if (job.status !== "completed") {
      problems.push({ job: job.name, issue: job.status });
      continue;
    }
    const matches = [
      ...job.output.matchAll(
        /^```(?:diff|patch)[ \t]*\r?\n([\s\S]*?)^```[ \t]*\r?$/gm,
      ),
    ];
    if (
      !matches.length &&
      (/^(diff --git |--- |\+\+\+ |```(?:diff|patch))/m.test(job.output) ||
        job.role === "implementation")
    ) {
      problems.push({ job: job.name, issue: "Missing or unframed patch" });
    }
    for (const [, patch] of matches) {
      try {
        if (
          /^(rename |copy |GIT binary patch|Binary files |(?:new file mode|new mode) (?:120000|160000))/m.test(
            patch,
          )
        )
          throw new Error("Unsupported patch kind");
        const records = apply(["--numstat", "-z"], patch)
          .split("\0")
          .filter(Boolean);
        if (!records.length) throw new Error("Empty patch");
        for (const row of records) {
          const file = row.split("\t").slice(2).join("\t");
          if (!file) throw new Error("Missing path");
          const prior = owners.get(file) ?? new Set();
          prior.add(job.name);
          owners.set(file, prior);
          if (dirty.has(file))
            problems.push({ job: job.name, file, issue: "Local changes" });
        }
        apply(["--check"], patch);
        patches.push(patch);
      } catch (error) {
        problems.push({ job: job.name, issue: error.message });
      }
    }
  }
  for (const [file, names] of owners)
    if (names.size > 1)
      problems.push({ file, issue: "Overlapping proposals", jobs: [...names] });
  if (patches.length)
    try {
      apply(["--check"], patches.join("\n"));
    } catch {
      problems.push({ issue: "Combined patch check failed" });
    }
  return {
    files: [...owners.keys()],
    problems,
    reviewRequired: true,
    applied: false,
  };
}
