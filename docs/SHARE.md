# UltraCodex launch kit

[Animated walkthrough](assets/picker.gif) · [Social image](assets/ultracodex.png) · [Release](https://github.com/sksarvesh007/ultracodex/releases/tag/v0.2.0)

**Image description** — An illustrated Codex terminal shows two running workers. Clicking the underlined UltraCodex count opens Live subagents, where either worker can be inspected. The interactive footer uses the optional Apple Silicon build.

## X

I wanted to see what my Codex agents were doing without leaving the terminal. So I made the running count clickable.

UltraCodex v0.2 is open source. Use /subagents on stock Codex or try the patched Mac build in the demo.

https://github.com/sksarvesh007/ultracodex

## Bluesky

A code review experiment: give one Codex worker the diff, ask another to find missing tests, then have the lead pair each risk with a test.

I put the workflow in UltraCodex. What would you give a third reviewer?

https://github.com/sksarvesh007/ultracodex

## LinkedIn

I kept asking two different questions during code review. What behavior could this change break? And would our tests catch it?

I built UltraCodex so I could ask both questions in parallel, inspect each worker’s evidence, and get a single prioritized report.

There are two ways to try it. Ask for a review in an ordinary Codex session, or save the work as a small JSON graph and reuse it across projects. The graph waits for both reviewers before it starts the synthesis step.

The animation shows an optional terminal patch I tested on Apple Silicon. Clicking the running count opens the worker list. Standard Codex users can type /subagents.

The project is open source. I’d love to hear where two independent reviewers found different things, and where they duplicated effort.

https://github.com/sksarvesh007/ultracodex

## Show HN

**Show HN: UltraCodex – Inspect parallel Codex workers from the terminal**

https://github.com/sksarvesh007/ultracodex

I built this to experiment with how much coordination a coding agent should handle. The interactive mode gives the lead a skill and leaves scheduling to Codex. The standalone runner takes a task graph and passes each worker only its declared predecessors’ results.

The smallest useful example I have is two parallel reviews followed by a synthesis step. The runner checks proposed patches against the workspace and leaves application to the user.

The animation illustrates a separate Rust patch. The stock CLI route works without a Rust build. The tests use local model fixtures, so they check orchestration and terminal behavior, not review quality. I’m interested in cases where a fixed graph beats letting the lead choose the split.

## Reddit

**I built a clickable worker list for Codex CLI and a repeatable review workflow**

I’m the author of UltraCodex. My favorite part of building it was debugging a very small interaction. The running count looked clickable, but text selection got the mouse press first. The regression test now sends a terminal mouse event and checks for both worker names in the picker.

If you want to try the workflow without compiling anything, install the GitHub preview and ask the skill for two workers, one for behavior and one for coverage. Type /subagents to see their threads. The clickable version needs a separate build, tested on Apple Silicon.

What information would you want in the worker list before deciding whether to open a thread?

https://github.com/sksarvesh007/ultracodex
