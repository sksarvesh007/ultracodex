import {
  lstatSync,
  openSync,
  closeSync,
  fstatSync,
  readSync,
  readdirSync,
  constants,
  realpathSync,
} from "node:fs";
import { join, resolve, sep } from "node:path";
import { homedir } from "node:os";
import { pathToFileURL } from "node:url";
import { createInterface } from "node:readline";

const uri = "ui://ultracodex/footer";
const idPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Rollouts are partitioned by local date. UUIDv7 gives the creation time.
// Check adjacent UTC dates too, so midnight and time-zone changes are harmless.
function locate(home, id) {
  const root = resolve(home, "sessions");
  const epoch = Number.parseInt(id.replaceAll("-", "").slice(0, 12), 16);
  for (const delta of [0, -86400000, 86400000]) {
    const dir = join(
      root,
      ...new Date(epoch + delta).toISOString().slice(0, 10).split("-"),
    );
    try {
      if (!realpathSync(dir).startsWith(realpathSync(home) + sep)) continue;
      const file = readdirSync(dir, { withFileTypes: true }).find(
        (f) =>
          f.isFile() &&
          f.name.startsWith("rollout-") &&
          f.name.endsWith("-" + id + ".jsonl"),
      );
      if (file) return join(dir, file.name);
    } catch {
      continue;
    }
  }
}

// A failed child can leave only a start event on the parent. Consult the
// indexed status column for that exact child and root turn, never its content.
function outcomes(home, s) {
  const statuses = new Map(s.states);
  if (![...statuses.values()].includes("running"))
    return [...statuses.values()];
  let db;
  try {
    const file = join(home, "thread_history_1.sqlite");
    if (!lstatSync(file, { throwIfNoEntry: false })?.isFile())
      return [...statuses.values()];
    const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
    db = new DatabaseSync(file, { readOnly: true, allowExtension: false });
    const latest = db.prepare(
      "SELECT root_turn_id,status FROM thread_turns WHERE thread_id=? ORDER BY rollout_ordinal DESC LIMIT 1",
    );
    for (const [id, status] of statuses) {
      if (status !== "running") continue;
      const row = latest.get(id);
      if (!row?.root_turn_id || row.root_turn_id !== s.roots.get(id)) continue;
      if (row.status === "failed") statuses.set(id, "failed");
      if (row.status === "interrupted") statuses.set(id, "stopped");
    }
  } catch {
    /* Older releases or locked stores can still display the recorded events. */
  } finally {
    db?.close();
  }
  return [...statuses.values()];
}

function observe(s, e) {
  const map = s.states;
  if (e.type !== "event_msg") return;
  const payload = e.payload;
  if (payload?.type === "task_started")
    s.root = payload.root_turn_id ?? payload.turn_id;
  const item = payload?.type === "item_completed" ? payload.item : payload;
  if (!item) return;
  if (item.type === "SubAgentActivity" || item.type === "sub_agent_activity") {
    const state = {
      started: "running",
      completed: "completed",
      interrupted: "stopped",
    }[item.kind];
    if (typeof state === "string" && idPattern.test(item.agent_thread_id)) {
      map.set(item.agent_thread_id, state);
      s.roots.set(item.agent_thread_id, s.root);
    }
  }
  if (
    item.type === "CollabAgentToolCall" ||
    item.type === "collab_agent_spawn_end"
  ) {
    for (const [id, info] of Object.entries(item.agents_states ?? {})) {
      const status = typeof info === "string" ? info : info?.status;
      const state = {
        pending_init: "starting",
        running: "running",
        completed: "completed",
        errored: "failed",
        interrupted: "stopped",
        shutdown: "closed",
      }[status];
      if (typeof state === "string" && idPattern.test(id)) map.set(id, state);
    }
  }
}

export function createReader(home) {
  let session;
  return (id) => {
    if (typeof id !== "string" || !idPattern.test(id)) return [];
    if (session?.id !== id)
      session = {
        id,
        offset: 0,
        states: new Map(),
        roots: new Map(),
        partial: Buffer.alloc(0),
      };
    const s = session;
    s.path ??= locate(home, id);
    if (!s.path) return [];
    let fd;
    try {
      fd = openSync(s.path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
      const stat = fstatSync(fd);
      if (!stat.isFile()) return [];
      if (s.ino !== stat.ino || stat.size < s.offset) {
        s.states.clear();
        s.roots.clear();
        s.root = undefined;
        s.offset = 0;
        s.partial = Buffer.alloc(0);
        s.ino = stat.ino;
      }
      // Never block the TUI on an unbounded history scan.
      const size = Math.min(4 * 1024 * 1024, stat.size - s.offset);
      if (size) {
        const chunk = Buffer.alloc(size);
        const n = readSync(fd, chunk, 0, size, s.offset);
        s.offset += n;
        const data = Buffer.concat([s.partial, chunk.subarray(0, n)]);
        let pos = 0;
        for (
          let end = data.indexOf(10);
          end >= 0;
          end = data.indexOf(10, pos)
        ) {
          try {
            observe(s, JSON.parse(data.toString("utf8", pos, end)));
          } catch {}
          pos = end + 1;
        }
        s.partial =
          data.length - pos > 1024 * 1024
            ? Buffer.alloc(0)
            : Buffer.from(data.subarray(pos));
      }
      if (s.offset < stat.size) return ["Reading session"];
      return outcomes(home, s);
    } catch {
      session = undefined;
      return [];
    } finally {
      if (fd !== undefined) closeSync(fd);
    }
  };
}

export function provider(home) {
  const read = createReader(home);
  return (method, params = {}) => {
    switch (method) {
      case "initialize":
        return {
          protocolVersion: "2025-06-18",
          capabilities: { tools: {}, resources: {} },
          serverInfo: { name: "ultracodex", version: "0.2.0" },
        };
      case "ping":
        return {};
      case "tools/list":
        return {
          tools: [
            {
              name: "statusline",
              title: "UltraCodex",
              description: "Show native agent status in the Codex footer.",
              inputSchema: { type: "object", properties: {} },
              _meta: {
                "openai/ui": {
                  entrypoints: [{ type: "statusline", resourceUri: uri }],
                },
              },
            },
          ],
        };
      case "tools/call":
        if (params.name === "statusline")
          return {
            content: [
              {
                type: "text",
                text: "Use /subagents to open the subagent picker and inspect a worker.",
              },
            ],
          };
        break;
      case "resources/list":
        return {
          resources: [{ name: "footer", uri, mimeType: "application/json" }],
        };
      case "resources/templates/list":
        return { resourceTemplates: [] };
      case "resources/read": {
        if (params.uri !== uri) break;
        const thread =
          params._meta?.["com.openai/codex-statusline-state"]?.thread;
        const visible = read(thread?.id).filter(
          (state) => state !== "completed",
        );
        const counts = new Map();
        for (const status of visible)
          counts.set(status, (counts.get(status) ?? 0) + 1);
        const labels = [
          thread?.model?.display_name || "Codex",
          thread?.agent?.state,
        ];
        if (visible.length) {
          labels.push("UltraCodex");
          for (const [state, n] of counts)
            labels.push(state === "Reading session" ? state : n + " " + state);
          labels.push("/subagents");
        }
        const tree = {
          type: "row",
          props: { gap: 2, rowGap: 0, wrap: "wrap" },
          children: labels
            .filter((x) => typeof x === "string")
            .map((x) => ({ type: "text", children: [x] })),
        };
        return {
          contents: [
            { uri, mimeType: "application/json", text: JSON.stringify(tree) },
          ],
        };
      }
    }
    throw new Error("Unsupported method or resource");
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href
) {
  const handle = provider(
    process.argv[2] || process.env.CODEX_HOME || join(homedir(), ".codex"),
  );
  for await (const line of createInterface({ input: process.stdin })) {
    let id = null;
    try {
      const msg = JSON.parse(line);
      if (msg.id === undefined) continue;
      id = msg.id;
      console.log(
        JSON.stringify({
          jsonrpc: "2.0",
          id,
          result: handle(msg.method, msg.params),
        }),
      );
    } catch {
      console.log(
        JSON.stringify({
          jsonrpc: "2.0",
          id,
          error: { code: -32602, message: "Invalid statusline request" },
        }),
      );
    }
  }
}
