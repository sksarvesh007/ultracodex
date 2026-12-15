# Test record

Development environment is macOS arm64, Node 24.11.0, Codex CLI 0.177.4. Run npm ci, npm run lint and npm test. The Codex integration tests use a local HTTP fixture and temporary Codex homes. The fixture supplies deterministic model outputs. The CLI and agent threads are real.

| Check | Result |
| --- | --- |
| Node scheduler, graph validation, timeout and failure propagation | Passed |
| Installed CLI, independent IDs, cancellation during a request, dependency output and skill discovery | Passed |
| Native V2 spawn and wait, two fresh child prompts and parent receipt of a result | Passed |
| Installer lifecycle, preservation of user edits and added files | Passed |
| Combined Git check, overlapping proposals and dirty path protection | Passed |
| Prettier check and skill frontmatter validation | Passed |
| Rust summary unit extracted with State and compiled via rustc --test | Passed in isolation |

Full cargo check --locked -p codex-tui encountered a SecureTransport error fetching the upstream V8 Chromium abseil-cpp submodule. No full Rust pass is claimed. The patched picker, Rust snapshots, live model routing, Windows and Linux process handling, registry installation and public release are unverified. The Node tests do not prove enforcement of arbitrary custom parent policies in standalone processes.

A packed archive installed into a temporary prefix and ran version, install, doctor, update and uninstall successfully. Installed CLI request capture confirmed the skill path in its available-skills list. The skill description was omitted by this client. No live model calls were used to evaluate automatic skill selection.

The status hit test passed with the extracted pointer helper and Ratatui 0.30.2. Summary and stop eligibility tests passed with isolated Rust state definitions and a minimal thread ID stand-in. Real picker dispatch, interrupt handling, hover painting and regression snapshots require the complete native build. The native GitHub workflow is prepared but has not run.

## Stock terminal

Run `UC_TUI_TEST=1 node --test test/native.test.mjs` on macOS or Linux with Python 3. The test allocates a pseudoterminal, launches unmodified Codex in a temporary home, holds two native child calls open, then releases them. It captures the rendered footer and types /subagents. On macOS arm64 this showed two running agents, two completed agents and both worker paths in the picker. The uninstall check preserved a screen-reader preference added by Codex itself. The initial terminal verification accompanied ten Node tests. Further checks are listed below. The packed npm exec lifecycle passed from a separate directory.

These tests exercise the CLI with deterministic local model responses. They cannot predict the delegation choices of a live model. They do not test the Rust patch. The recorded terminal capture predates the change that removes completed agents from the live summary and filters them out of its expanded list; that updated native interaction has not been rerun.

## Additional checks

Run `UC_FAILURE_TEST=1 node --test test/native.test.mjs` with Node 24 to induce one model error in a real CLI child while its sibling completes. The failed and completed states were distinguished in the stock provider's reader. Node emits an experimental SQLite warning.

The suite now includes schema migration, CLI graph output and review events, initial dirty paths, keyboard controls, admission pause, per-task abort, duplicate thread identity, cleanup after observer failure and Windows-style executable layout discovery. That last check uses a temporary filesystem layout on macOS. Native Windows process behavior requires a Windows runner.

The original local Rust build attempt exited with Cargo status 101 before compilation. All native dependency fetch retries for third_party/icu in the pinned rusty_v8 revision ended in a SecureTransport connection failure. The isolated Rust tests and the stock CLI checks cover separate execution paths.

## Native mouse regression check

The Apple Silicon dev-small build now passes a terminal mouse check with the local Responses fixture. Install pyte 0.8.2 for python3, build the patched CLI as in the README, then run the following from this checkout.

```sh
UC_NATIVE_BIN="$HOME/.local/share/ultracodex/native/codex" UC_TUI_TEST=1 node --test test/native.test.mjs
```

The test launches the open command, locates the running label on a virtual terminal screen, sends an SGR left click and requires the Live subagents picker with both worker names. It sends no picker shortcut. This supersedes the earlier unverified picker notes for macOS arm64. It does not verify physical terminal preferences, interrupt actions or hosted model behavior.
