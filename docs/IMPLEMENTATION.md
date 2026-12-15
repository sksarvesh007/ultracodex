# Implementation notes

Version 0.1.0 is a local development build.

* src/cli.mjs dispatches management commands and graph runs. Ctrl-C cancels the shared graph signal.
* src/install.mjs validates an allowlisted tree with a versioned hash manifest. Staging uses a separate directory under CODEX_HOME. An update retains the prior directory until the new one is placed. A failed rename attempts restoration. Unknown schemas and local edits stop replacement. Updates install the invoking package version.
* skills/ultracodex/SKILL.md describes native delegation and review. Native tool availability and effective role restrictions depend on the host. Delegation remains a model decision.
* src/workflow.mjs validates the graph before launching, saves timestamps and emits snapshots. Failed dependencies cancel descendants. Successful output goes to direct successors. The deadline signals the launcher and waits for cleanup. There is no crash recovery for these ephemeral threads.
* src/headless.mjs writes tasks to stdin and reads JSONL. It reports item kinds and retains the final message. It closes on process exit. POSIX cancellation interrupts the group and escalates after two seconds. Windows taskkill handling awaits platform validation.
* src/review.mjs checks fenced text diffs with Git, flags overlaps and local edits and reports a combined applicability check. It never writes the proposed files. Unsupported diffs need manual review.
* patches/codex-status.patch mirrors the source changes to the development checkout. It adds the ultra-codex status item to the picker and reads observed states from the active workspace. It is experimental and excluded from automatic installation.

## Development checkout

Use OpenAI Codex revision 7d22c4b5f26de9ad4dfd0bc0c852686df2ca58d7. Run git apply --check with the absolute path to the patch in a clean checkout before applying it. Build with upstream tooling. Enable the workspace subagent view and select ultra-codex through the status picker in the patched build. Keep the official binary available. No installer step replaces it.

### Build and activate the interactive status line

The stock Codex status-line provider is display-only. To enable clicks, apply `patches/codex-status.patch` to the pinned Codex checkout and build the local package with its Rust 1.99.1 toolchain and Bazel/V8 prerequisites:

```sh
CODEX_HOME="${CODEX_HOME:-$HOME/.codex}"
git apply --check /absolute/path/to/ultracodex/patches/codex-status.patch
git apply /absolute/path/to/ultracodex/patches/codex-status.patch
CODEX_REPO_ROOT="$PWD" python3 scripts/build_codex_package.py \
  --package-dir "$CODEX_HOME/packages/standalone/releases/0.177.4-ultracodex-aarch64-apple-darwin" \
  --package-version 0.177.4 --cargo-profile dev-small
ln -sfn "$CODEX_HOME/packages/standalone/releases/0.177.4-ultracodex-aarch64-apple-darwin" \
  "$CODEX_HOME/packages/standalone/current"
```

Keep the existing release directory. Add `"ultra-codex"` to the existing `tui.status_line` array in `config.toml`. The patched TUI prioritizes this native item over the display-only MCP provider, so the remaining configured status items and UltraCodex appear together. The launcher symlink continues to resolve through `current`. Start a new Codex session and click the underlined UltraCodex summary to expand the live worker list. Restore the `current` symlink to the original release to roll back.

## Interactive status line

The [Claude Code workflow guide](https://code.claude.com/docs/en/workflows) describes a progress line that expands into the workflow view. The Codex patch uses the native picker and keeps the host's key navigation. In a patched workspace, select the ultra-codex item. Its intended behavior is as follows.

| Input | Action |
| --- | --- |
| Hover over the underlined summary | Show pointer feedback on the painted status segment |
| Click the underlined summary | Expand the live subagent list with each worker's name and state |
| Enter /subagents | Open Codex's full subagent picker |
| Arrow keys and Enter | Select and inspect a thread |
| Ctrl+X on a confirmed active child | Request interruption through StopAgentsOverviewThread |
| Esc | Dismiss the picker |

The picker uses observed status labels. An interruption request is distinct from a confirmed terminal event. The control is hidden for unconfirmed, inactive or closed threads and during disconnect. The patch leaves other status items alone. Pausing and resuming a graph from saved results are outstanding. Availability in a running terminal still needs verification.

## Stock CLI integration

src/config.mjs uses smol-toml to compare the intended merged document against the parsed result before replacing the configuration atomically. Managed entries are stored verbatim in the install manifest. Missing or edited managed lines stop removal to prevent accidental loss. Existing provider configurations and explicit opt-outs take priority. Updates reuse the manifest. The absolute Node path must remain available.

src/footer.mjs implements the Codex MCP statusline resource. It locates the displayed UUIDv7 thread under sessions by creation date and incrementally reads appended JSONL on host refresh. A read processes at most 4 MiB. A new thread or truncated file resets the cache. The provider returns only the model display name, focused agent state, observed non-completed child counts and a keyboard hint. It does not return prompt text, file contents or worker messages. Results reflect recorded events and may lag pending writes. Missing records cannot prove success. The stock provider has no click or stop API; click-to-expand requires the experimental native TUI patch.

src/doctor.mjs probes the installed provider over stdio and starts a temporary, read-only App Server thread against an offline model endpoint. No turn is requested. This checks local startup separately from account availability.

## Failure tracking and coordination

On Codex 0.177.4 a failing V2 worker can leave only a start in the parent rollout. For unresolved running IDs the footer reads the newest matching child status and root turn ID in thread_history_1.sqlite through Node's read-only SQLite interface. It does not select messages or error contents. The lookup ignores mismatched roots. Missing, locked or incompatible storage leaves only the last observed event, which can be stale. This compatibility adapter depends on a private storage schema. Node may emit an experimental SQLite warning.

The standalone scheduler emits numbered state snapshots for creation, queueing, dependency waits, initialization, thread start, item progress, completion, failure, cancellation and proposal inspection. Ctrl+X in src/monitor.mjs aborts one task signal. A failed prerequisite cancels its descendants while unrelated work continues. Queue pause stops admission without suspending live workers. The graph remains in process memory. No automatic replay or restart after a crash is implemented.

Git review records the initial revision and paths with local changes, reads them again at inspection, and flags affected proposals. It checks applicability of individual and combined text diffs. It never applies a worker diff. A reviewed result can contain issues. Project-specific tests and integration decisions belong to the lead.

The current installer writes schema 2 and can migrate the earlier schema 1 managed tree. Changing Node installations may require running update to regenerate the configured absolute executable path. Unknown schemas, extra files and changed script hashes are rejected before replacement.
