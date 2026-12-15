import { randomUUID } from "node:crypto";

const transitions = {
  created: ["queued"],
  queued: ["waiting", "initializing", "cancelled"],
  waiting: ["initializing", "cancelled"],
  initializing: ["running", "failed", "cancelled"],
  running: ["running", "completed", "failed", "cancelled"],
  completed: ["reviewing"],
  reviewing: ["reviewed", "failed"],
};
const events = {
  created: "AgentCreated",
  queued: "AgentQueued",
  waiting: "AgentWaiting",
  initializing: "AgentInitializing",
  running: "AgentStarted",
  completed: "AgentCompleted",
  cancelled: "AgentCancelled",
  failed: "AgentFailed",
  reviewing: "AgentReviewing",
  reviewed: "AgentReviewed",
};

export async function runWorkflow(
  tasks,
  launch,
  {
    limit = 3,
    timeout = 600000,
    signal,
    taskSignals = new Map(),
    gate,
    inspect,
    emit = () => {},
  } = {},
) {
  if (
    !Array.isArray(tasks) ||
    !tasks.length ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 64 ||
    !Number.isInteger(timeout) ||
    timeout < 1 ||
    timeout > 2147483647
  )
    throw new Error("Invalid concurrency or timeout");
  const jobs = new Map();
  for (const { name, role, task, needs = [] } of tasks) {
    if (
      ![name, role, task].every((x) => typeof x === "string" && x.trim()) ||
      jobs.has(name) ||
      !Array.isArray(needs) ||
      new Set(needs).size !== needs.length
    )
      throw new Error("Invalid task definition");
    jobs.set(name, {
      id: randomUUID(),
      name,
      role,
      task,
      needs: [...needs],
      created: Date.now(),
    });
  }
  const checked = new Set();
  function check(job, path) {
    if (!job || path.has(job)) throw new Error("Unknown or cyclic dependency");
    if (checked.has(job)) return;
    path.add(job);
    for (const key of job.needs) check(jobs.get(key), path);
    path.delete(job);
    checked.add(job);
  }
  for (const job of jobs.values()) check(job, new Set());

  const threads = new Set();
  let sequence = 0;
  const observerFailure = new AbortController();
  let observerError;
  function update(job, status, fields = {}) {
    const previous = job.status;
    if (
      previous ? !transitions[previous]?.includes(status) : status !== "created"
    )
      throw new Error("Invalid lifecycle transition");
    const event =
      previous === "running" && status === "running"
        ? "AgentProgressUpdated"
        : events[status];
    Object.assign(job, fields, { status });
    if (!observerFailure.signal.aborted) {
      try {
        emit({
          ...structuredClone(job),
          event,
          sequence: ++sequence,
          at: Date.now(),
        });
      } catch (err) {
        observerError = err;
        observerFailure.abort(err);
      }
    }
  }
  const running = new Map();
  const pending = new Set(jobs.values());
  const stops = new Map();
  for (const job of pending) {
    stops.set(
      job,
      AbortSignal.any(
        [signal, taskSignals.get(job.name), observerFailure.signal].filter(
          Boolean,
        ),
      ),
    );
    update(job, "created");
    update(job, "queued");
    if (job.needs.length)
      update(job, "waiting", { progress: "Waiting for dependencies" });
  }
  async function execute(job, inputs) {
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(new Error("Timeout")),
      timeout,
    );
    const stop = AbortSignal.any([stops.get(job), controller.signal]);
    update(job, "initializing", { progress: null });
    try {
      stop.throwIfAborted();
      const output = await launch({
        job: structuredClone(job),
        inputs,
        signal: stop,
        started(thread) {
          if (
            typeof thread !== "string" ||
            !thread.trim() ||
            threads.has(thread) ||
            job.status !== "initializing"
          )
            throw new Error("Invalid session");
          threads.add(thread);
          update(job, "running", { thread, started: Date.now() });
        },
        progress(message) {
          if (job.status === "running")
            update(job, "running", { progress: message });
        },
      });
      stop.throwIfAborted();
      if (!job.thread || typeof output !== "string" || !output.trim())
        throw new Error("Missing session or output");
      update(job, "completed", { output, finished: Date.now() });
    } catch (error) {
      update(job, stops.get(job).aborted ? "cancelled" : "failed", {
        error: String(stop.reason ?? error),
        finished: Date.now(),
      });
    } finally {
      clearTimeout(timer);
    }
  }
  const halted = AbortSignal.any(
    [signal, observerFailure.signal].filter(Boolean),
  );
  while (pending.size || running.size) {
    if (gate?.paused && pending.size && !halted.aborted) {
      await gate.wait(halted);
      continue;
    }
    for (const job of pending) {
      const deps = job.needs.map((key) => jobs.get(key));
      if (
        stops.get(job).aborted ||
        deps.some((d) => ["failed", "cancelled"].includes(d.status))
      ) {
        pending.delete(job);
        update(job, "cancelled", {
          finished: Date.now(),
          error: stops.get(job).aborted
            ? "Cancelled"
            : "Dependency unavailable",
        });
      } else if (
        running.size < limit &&
        deps.every((d) => d.status === "completed")
      ) {
        pending.delete(job);
        const inputs = deps.map(({ name, output }) => ({ name, output }));
        running.set(
          job,
          execute(job, inputs).finally(() => running.delete(job)),
        );
      }
    }
    if (running.size) await Promise.race(running.values());
  }
  if (observerFailure.signal.aborted) throw observerError;
  const results = [...jobs.values()];
  if (inspect) {
    const snapshot = structuredClone(results);
    for (const job of results)
      if (job.status === "completed") update(job, "reviewing");
    const findings = await inspect(snapshot);
    if (!Array.isArray(findings)) throw new Error("Expected review findings");
    for (const job of results) {
      if (job.status !== "reviewing") continue;
      const issues = findings.filter(
        (f) =>
          f.job === job.name ||
          f.jobs?.includes(job.name) ||
          (!f.job && !f.jobs),
      );
      update(job, "reviewed", { reviewed: Date.now(), issues });
    }
    if (observerFailure.signal.aborted) throw observerError;
  }
  return results;
}
