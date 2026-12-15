# REA source investigation

The complete clone of [morluto/rea](https://github.com/morluto/rea/tree/807a40d34ee6867b2dcf206b296fe89324b01350) resolved to 807a40d34ee6867b2dcf206b296fe89324b01350. The repository describes its CLI and MCP adapters in AGENTS.md. The distinction between client and server matters here.

## Observed paths

```mermaid
flowchart TD
  U[Operator] -->|claude -p| C[Claude Code host]
  C --> S[Skill questions or supplied defaults]
  P[Local policy and MCP entry] --> B[claudeCodeMcpBlock]
  B --> D[Registration decision]
  R[runSolveHelper] --> I[Interpreter and sandbox root]
  I --> G[Owned helper process]
  G --> T[Supervisor stop and bounded report collection]
```

These are separate paths. No edge from the host to a team scheduler has been established.

* docs/desktop-build-computer.md lines 145–153 describe a headless invocation initiated by an operator. An unanswered skill question can end the run. This example alone says nothing about child sessions.
* src/application/ClaudeCodeMcpPolicy.ts, claudeCodeMcpBlock, checks an existing control decision and denied entries by key or exact command argument vector. This is client registration policy.
* src/desktop/AgentEnvSolveHelper.ts, runSolveHelper, resolves the interpreter and creates a sandbox root. The owned process receives a helper, bundle, task, model and agent as arguments and has a UUID run identifier. The routine accepts an AbortSignal, tracks process group ownership, and bounds stdout report collection after supervisor shutdown. A helper run ID does not establish a Claude thread identity.

## Evidence limits

Case-insensitive searches for ultracode in tracked files and all fetched commit subjects returned no matches. Searches for subagent and sub-agent under src and scripts surfaced only scripts/verify-grok-client.mjs. No tracked path matched orchestrator-related stem orchestrat, subagent or a root .claude/ directory. Searches cannot rule out private host logic, different terminology or untracked scripts.

The requested decomposition, role selection, context filtering, dependency scheduling, workspace ownership, conflict resolution, review loop and per-agent UI lifecycle remain unverified as REA behavior. Treat these as product requirements until direct evidence establishes otherwise.

## Corrected reference

The user identified Claude Code itself as the host. [Anthropic's announcement](https://claude.com/changelog/claude-code-dynamic-workflows) associates ultracode with dynamic workflows. The relevant behavior is task-dependent orchestration. REA is a client project. Its helper process is excluded from the design.

## Host behavior and Codex mapping

The following describes the published host contract in [Claude Code's dynamic workflow guide](https://code.claude.com/docs/en/workflows). It is separate from the REA code findings. The installed Claude CLI was updated to 2.1.347 and inspected with local help and session discovery only. No Claude inference or live Claude workflow was run.

```mermaid
flowchart TD
  A[Explicit workflow request or Ultracode mode] --> B[Lead chooses substantive work]
  B --> C[Generate a JavaScript workflow]
  C --> D[Host approval and permission policy]
  D --> E[Dispatch agent, pipeline or parallel operations]
  E --> F[Partial results and optional schema validation]
  E --> G[Expandable progress and workflow controls]
  G --> H[Stop or resume from saved results]
  H --> E
  F --> I[Lead synthesizes and verifies]
```

* Activation can be per request or persistent for the session. The latter lets the lead decide whether to run a workflow. UltraCodex uses an installed skill and a native V2 mode hint when unset. Neither the hint nor an agent prompt grants permission to take external action.
* The host accepts JavaScript with top-level asynchronous operations. A single operation starts a worker. Fan-out operations map a collection or join concurrent tasks. An interrupted or unrecoverable worker can produce an empty result slot. UltraCodex uses named JSON tasks in standalone runs and parent-owned native tools during interactive runs. Its graph validates dependencies before launching, retains individual errors and cancels blocked descendants.
* The reference supports schema checks and retries for structured results. UltraCodex checks for nonempty final messages and verifies fenced patch applicability. Arbitrary schema-based retries and automatic cross-session result replay remain gaps.
* The reference surfaces a task view from its progress line. It can reuse matching completed work on resume. The stock Codex provider displays counts and directs the user to /subagents. Queue pause in the standalone monitor affects future admission only. It does not provide a durable replay log.
* REA's tracked files do not establish how the Claude host manages JavaScript isolation, subprocess descriptors, process groups or temporary files. These internals remain unknown. The Codex design follows the public behavior where possible and uses the independently inspected Codex execution paths for lifecycle management.
