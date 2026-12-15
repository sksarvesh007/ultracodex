# UltraCodex

A community project for coordinating independent Codex agents on substantial engineering tasks. It provides a native delegation skill, a live stock Codex footer, a standalone dependency scheduler and an experimental Codex TUI patch. This is an early development build, unaffiliated with OpenAI or Anthropic.

## Install from GitHub

With Git, Node 22.14+, npm and Codex CLI 0.177.4 installed, run this command to install the integration into your Codex home.

```sh
npm exec --yes --package=https://github.com/sksarvesh007/ultracodex/releases/download/v0.1.0/ultracodex-workflows-0.1.0.tgz -- ultracodex install
```

Use the same command with `doctor`, `update` or `uninstall` in place of `install`. For upgrades use the archive URL from the desired [release](https://github.com/sksarvesh007/ultracodex/releases). This is a preview. Only macOS arm64 has been verified locally.

## Local installation

With Node 22.14+, npm, Git and Codex CLI 0.177.4 on PATH, run this from the project directory after npm ci.

```sh
node src/cli.mjs install
```

From a locally built npm archive, the one-command setup is `npm exec --yes --package=./ultracodex-workflows-0.1.0.tgz -- ultracodex install`. Build the archive with `npm pack`. The package has not been published to the npm registry.

Restart Codex and try `$ultracodex review these changes for regressions and missing tests`. The skill asks the lead to delegate independent work, collect evidence, resolve overlaps and verify changes. Use the native subagent view for inspection. The installer adds managed entries in CODEX_HOME/config.toml for native V2 delegation guidance and the local experimental MCP status provider when no settings conflict. An existing V2 setting, explicit opt-out, custom status line or matching server takes precedence. Automatic skill selection depends on Codex and the model.

A stock CLI with durable V2 threads can show the following display-only footer. Completed agents disappear from it. For a clickable macOS session list, this project supports [CodexBar Agent Sessions](docs/CODEXBAR.md), a separate menu-bar app that can focus detected Codex sessions.

```text
gpt-5.4  working  UltraCodex  2 running  /subagents
```

Type `/subagents` to open the worker picker. Use the arrow keys and Enter to inspect a thread. Esc dismisses the picker. CodexBar's menu-bar session list is clickable and focuses detected Codex sessions; it does not show the child-worker hierarchy or task details. The MCP provider reads local session records and displays observed counts. If the footer is already customized the installer preserves it.

Run `node src/cli.mjs doctor`, `node src/cli.mjs update` from a newer checkout or `node src/cli.mjs uninstall`. To expose the short command, run `npm install -g .` and then use `ultracodex install`. Remove the global command with `npm uninstall -g ultracodex-workflows` after removing the skill. No public npm release has been verified. The unrelated npm package named ultracodex is outside this project.

## Clickable terminal footer

Run `ultracodex open` from the project you want to work on. Enter `$ultracodex use two workers to review the latest commit for bugs and missing tests`. While workers are active, left-click the underlined **UltraCodex · 2 Running** label to open **Live subagents**. Use the arrow keys and Enter to inspect a worker. The label disappears when workers finish. Your terminal must forward mouse events. The regular `codex` command and existing sessions keep their own footer.

This requires the launcher from this checkout and a separately built binary. From a clean checkout of openai/codex at `7d22c4b5f26de9ad4dfd0bc0c852686df2ca58d7`, apply the patch and build with the upstream Rust toolchain.

```sh
git apply /path/to/ultracodex/patches/codex-status.patch
cd codex-rs
cargo build --locked --bin codex --profile dev-small --target aarch64-apple-darwin
export UC_NATIVE_BIN="$PWD/target/aarch64-apple-darwin/dev-small/codex"
```

For persistent use on Apple Silicon, copy that executable to `~/.local/share/ultracodex/native/codex`. The launcher uses an embedded server, alternate screen and built-in status provider for this process. It prepends the interactive item to your configured items without rewriting your preferences.

## Standalone graph

Run `ultracodex run graph.json` in a Git workspace. This launches independent Codex processes and can consume account usage. Progress is JSONL on stderr. Stdout contains results and an integration review. Workers use read-only shell permissions. Review configured MCP tools and hooks before use. Run standalone from your own terminal, outside restricted parent sessions.

```json
{
  "limit": 2,
  "timeout": 300000,
  "tasks": [
    {"name":"api","role":"architecture","task":"Trace public entry points"},
    {"name":"tests","role":"testing","task":"Identify missing regression tests"},
    {"name":"review","role":"review","task":"Compare evidence and prioritize fixes","needs":["api","tests"]}
  ]
}
```

The timeout is per worker in milliseconds. Native sessions use Codex's agents.max_concurrent_threads_per_session setting. The standalone graph defaults to three concurrent workers. Proposed changes are checked without application.

See the [architecture diagram](docs/ULTRACODEX_ARCHITECTURE.md), [test record](docs/TESTING.md) and [contributing guide](CONTRIBUTING.md). Only macOS arm64 has been exercised locally. Windows and Linux support are pending validation.

The standalone package is MIT licensed. The source patch carries separate [Apache-2.0 terms](patches/LICENSE) and [upstream attribution](patches/NOTICE).

### Interactive graph controls

Use `ultracodex run graph.json --watch` to view an event-driven task list on a terminal. Arrow keys move the selection. Enter shows the task, thread and an output preview. Ctrl+X cancels the selected worker. Press p to stop admitting new work or resume the queue. Running processes finish normally while the queue is paused. Ctrl+C cancels the graph. This mode restores the terminal on exit and emits the final JSON report on stdout.

Queue pause applies only to the standalone runner. The stock Codex footer and its /subagents picker remain the interface for native sessions. The standalone report's reviewed status means the Git proposal checks ran. Always read its issues and run the project's validation before accepting a change.
