---
name: ultracodex
description: Coordinate parallel Codex agents for substantial engineering tasks with independent investigations, cross-component implementations or parallel validation. Use for explicit UltraCodex requests. Skip routine single-file edits and simple questions.
---

# UltraCodex

Keep the primary conversation responsible for integration. Respect the user's restrictions on delegation and the active sandbox. If there are no independent workstreams, work directly.

1. Read project instructions and inspect current changes. Define a small graph of named tasks with role, scope, prerequisites, evidence needed and validation criteria. Prefer independent research, architecture, implementation proposals, regression testing, security review and documentation where relevant.
2. Use native spawn_agent for ready tasks concurrently, up to three at a time or a lower configured limit. Use a fresh context (fork_turns "none" on V2 or fork_context false on V1). Supply the specific question, relevant paths, constraints and only necessary predecessor evidence. Use a read-only explorer role when available. Require workers to avoid file changes, delegation, credentials and external actions. Ask implementation workers for proposed diffs against the observed baseline. Never start a nested CLI to evade a parent restriction.
3. Track returned thread IDs and actual states. Work on independent analysis while they run. Use native wait and interruption tools. A wait timeout alone does not establish failure. Stop stale work on cancellation. Continue unrelated branches after failures. Reassign missing work only after confirming the original has stopped. Run dependents when required evidence has been checked.
4. Review proposed diffs for conflicting paths and assumptions. Compare current contents with the initial state before editing. Preserve unrelated changes. Resolve overlapping proposals centrally and apply only reviewed edits. Request follow-up from the original worker when evidence is incomplete.
5. Run relevant tests and examine the combined diff. Report one integrated result with verified checks, remaining risks and failed or skipped tasks. Point users to the native subagent view for inspection.
