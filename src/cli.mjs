#!/usr/bin/env node
import { openNative } from "./open.mjs";
import { readFileSync } from "node:fs";
import { manage, version } from "./install.mjs";
import { monitor } from "./monitor.mjs";
import { review, captureWorkspace } from "./review.mjs";
import { headless } from "./headless.mjs";
import { runWorkflow } from "./workflow.mjs";

const [action = "install", file, flag] = process.argv.slice(2);
try {
  if (action === "version") console.log(version);
  else if (action === "open") openNative(process.argv.slice(3));
  else if (["install", "update", "uninstall", "doctor"].includes(action))
    await manage(action);
  else if (action === "run" && file) {
    const { tasks, limit, timeout } = JSON.parse(readFileSync(file));
    const baseline = captureWorkspace(process.cwd());
    const cancel = new AbortController();
    const stop = () => cancel.abort();
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
    if (flag && flag !== "--watch") throw new Error("Unknown workflow option");
    let integration, jobs;
    const view = flag === "--watch" ? monitor(tasks, cancel) : null;
    try {
      jobs = await runWorkflow(tasks, headless({ cwd: process.cwd() }), {
        gate: view?.gate,
        taskSignals: view?.taskSignals,
        limit,
        timeout,
        signal: cancel.signal,
        inspect: (results) => {
          integration = review(results, process.cwd(), baseline);
          return integration.problems;
        },
        emit:
          view?.emit ??
          (({ event, sequence, at, id, name, thread, status, progress }) =>
            console.error(
              JSON.stringify({
                event,
                sequence,
                at,
                id,
                name,
                thread,
                status,
                progress,
              }),
            )),
      });
    } finally {
      view?.close();
      process.off("SIGINT", stop);
      process.off("SIGTERM", stop);
    }
    console.log(JSON.stringify({ jobs, integration }, null, 2));
    if (integration.problems.length) process.exitCode = 1;
    if (jobs.some((j) => j.status !== "reviewed")) process.exitCode = 1;
  } else
    throw new Error(
      "Expected open [codex options], install, update, uninstall, doctor, version or run <graph.json> [--watch]",
    );
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
