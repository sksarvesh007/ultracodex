# Changelog

## 0.2.0 (GitHub preview)

- Added `ultracodex open` for a separately built, patched Codex terminal. The standard Codex command stays in place.
- Fixed mouse dispatch so clicking the running count opens Live subagents before terminal text selection captures the press.
- Hid completed agents from the live summary and added a terminal mouse regression check.
- Added an illustrated walkthrough and a reusable three-task review graph.
- Verified the stock CLI test suite on Linux, macOS and Windows. The patched terminal has been exercised locally on Apple Silicon with a loopback model fixture.

## 0.1.0 (GitHub preview)

- Added native Codex delegation instructions and managed installation.
- Added a dependency scheduler for read-only Codex exec threads with JSON event output, cancellation and Git proposal checks.
- Added a stock MCP footer with the native /subagents picker and a separate experimental workspace patch for mouse and stop actions.
- Added standalone --watch controls, conflict checks against the initial workspace and support for upgrading schema-1 installations.
- Initial local validation covers macOS arm64 and Codex CLI 0.177.4. Full TUI and other platforms remain unverified.
