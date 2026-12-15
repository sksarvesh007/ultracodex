import { parse } from "smol-toml";
import { codexCommand } from "../src/executable.mjs";
import { createReader } from "../src/footer.mjs";
import { resolve } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createServer } from "node:http";
import { readFile, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("native V2 Codex delegates to independent fresh child threads in a read-only turn", async (t) => {
  const native = process.env.UC_NATIVE_BIN;
  const fail = process.env.UC_FAILURE_TEST === "1";
  const terminal = process.env.UC_TUI_TEST === "1";
  const dir = await mkdtemp(join(tmpdir(), "uc-native-"));
  const env = {
    PATH: process.env.PATH,
    HOME: dir,
    ...(native
      ? { UC_NATIVE_BIN: native, PYTHONPATH: process.env.PYTHONPATH }
      : {}),
    CODEX_HOME: dir,
    SYSTEMROOT: process.env.SYSTEMROOT,
  };
  const run = promisify(execFile);
  const children = [];
  let instructionSeen = false;
  const stages = [];
  const read = createReader(dir);
  let release, during;
  const together = new Promise((resolve) => {
    release = resolve;
  });
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    if (!req.url.endsWith("/responses")) return res.writeHead(404).end();
    const parent = body.includes("parent-only-id");
    if (parent && body.includes("UltraCodex coordination"))
      instructionSeen = true;
    const calls = [];
    const call = (name, call_id, args) => ({
      type: "function_call",
      namespace: "collaboration",
      name,
      call_id,
      arguments: JSON.stringify(args),
    });
    if (!parent) {
      children.push({ body, headers: req.headers });
      if (children.length === 2) {
        during = read(req.headers["x-codex-parent-thread-id"]);
        release();
      }
      await together;
      if (terminal) await new Promise((r) => setTimeout(r, 7000));
    } else if (!body.includes("dispatch-1")) {
      for (const n of [1, 2])
        calls.push(
          call("spawn_agent", "dispatch-" + n, {
            task_name: "worker_" + n,
            message: "independent-" + n,
            fork_turns: "none",
          }),
        );
    } else if (
      (body.match(/child complete/g) ?? []).length < 2 &&
      stages.length < (fail ? 4 : 8)
    )
      calls.push(
        call("wait_agent", "wait-for-agents" + stages.length, {
          timeout_ms: fail ? 1000 : 10000,
        }),
      );
    if (!calls.length)
      calls.push({
        type: "message",
        role: "assistant",
        id: "msg_" + stages.length,
        content: [
          {
            type: "output_text",
            text: parent ? "integrated" : "child complete",
          },
        ],
      });
    stages.push([parent, calls[0].name, body.includes("child complete")]);
    const id = "resp_" + stages.length;
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    if (fail && !parent && body.includes("independent-1")) {
      res.write(
        "data: " +
          JSON.stringify({
            type: "response.failed",
            response: {
              id,
              status: "failed",
              error: {
                type: "invalid_request_error",
                code: "context_length_exceeded",
                message: "fixture length exceeded",
              },
            },
          }) +
          "\n\n",
      );
      res.end();
      return;
    }
    for (const event of [
      { type: "response.created", response: { id } },
      ...calls.map((item) => ({ type: "response.output_item.done", item })),
      { type: "response.completed", response: { id, status: "completed" } },
    ])
      res.write("data: " + JSON.stringify(event) + "\n\n");
    res.end();
  });
  t.after(async () => {
    server.closeAllConnections();
    server.close();
    await rm(dir, { recursive: true, force: true, maxRetries: 6 });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  await writeFile(
    join(dir, "config.toml"),
    `model = "gpt-5.4"
model_provider = "fixture"
[projects.${JSON.stringify(dir)}]
trust_level="trusted"
[model_providers.fixture]
name = "fixture"
base_url = "http://127.0.0.1:${server.address().port}/v1"
wire_api = "responses"
requires_openai_auth = false
supports_websockets = false
`,
  );
  const baseline = await readFile(join(dir, "config.toml"), "utf8");
  await run(process.execPath, ["src/cli.mjs", "install"], { env });
  if (terminal) {
    const { stdout } = await run(
      "python3",
      [
        resolve("scripts/terminal_check.py"),
        "parent-only-id use $ultracodex for parallel review",
      ],
      { env, cwd: dir, timeout: 26000 },
    );
    const clean = stdout.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, "");
    if (native) {
      assert.ok(clean.includes("UC_CLICK_OK"), clean.slice(-750));
      return;
    }
    assert.match(clean, /UltraCodex\s*2\s*running\s*\/subagents/);
    assert.doesNotMatch(clean, /UltraCodex\s*2\s*completed\s*\/subagents/);
    const picker = clean.slice(clean.indexOf("Subagents"));
    for (const marker of ["/root/worker_1", "/root/worker_2", "esc back"])
      assert.ok(picker.includes(marker), marker + clean.slice(-900));
    const afterSession = await readFile(join(dir, "config.toml"), "utf8");
    const expected = afterSession.replace(
      /^.* # ultracodex-managed-v1\n/gm,
      "",
    );
    // The TUI can add preferences inside existing tables. Verify every original
    // value and separately check that uninstall preserves the post-session bytes.
    assert.partialDeepStrictEqual(parse(expected), parse(baseline));
    await run(process.execPath, ["src/cli.mjs", "uninstall"], { env });
    assert.equal(await readFile(join(dir, "config.toml"), "utf8"), expected);
    return;
  }
  const command = codexCommand();
  const request = run(
    command.file,
    [
      ...command.args,
      "--no-daemon",
      "exec",
      "--skip-git-repo-check",
      "--json",
      "--sandbox",
      "read-only",
      "parent-only-id use $ultracodex for parallel review",
    ],
    { cwd: dir, env, timeout: 20000 },
  );
  request.child.stdin.end();
  const { stdout } = await request;
  const events = stdout
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  const spawns = events.filter(
    (e) => e.type === "item.completed" && e.item.tool === "spawn_agent",
  );
  assert.equal(children.length, 2, JSON.stringify({ stages, spawns }));
  assert.equal(spawns.length, 2);
  assert.ok(instructionSeen);
  assert.deepEqual(during, ["running", "running"]);
  assert.deepEqual(
    read(children[0].headers["x-codex-parent-thread-id"]).sort(),
    ["completed", fail ? "failed" : "completed"],
  );
  assert.equal(
    new Set(spawns.flatMap((e) => e.item.receiver_thread_ids)).size,
    2,
  );
  for (const child of children) {
    assert.ok(child.headers["x-codex-parent-thread-id"]);
    assert.ok(child.body.includes("read-only"));
    assert.notEqual(
      child.body.includes("independent-1"),
      child.body.includes("independent-2"),
    );
  }
  assert.ok(
    stages.some(([parent, , result]) => parent && result),
    JSON.stringify(stages),
  );
});
