import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { runWorkflow } from "../src/workflow.mjs";

const task = (name, ...needs) => ({ name, role: "review", task: name, needs });

test("bounds parallel work and forwards only requested results", async () => {
  let active = 0,
    peak = 0;
  const jobs = await runWorkflow(
    [task("a"), task("b"), task("c"), task("d", "b")],
    async ({ job, inputs, started }) => {
      started(job.name);
      peak = Math.max(peak, ++active);
      await delay(5);
      active--;
      assert.deepEqual(
        inputs,
        job.name === "d" ? [{ name: "b", output: "b" }] : [],
      );
      return job.name;
    },
    { limit: 2 },
  );
  assert.equal(peak, 2);
  assert.ok(jobs.every((j) => j.status === "completed"));
});

test("rejects cycles before launch", async () => {
  await assert.rejects(runWorkflow([task("x", "y"), task("y", "x")]), /cyclic/);
});

test("timeout cancels dependents and leaves siblings intact", async () => {
  const jobs = await runWorkflow(
    [task("a", "b"), task("b"), task("c")],
    async ({ job, started, signal }) => {
      started(job.name);
      if (job.name === "b") await delay(1000, null, { signal });
      return "ok";
    },
    { timeout: 20 },
  );
  assert.deepEqual(
    jobs.map((j) => j.status),
    ["cancelled", "failed", "completed"],
  );
});

test("dependency wait, progress and proposal review have ordered events", async () => {
  const log = [];
  const jobs = await runWorkflow(
    [task("x"), task("y", "x")],
    async ({ job, started, progress }) => {
      started(job.name);
      progress("reading");
      return "result";
    },
    {
      emit: (ev) => log.push(ev),
      inspect: async (snapshot) => {
        assert.ok(snapshot.every((job) => job.status === "completed"));
        return [{ job: "y", issue: "conflict" }];
      },
    },
  );
  assert.deepEqual(
    log.map((e) => e.sequence),
    log.map((_, i) => i + 1),
  );
  assert.deepEqual(
    log.filter((e) => e.name === "y").map((e) => e.event),
    [
      "AgentCreated",
      "AgentQueued",
      "AgentWaiting",
      "AgentInitializing",
      "AgentStarted",
      "AgentProgressUpdated",
      "AgentCompleted",
      "AgentReviewing",
      "AgentReviewed",
    ],
  );
  assert.deepEqual(
    jobs.map((j) => j.issues.length),
    [0, 1],
  );
  assert.ok(
    jobs.every((j) => j.reviewed >= j.finished && j.finished >= j.started),
  );
});
test("targeted cancellation leaves independent workers alive", async () => {
  const cancel = new AbortController();
  const jobs = await runWorkflow(
    [task("a"), task("b", "a"), task("c")],
    async ({ job, started, signal }) => {
      started(job.name);
      if (job.name === "a") cancel.abort();
      signal.throwIfAborted();
      return "done";
    },
    { taskSignals: new Map([["a", cancel.signal]]) },
  );
  assert.deepEqual(
    jobs.map((j) => j.status),
    ["cancelled", "cancelled", "completed"],
  );
});
test("rejects duplicate threads and waits for cleanup on observer failure", async () => {
  const jobs = await runWorkflow(
    [task("a"), task("b")],
    async ({ started }) => {
      started("duplicate");
      return "output";
    },
  );
  assert.equal(jobs[1].status, "failed");
  let cleaned = false;
  await assert.rejects(
    runWorkflow(
      [task("a")],
      async ({ started, signal }) => {
        try {
          started("x");
          signal.throwIfAborted();
          return "done";
        } finally {
          cleaned = true;
        }
      },
      {
        emit: (e) => {
          if (e.status === "running") throw new Error("observer failed");
        },
      },
    ),
    /observer failed/,
  );
  assert.ok(cleaned);
});
