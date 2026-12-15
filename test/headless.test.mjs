import { execFileSync } from "node:child_process";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { headless } from "../src/headless.mjs";
import { runWorkflow } from "../src/workflow.mjs";

test(
  "installed Codex creates independent read-only threads",
  { timeout: 60000 },
  async (t) => {
    const home = await mkdtemp(join(tmpdir(), "ultracodex-"));
    const requests = [];
    let cancel, disconnected;
    const closed = new Promise((resolve) => {
      disconnected = resolve;
    });
    const server = createServer(async (req, res) => {
      let body = "";
      for await (const chunk of req) body += chunk;
      if (!req.url.endsWith("/responses")) return res.writeHead(404).end();
      requests.push(body);
      if (body.includes("hold-request")) {
        res.on("close", disconnected);
        cancel.abort();
        return;
      }
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      const events = [
        { type: "response.created", response: { id: "resp_1" } },
        {
          type: "response.output_item.done",
          item: {
            type: "message",
            id: "msg_1",
            role: "assistant",
            content: [{ type: "output_text", text: "review complete" }],
          },
        },
        {
          type: "response.completed",
          response: { id: "resp_1", status: "completed" },
        },
      ];
      for (const event of events)
        res.write("data: " + JSON.stringify(event) + "\n\n");
      res.end();
    });
    t.after(async () => {
      server.closeAllConnections();
      server.close();
      await rm(home, { recursive: true, force: true, maxRetries: 6 });
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    await writeFile(
      join(home, "config.toml"),
      `model_provider = "fixture"
model = "gpt-5.4"
[model_providers.fixture]
name = "fixture"
base_url = "http://127.0.0.1:${server.address().port}/v1"
wire_api = "responses"
requires_openai_auth = false
supports_websockets = false
`,
    );
    execFileSync(process.execPath, ["src/cli.mjs", "install"], {
      env: { ...process.env, CODEX_HOME: home },
    });
    const launch = headless({ cwd: process.cwd(), home });
    const tasks = ["alpha-unique", "beta-unique"].map((name) => ({
      name,
      role: "review",
      task: name,
    }));
    const results = await runWorkflow(tasks, launch, { timeout: 12000 });
    assert.ok(
      results.every((j) => j.output === "review complete"),
      JSON.stringify(results),
    );
    assert.equal(new Set(results.map((j) => j.thread)).size, 2);
    assert.equal(requests.length, 2);
    assert.ok(requests[0].includes("/ultracodex/SKILL.md"));
    assert.ok(!requests[0].includes('"name":"spawn_agent"'));
    for (const body of requests)
      assert.equal(tasks.filter((t) => body.includes(t.name)).length, 1);
    const chain = await runWorkflow(
      [tasks[0], { ...tasks[1], needs: [tasks[0].name] }],
      launch,
      { timeout: 10000 },
    );
    assert.ok(chain.every((job) => job.status === "completed"));
    assert.ok(requests.at(-1).includes("review complete"));
    assert.ok(!requests.at(-1).includes(chain[0].thread));
    cancel = new AbortController();
    const [cancelled] = await runWorkflow(
      [{ ...tasks[0], task: "hold-request" }],
      launch,
      { signal: cancel.signal, timeout: 5000 },
    );
    assert.equal(cancelled.status, "cancelled");
    assert.ok(cancelled.thread);
    await closed;
    const graph = join(home, "workflow.json");
    await writeFile(graph, JSON.stringify({ tasks, limit: 2 }));
    const result = await promisify(execFile)(
      process.execPath,
      ["src/cli.mjs", "run", graph],
      { env: { ...process.env, CODEX_HOME: home }, timeout: 12000 },
    );
    const report = JSON.parse(result.stdout);
    assert.deepEqual(
      report.jobs.map((job) => job.status),
      ["reviewed", "reviewed"],
    );
    assert.equal(report.integration.applied, false);
    assert.equal(report.integration.reviewRequired, true);
    const events = result.stderr
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    assert.equal(
      events.filter((event) => event.event === "AgentReviewed").length,
      2,
    );
    assert.ok(!result.stderr.includes("review complete"));
  },
);
