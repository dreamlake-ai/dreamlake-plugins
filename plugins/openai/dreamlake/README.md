# DreamLake for ChatGPT and Codex

Use DreamLake from ChatGPT and Codex: search and edit Memos, find past agent sessions by meaning, and work with Projects, datasets, artifacts and workflows.

You sign in with your DreamLake account (OAuth). The tools act as you and only reach what your account can.

## Install

**Codex:**

```
codex plugin marketplace add dreamlake-ai/dreamlake-plugins
codex plugin add dreamlake@dreamlake
```

**ChatGPT:** add the marketplace `dreamlake-ai/dreamlake-plugins` in your plugin settings, then install DreamLake.

## The DreamLake CLI in Codex

The plugin includes the DreamLake skills, which run the DreamLake CLI (`dl`). Install it and sign in once in your terminal:

```
curl -fsSL https://dl.dreamlake.ai/install.sh | bash
dl auth login
```

Codex runs commands in a sandbox without network by default, so `dl` can't reach DreamLake. Allow network in `~/.codex/config.toml`:

```toml
[sandbox_workspace_write]
network_access = true
```

For one session only, start Codex with `codex -c sandbox_workspace_write.network_access=true`. The MCP tools work either way.

## Set up before?

- If you added DreamLake as a custom connector before, remove it.
- If you installed DreamLake skills with `dl init`, remove them with `dl skill remove <name> --agent codex` so each skill loads once.
