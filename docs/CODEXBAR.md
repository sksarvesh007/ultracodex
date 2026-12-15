# CodexBar session menu

CodexBar is a separate macOS menu-bar app, not a Codex terminal-footer extension. Its Agent Sessions menu provides a clickable list of detected local coding sessions and actions to focus the owning app/window. It does not expose Codex's parent/child subagent tree, per-worker task descriptions, or completion lifecycle. Use Codex `/subagents` to inspect native child threads and their live states.

## Install and enable

CodexBar requires macOS 14 or newer. Install the signed app with Homebrew:

```sh
brew install --cask codexbar
open -a CodexBar
```

In CodexBar, enable **Settings → Menu → Agent sessions**. Local session rows refresh periodically and when the menu opens. Keep remote SSH/Tailscale discovery disabled unless you intend to configure remote hosts. See [CodexBar's Agent Sessions guide](https://github.com/steipete/CodexBar/blob/main/docs/sessions.md) and [upstream installation instructions](https://github.com/steipete/CodexBar#install).

CodexBar reads known local process and session metadata to discover sessions. Its Agent Sessions setting is off by default. Only enable it if you want that session list. The app can focus the owning terminal/editor; it does not replace Codex's `/subagents` picker.

## UltraCodex status

UltraCodex continues to provide the optional display-only MCP status item inside Codex. CodexBar is a separate clickable session menu. The experimental native TUI patch in `patches/codex-status.patch` is not used by this integration and should not be installed over the official Codex launcher.
