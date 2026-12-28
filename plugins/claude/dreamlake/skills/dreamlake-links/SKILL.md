---
name: dreamlake-links
description: Save and manage web or DreamLake URLs as files in Project, Source, and Bindr lists; integrate link files through CLI or SDKs and recover earlier saved URL records.
compatibility: Needs the DreamLake MCP tools or the DreamLake CLI (dl). Before the first DreamLake step, check which works (call whoami; run `command -v dl || ls ~/.local/bin/dl`, `dl auth status` and, in Codex, `env | grep CODEX_SANDBOX`). If a check or a DreamLake command fails, read ../dreamlake-cli/actions/setup.md and give the user its fix before you answer; never just stop. In claude.ai, the Claude app or ChatGPT, use the MCP tools; the CLI runs only on the user's computer.
---

# DreamLake Links

Use when the user wants saved URLs in ordinary file lists, including previews
and file actions. Read the installed command help or deployed tool catalog.

| Request | Action |
| --- | --- |
| Save or edit link files; convert an earlier saved URL record | [Link files](actions/saved-urls.md) |
| Integrate link files into Python or TypeScript | [SDK integration](actions/sdk.md) |

Use the setup action of `dreamlake-cli` for installation and login. Prefer the CLI
for ordinary tasks; use SDKs for an explicitly requested integration. Do not invent
support for crawling, importing a destination, or changing its permissions.

## Canonical source

Product behavior and tool contracts come from [Links](reference/docs-links.md).
Commands and TypeScript examples come from [CLI Links](reference/cli-links.md).
These files are fetched from docs.dreamlake.ai and cli.dreamlake.ai; do not edit
`reference/` by hand.
