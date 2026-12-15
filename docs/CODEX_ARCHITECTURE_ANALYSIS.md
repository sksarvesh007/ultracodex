# Codex integration points

Source baseline 7d22c4b5f26de9ad4dfd0bc0c852686df2ca58d7, paths relative to codex-rs. Installed codex-cli 0.177.4 reports multi_agent_v2 stable and disabled by default here.

* core/src/agent/control/api.rs routes creation to spawn_agent_internal in control/spawn.rs. control.rs subscribes by child thread ID. Preserve native admission and permission checks.
* core/config.schema.json defines agents.max_concurrent_threads_per_session. V2 ignores max_depth. Avoid relying on depth to contain recursion.
* tui/src/app/agent_status_feed.rs builds /subagents previews from buffered app server events. Its three-line preview is unsuitable as a complete result store.
* tui.status_line_provider accepts a local MCP selection. Check payload coverage before choosing this over a Rust change.

## Parent-owned sessions

The V1 handler in core/src/tools/handlers/multi_agents/spawn.rs parses message or items and checks depth before preparing the child. core/src/agent/child_config.rs build_agent_spawn_config refreshes settings from the active step, including the effective model and reasoning settings. Its shared configuration comes from the current turn. Role layers are applied later. core/src/agent/control/spawn.rs reserves capacity and publishes thread creation. The resume path restores metadata and persists the parent edge for durable threads. control/interrupt.rs routes an external stop through the registered target. A fresh V2 task uses fork_turns set to none. The native fixture exercises two children with a common parent, separate prompts and child result delivery.

## Independent process boundary

exec/src/event_processor_with_jsonl_output.rs serializes thread creation and agent message items. An exec process has its own context and cannot be assumed to inherit an interactive turn's restrictions. The standalone tool uses ephemeral read-only exec sessions. Do not use this interface to delegate from an interactive agent. Native child threads use the active policy and remain visible in the parent.

App Server supports thread/start for a new root, turn/start for work and turn/interrupt for a particular turn. A new root on a second server has no automatic relationship to the active TUI. The native fixture follows the collaboration namespace used in exec/tests/suite/completion_backfill_tests.rs and exercises the Codex harness through its CLI with a loopback Responses endpoint.

## Status

tui/src/chatwidget/statusline_state.rs supplies the focused agent's state to providers. It lacks a collection of child outcomes. hooks/src/schema.rs exposes SubagentStart and SubagentStop but the stop payload has no typed terminal outcome. Inferring success from a stop hook would lose failures. The experimental patch uses tui/src/app/sidebar_agent_status.rs instead. Its observer consumes thread and turn notifications and collaboration items. It preserves explicit outcomes across idle signals. app/sidebar_subagents.rs gates this path on workspace support. The patch requires this workspace view and the built-in status provider. It does not intercept a custom provider.

## Stock 0.177.4 verification

The rust-v0.177.4 tag includes the MCP statusline contract in skills/src/assets/samples/create-statusline and the reader in tui/src/chatwidget/statusline_reader.rs. The TUI refreshes its resource every second. The state contains the displayed thread ID. Session records in this release expose V2 SubAgentActivity items under event_msg / item_completed. The provider can recover counts from these events without launching a second Codex server. The native patch is still required for in-place mouse actions.

core/src/session/multi_agents.rs effective_multi_agent_mode consults multi_agent_mode_hint_text before selecting model-specific guidance. The installer adds an explicit coordination hint to an otherwise unset V2 configuration. It leaves existing role guidance intact. The loopback fixture confirmed the hint reached a real parent request.
