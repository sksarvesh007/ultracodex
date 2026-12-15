# UltraCodex

**Give Codex two reviewers and get one prioritized report.** Ask one agent to find regressions and another to look for missing tests. Inspect either thread while it runs, then let the lead pair each finding with a test.

[![CI](https://github.com/sksarvesh007/ultracodex/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/sksarvesh007/ultracodex/actions/workflows/ci.yml) · [Releases](https://github.com/sksarvesh007/ultracodex/releases) · [Quick start](#quick-start) · [Clickable footer](#clickable-footer) · [Repeatable workflows](#repeatable-workflows)

![Illustrated native preview. Clicking UltraCodex · 2 Running opens Live subagents with two worker threads.](docs/assets/picker.gif)

*Illustration of the optional patched terminal on Apple Silicon. In the standard Codex CLI, type `/subagents` to inspect workers.*

## Quick start

Use a terminal with Git, Node.js 22.14 or newer, npm and an authenticated Codex CLI on your PATH. This preview was tested with Codex CLI 0.177.4. Each worker can consume Codex usage.

```sh
npm install --global https://github.com/sksarvesh007/ultracodex/releases/download/v0.2.0/ultracodex-workflows-0.2.0.tgz
ultracodex install
ultracodex doctor
```

The archive comes from this project's [GitHub release](https://github.com/sksarvesh007/ultracodex/releases/tag/v0.2.0). The npm registry package named `ultracodex` is unrelated.

Open a **new** `codex` session in a Git project. Paste this into the Codex prompt.

```text
$ultracodex Review the latest commit with two independent workers.
One checks behavior changes. The other looks for missing tests.
Return one ranked list with file paths, evidence and a test for each risk.
Do not edit files.
```

Type `/subagents` while the workers are running. Select a thread with ↑ or ↓, press Enter to inspect it and Esc to close the picker. On compatible setups the stock footer shows `UltraCodex  2 running  /subagents`. Completed workers drop out of the count.

The skill asks the lead to delegate independent tasks, check the evidence and resolve conflicting proposals. Your model, permissions and agent limits determine what actually runs. Simple requests can stay with the lead.

| What you want | Start with | How to follow progress |
| --- | --- | --- |
| An interactive review | `codex` then `$ultracodex` | `/subagents` and a display-only footer |
| A clickable worker list | `ultracodex open` after the native build below | Click the underlined running count |
| The same tasks on every review | `ultracodex run review.json --watch` | Keyboard controls and a final JSON report |

## Clickable footer

The animation shows the experimental Rust patch. The npm archive includes the launcher. Build the patched Codex executable separately. These instructions target **macOS on Apple Silicon** and leave your regular `codex` executable in place.

Install the [upstream build prerequisites](https://github.com/openai/codex/blob/7d22c4b5f26de9ad4dfd0bc0c852686df2ca58d7/docs/install.md) and allow room for a large Rust build. Run the following in a directory with space for two new checkouts.

```sh
git clone --depth 1 --branch v0.2.0 https://github.com/sksarvesh007/ultracodex.git
git clone --filter=blob:none https://github.com/openai/codex.git codex-ultra-build
git -C codex-ultra-build checkout --detach 7d22c4b5f26de9ad4dfd0bc0c852686df2ca58d7
git -C codex-ultra-build apply "$PWD/ultracodex/patches/codex-status.patch"
cd codex-ultra-build/codex-rs
CARGO_INCREMENTAL=0 cargo build --locked --bin codex --profile dev-small --target aarch64-apple-darwin
mkdir -p "$HOME/.local/share/ultracodex/native"
cp target/aarch64-apple-darwin/dev-small/codex "$HOME/.local/share/ultracodex/native/codex"
```

Return to the project you want to review and run `ultracodex open`. Paste the quick-start prompt. Left-click **UltraCodex · 2 Running** to open **Live subagents**. Select a worker and press Enter. The label disappears when work finishes.

The launcher starts a separate session with an embedded server, alternate screen and the native status provider. It prepends the interactive item to your configured items for that launch. Set `UC_NATIVE_BIN` to an absolute executable path to use a different build. Only use binaries you trust.

## Repeatable workflows

Run the [example review](examples/review.json) in a Git workspace from your own terminal. Read the task file before running it. The first two workers run independently. The third receives their outputs after both succeed.

```sh
curl -fL https://raw.githubusercontent.com/sksarvesh007/ultracodex/v0.2.0/examples/review.json -o review.json
cat review.json
ultracodex run review.json --watch
```

In watch mode, use ↑ and ↓ to select a task, Enter to toggle details and Esc to close them. **P** pauses or resumes new starts while active workers continue. **Ctrl+X** cancels the selected worker. **Ctrl+C** cancels the graph.

For automation, omit `--watch` and capture both streams separately.

```sh
ultracodex run review.json > report.json 2> events.jsonl
```

Each task has a unique `name`, a `role`, a `task` prompt and optional `needs` listing predecessor names. The default `limit` is three concurrent workers and `timeout` defaults to 600000 milliseconds per worker. The example uses two workers and five minutes per task.

Standalone workers run separate read-only `codex exec` processes. UltraCodex checks proposed Git patches without applying them. A `reviewed` state means the proposal checks ran. Inspect the report and run your own tests before accepting a change. Review your MCP servers and hooks first. Treat reports, prompts and logs as potentially sensitive.

## Configuration and troubleshooting

The installer manages the skill under `$CODEX_HOME/skills/ultracodex` and adds compatible settings to `config.toml`. The default home is `~/.codex`. The stock MCP provider reads local session records to derive counts. Existing V2 settings, explicit opt-outs and custom providers take precedence.

| Symptom | What to check |
| --- | --- |
| Skill missing | Run `ultracodex doctor` with the same `CODEX_HOME`, then start a fresh session. |
| No count | Check for active workers with `/subagents`. A custom status line can suppress the stock provider. |
| Click does nothing | Start the patched build with `ultracodex open` and use a terminal that forwards mouse events. |
| Missing patched executable | Check `UC_NATIVE_BIN` or the copy step in the native build. |
| Installer reports modified files | Back up your edits and compare them with the managed files before retrying. |

For switching between macOS sessions, see the separate [CodexBar integration](docs/CODEXBAR.md).

## Update or remove

Install the newer archive from [Releases](https://github.com/sksarvesh007/ultracodex/releases), then run `ultracodex update` and `ultracodex doctor`. Rebuild the optional binary when the patch changes.

```sh
ultracodex uninstall
npm uninstall --global ultracodex-workflows
```

Uninstall removes managed skill files and settings. The separately built executable stays at the path you chose.

## Development

From a source checkout, run `npm ci`, `npm run lint` and `npm test`. The integration tests require Codex CLI and use a local model fixture. See [terminal checks](docs/TESTING.md), [architecture](docs/ULTRACODEX_ARCHITECTURE.md), [contributing](CONTRIBUTING.md), [security](SECURITY.md) and the [changelog](CHANGELOG.md). [Share the demo](docs/SHARE.md).

Tried it on a different terminal? [Share a reproducible issue](https://github.com/sksarvesh007/ultracodex/issues/new/choose) with the OS, terminal and CLI versions. Remove private prompts, paths and thread IDs first.

Independent community project, unaffiliated with OpenAI or Anthropic. The standalone package uses the [MIT license](LICENSE). The Codex patch carries [Apache-2.0 terms](patches/LICENSE) and [upstream attribution](patches/NOTICE).
