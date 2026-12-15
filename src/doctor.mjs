import { codexCommand } from "./executable.mjs";
import { spawn, execFileSync } from "node:child_process";
import { createInterface } from "node:readline";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export function checkFooter(dest, home) {
  const uri = "ui://ultracodex/footer";
  const requests = [
    [
      "initialize",
      {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "ultracodex-doctor", version: "1" },
      },
    ],
    ["tools/list", {}],
    [
      "resources/read",
      {
        uri,
        _meta: {
          "com.openai/codex-statusline-state": {
            thread: { model: { display_name: "Codex" } },
          },
        },
      },
    ],
  ];
  const raw = execFileSync(
    process.execPath,
    [join(dest, "scripts", "footer.mjs"), home],
    {
      input:
        requests
          .map(([method, params], id) =>
            JSON.stringify({ jsonrpc: "2.0", id, method, params }),
          )
          .join("\n") + "\n",
      timeout: 5000,
      encoding: "utf8",
    },
  );
  const [, tools, footer] = raw
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line).result);
  if (
    tools?.tools?.[0]?._meta?.["openai/ui"]?.entrypoints?.[0]?.resourceUri !==
      uri ||
    JSON.parse(footer.contents[0].text).type !== "row"
  )
    throw new Error("Footer discovery or rendering failed");
  console.log("MCP status resource discovery and rendering verified.");
}

// Start a real thread without a model turn or access to the user's installed tools.
export async function checkThread() {
  const dir = mkdtempSync(join(tmpdir(), "uc-doctor-"));
  try {
    writeFileSync(
      join(dir, "config.toml"),
      `model = "gpt-5.4"
model_provider = "offline"
[model_providers.offline]
name = "offline"
base_url = "http://127.0.0.1:1/v1"
wire_api = "responses"
requires_openai_auth = false
supports_websockets = false
`,
    );
    const command = codexCommand();
    const child = spawn(command.file, [...command.args, "app-server"], {
      cwd: dir,
      env: {
        PATH: process.env.PATH,
        HOME: dir,
        CODEX_HOME: dir,
        SYSTEMROOT: process.env.SYSTEMROOT,
      },
      stdio: ["pipe", "pipe", "ignore"],
    });
    const closed = new Promise((resolve) => child.once("close", resolve));
    const send = (payload) => child.stdin.write(JSON.stringify(payload) + "\n");
    const timer = setTimeout(() => child.kill("SIGKILL"), 12000);
    let verified = false;
    try {
      const lines = createInterface({ input: child.stdout });
      child.on("error", () => lines.close());
      child.stdin.on("error", () => lines.close());
      send({
        id: 1,
        method: "initialize",
        params: { clientInfo: { name: "ultracodex-doctor", version: "1" } },
      });
      for await (const line of lines) {
        const msg = JSON.parse(line);
        if (!msg.result) continue;
        if (msg.id === 1) {
          send({ method: "initialized" });
          send({
            id: 2,
            method: "thread/start",
            params: {
              ephemeral: true,
              cwd: dir,
              sandbox: "read-only",
              approvalPolicy: "never",
            },
          });
        } else if (msg.id === 2) {
          verified = Boolean(msg.result.thread?.id);
          break;
        }
      }
    } finally {
      child.stdin.end();
      child.kill();
      await closed;
      clearTimeout(timer);
    }
    if (!verified)
      throw new Error("Codex App Server failed to start a read-only thread");
    console.log(
      "Started and closed an isolated headless thread without a model request.",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
