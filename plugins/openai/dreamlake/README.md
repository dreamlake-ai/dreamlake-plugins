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

The plugin includes the DreamLake skills. The first time a task needs the CLI, Codex installs `dl` with the official script and runs `dl auth login`, which opens your browser once.

## Set up before?

- If you added DreamLake as a custom connector before, remove it.
- If you installed DreamLake skills with `dl init`, remove them with `dl skill remove <name> --agent codex` so each skill loads once.
