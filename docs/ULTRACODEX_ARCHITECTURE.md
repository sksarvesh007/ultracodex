# Dynamic task graphs

The lead selects a graph for substantial work. Each node has a unique name, role, bounded task and explicit prerequisites. The scheduler admits ready tasks up to a local limit. Native Codex remains responsible for session admission. A launcher must bind a real thread ID, observe cancellation and resolve only after cleanup. Direct dependencies supply result data. Independent branches continue after failure.

Workers should operate read-only and return proposed changes. The lead owns integration, checks for overlapping paths and changed baselines, reviews results and runs validation before delivery. Scheduler completion alone cannot establish correctness.

## Two entry points

```mermaid
flowchart TD
  U[Interactive request] --> L[Codex lead with UltraCodex skill]
  L --> N[Native child threads]
  N --> R[Local session events]
  R --> F[Stock MCP status provider]
  N --> E[App Server notifications]
  E --> S[Workspace sidebar and optional status patch]
  N --> L
  L --> I[Lead reviews, integrates and tests]
  G[Standalone graph] --> Q[Bounded scheduler]
  Q --> X[Read-only Codex exec workers]
  X --> Q
  Q --> V[Git check and conflict report]
```

The two execution surfaces currently have different supervisors. Native delegation uses the model's tool calls and native thread limits. The standalone graph enforces prerequisites in JavaScript. It cannot populate the parent sidebar. Standalone proposals require review even when all Git checks pass. Neither a successful process nor clean patch application proves semantic correctness.

## Distribution decision

The existing npm name ultracodex was occupied during development. The candidate package name is ultracodex-workflows. Its installed command is ultracodex. A staged installation uses a schema-checked TOML merge and records each added line for removal. The native Rust change is separately reviewable against the pinned checkout. An unmodified Codex executable cannot parse the additional picker item. Publishing and end-to-end status installation remain outstanding.
