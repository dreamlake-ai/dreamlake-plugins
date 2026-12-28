---
name: dreamlake-harbor
description: Publish and discover Harbor evaluation releases, run an authorized benchmark, and query or compare digest-pinned trial evidence through the CLI, SDK or agent tools.
compatibility: Needs the DreamLake MCP tools or the DreamLake CLI (dl). Before the first DreamLake step, check which works (call whoami; run `command -v dl || ls ~/.local/bin/dl`, `dl auth status` and, in Codex, `env | grep CODEX_SANDBOX`). If a check or a DreamLake command fails, read ../dreamlake-cli/actions/setup.md and give the user its fix before you answer; never just stop. In claude.ai, the Claude app or ChatGPT, use the MCP tools; the CLI runs only on the user's computer.
---

# Harbor evaluations

Choose the action that matches the requested stage. A request for results requires
only read access. Keep any worker or publication operation within the user's
authorized namespace, release and target.

| Request | Action |
| --- | --- |
| Package a test, publish a benchmark or follow the Cookbook | [Publish a release](actions/publish.md) |
| Pull a third-party Harbor dataset and score it on a selected sandbox | [Run a public dataset](actions/upstream.md) |
| Discover exact releases, select an executor, submit or resume a run | [Run a benchmark](actions/run.md) |
| Link a release or trial, read measurements, compare paired conditions or use the SDK | [Query and compare trials](actions/compare.md) |
| Perform an evaluation task through hosted MCP or a configured agent | [Select an evaluation tool](actions/tools.md) |

For CLI installation, profile selection or login, use dreamlake-cli.

## Canonical source

The CLI guide and evaluation-trials API reference in `reference/` document
the commands, request fields and response semantics. CI refreshes these files
from the pages listed in `skill.json`.
