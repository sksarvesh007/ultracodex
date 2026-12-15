import { test } from "node:test";
import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { setImmediate as tick } from "node:timers/promises";
import { monitor, admissionGate } from "../src/monitor.mjs";
import { runWorkflow } from "../src/workflow.mjs";

const tasks = ["alpha", "beta"].map((name) => ({
  name,
  task: "inspect " + name,
  role: "review",
}));
test("queue pause retains results, resume starts only pending tasks, abort wakes pause", async () => {
  const gate = admissionGate();
  const startedJobs = [];
  const launch = async ({ job, started }) => {
    started(job.name);
    startedJobs.push(job.name);
    if (job.name === "alpha") gate.toggle();
    return "done";
  };
  const run = runWorkflow(tasks, launch, { limit: 1, gate });
  await tick();
  assert.deepEqual(startedJobs, ["alpha"]);
  gate.toggle();
  const results = await run;
  assert.deepEqual(
    results.map((j) => j.output),
    ["done", "done"],
  );
  assert.deepEqual(startedJobs, ["alpha", "beta"]);
  gate.toggle();
  const controller = new AbortController();
  const paused = runWorkflow(tasks, launch, {
    signal: controller.signal,
    gate,
  });
  controller.abort();
  assert.ok((await paused).every((j) => j.status === "cancelled"));
});
test("keyboard selection, details, safe output, target stop and cleanup", async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  Object.assign(input, {
    isTTY: true,
    isRaw: false,
    setRawMode(value) {
      this.isRaw = value;
    },
  });
  Object.assign(output, { isTTY: true, columns: 110, rows: 18 });
  const controller = new AbortController();
  const view = monitor(tasks, controller, input, output);
  try {
    for (const job of tasks)
      view.emit({
        ...job,
        created: Date.now(),
        status: "running",
        progress: "\x1b[31m",
      });
    input.write("\x1b[B");
    input.write("\r");
    await tick();
    const rendered = output.read().toString();
    assert.ok(rendered.includes("inspect beta"));
    assert.ok(!rendered.includes("\x1b[31m"));
    input.write("\x18");
    assert.ok(view.taskSignals.get("beta").aborted);
    assert.ok(!view.taskSignals.get("alpha").aborted);
    input.write("p");
    assert.ok(view.gate.paused);
    input.write("\x03");
    assert.ok(controller.signal.aborted);
  } finally {
    view.close();
  }
  assert.equal(input.isRaw, false);
  assert.ok(output.read().toString().includes("\x1b[?1049l"));
});
