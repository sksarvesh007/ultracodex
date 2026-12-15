import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { review, captureWorkspace } from "../src/review.mjs";
test("review checks combined patches and protects existing changes", async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), "uc-review-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  execFileSync("git", ["init", "-q"], { cwd });
  const proposal = (name, path) => ({
    name,
    status: "completed",
    role: "implementation",
    output: [
      "```diff",
      "diff --git a/" + path + " b/" + path,
      "new file mode 100644",
      "--- /dev/null",
      "+++ b/" + path,
      "@@ -0,0 +1 @@",
      "+ok",
      "```",
    ].join("\n"),
  });
  const a = proposal("one", "a.txt"),
    b = proposal("two", "b.txt");
  assert.deepEqual(review([a, b], cwd).problems, []);
  await assert.rejects(readFile(join(cwd, "a.txt")), { code: "ENOENT" });
  assert.ok(
    review([a, proposal("another", "a.txt")], cwd).problems.some(
      (p) => p.issue === "Overlapping proposals",
    ),
  );
  await writeFile(join(cwd, "a.txt"), "personal");
  assert.ok(review([a], cwd).problems.some((p) => p.issue === "Local changes"));
  assert.equal(await readFile(join(cwd, "a.txt"), "utf8"), "personal");
  assert.ok(review([{ ...b, output: "done" }], cwd).problems.length);
  const baseline = captureWorkspace(cwd);
  await rm(join(cwd, "a.txt"));
  assert.ok(
    review([a], cwd, baseline).problems.some(
      (problem) => problem.issue === "Local changes",
    ),
  );
  assert.equal(review([a], cwd).problems.length, 0);
  assert.ok(
    review([a], cwd, { ...baseline, revision: "previous" }).problems.some(
      (problem) => problem.issue.includes("revision changed"),
    ),
  );
});
