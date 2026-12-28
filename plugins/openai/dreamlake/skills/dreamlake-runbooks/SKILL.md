---
name: dreamlake-runbooks
description: Find a written runbook in a repository, Project or Memo, follow it step by step and stop where a person is needed; write a new runbook or correct one after a run.
compatibility: Needs the DreamLake MCP tools or the DreamLake CLI (dl). Before the first DreamLake step, check which works (call whoami; run `command -v dl || ls ~/.local/bin/dl`, `dl auth status` and, in Codex, `env | grep CODEX_SANDBOX`). If a check or a DreamLake command fails, read ../dreamlake-cli/actions/setup.md and give the user its fix before you answer; never just stop. In claude.ai, the Claude app or ChatGPT, use the MCP tools; the CLI runs only on the user's computer.
---

# DreamLake Runbooks

Use when the user names a procedure ("release this to the client", "follow the
deploy runbook") or asks to write one down. A runbook is a Markdown file or a
Memo with numbered steps. It needs no special type or schema.

| Request | Action |
| --- | --- |
| Do something that has a runbook | [Follow](actions/follow.md) |
| Write a runbook, or fix one after a run | [Write](actions/write.md) |

Use `dreamlake-memos` to read and edit Memos and `dreamlake-cli` for setup.
Terraform stacks link to their runbook with `dreamlake-lakeshore`.

## Canonical source

Commands: https://cli.dreamlake.ai. Memos: https://docs.dreamlake.ai/notes.
The runbook itself is the source for its procedure.
