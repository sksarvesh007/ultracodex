# Implementation notes

Version 0.1.0 is a local development build.

* src/cli.mjs dispatches management commands and graph runs. Ctrl-C cancels the shared graph signal.
* src/install.mjs validates an allowlisted tree with a versioned hash manifest. Staging uses a separate directory under CODEX_HOME. An update retains the prior directory until the new one is placed. A failed rename attempts restoration. Unknown schemas and local edits stop replacement. Updates install the invoking package version.
* skills/ultracodex/SKILL.md describes native delegation and review. Native tool availability and effective role restrictions depend on the host. Delegation remains a model decision.
* src/workflow.mjs validates the graph before launching, saves timestamps and emits snapshots. Failed dependencies cancel descendants. Successful output goes to direct successors. The deadline signals the launcher and waits for cleanup. There is no crash recovery for these ephemeral threads.
* src/headless.mjs writes tasks to stdin and reads JSONL. It reports item kinds and retains the final message. It closes on process exit. POSIX cancellation interrupts the group and escalates after two seconds. Windows taskkill handling awaits platform validation.
* src/review.mjs checks fenced text diffs with Git, flags overlaps and local edits and reports a combined applicability check. It never writes the proposed files. Unsupported diffs need manual review.
* patches/codex-status.patch is an experimental fork-level TUI change and is excluded from automatic installation. It was not reliable as a machine install; use the supported companion app route in [CodexBar](CODEXBAR.md) instead.

## Stock CLI integration

src/config.mjs uses smol-toml to compare the intended merged document against the parsed result before replacing the configuration atomically. Managed entries are stored verbatim in the install manifest. Missing or edited managed lines stop removal to prevent accidental loss. Existing provider configurations and explicit opt-outs take priority. Updates reuse the manifest. The absolute Node path must remain available.

src/footer.mjs implements the Codex MCP statusline resource. It locates the displayed UUIDv7 thread under sessions by creation date and incrementally reads appended JSONL on host refresh. A read processes at most 4 MiB. A new thread or truncated file resets the cache. The provider returns only the model display name, focused agent state, observed non-completed child counts and a keyboard hint. It does not return prompt text, file contents or worker messages. Results reflect recorded events and may lag pending writes. Missing records cannot prove success. The stock TUI provider cannot be made clickable by an MCP status provider; CodexBar provides a separate clickable macOS session menu, documented in [CodexBar](CODEXBAR.md).

src/doctor.mjs probes the installed provider over stdio and starts a temporary, read-only App Server thread against an offline model endpoint. No turn is requested. This checks local startup separately from account availability.

## Failure tracking and coordination

On Codex 0.177.4 a failing V2 worker can leave only a start in the parent rollout. For unresolved running IDs the footer reads the newest matching child status and root turn ID in thread_history_1.sqlite through Node's read-only SQLite interface. It does not select messages or error contents. The lookup ignores mismatched roots. Missing, locked or incompatible storage leaves only the last observed event, which can be stale. This compatibility adapter depends on a private storage schema. Node may emit an experimental SQLite warning.

The standalone scheduler emits numbered state snapshots for creation, queueing, dependency waits, initialization, thread start, item progress, completion, failure, cancellation and proposal inspection. Ctrl+X in src/monitor.mjs aborts one task signal. A failed prerequisite cancels its descendants while unrelated work continues. Queue pause stops admission without suspending live workers. The graph remains in process memory. No automatic replay or restart after a crash is implemented.

Git review records the initial revision and paths with local changes, reads them again at inspection, and flags affected proposals. It checks applicability of individual and combined text diffs. It never applies a worker diff. A reviewed result can contain issues. Project-specific tests and integration decisions belong to the lead.

The current installer writes schema 2 and can migrate the earlier schema 1 managed tree. Changing Node installations may require running update to regenerate the configured absolute executable path. Unknown schemas, extra files and changed script hashes are rejected before replacement.
