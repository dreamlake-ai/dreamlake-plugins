<p align="center">
  <img src="brand/logo.png" alt="" width="96" height="96">
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/wordmark-dark.png">
    <img src="brand/wordmark-light.png" alt="DreamLake." height="44">
  </picture>
</p>

<p align="center">Research automation for physical AI, in Claude and ChatGPT.</p>

## Claude

**claude.ai and Claude desktop**

1. In your plugin settings, add the marketplace `dreamlake-ai/dreamlake-plugins`.
2. Install DreamLake, then connect it under Connectors.

On Team and Enterprise plans, an Owner first adds `https://mcp.dreamlake.ai/mcp` as a custom connector in Organization settings > Connectors.

**Claude Code**

```
/plugin install dreamlake --marketplace dreamlake-ai/dreamlake-plugins
```

Update with `/plugin marketplace update dreamlake`.

## ChatGPT and Codex

**ChatGPT desktop:** in your plugin settings, add the marketplace `dreamlake-ai/dreamlake-plugins`, then install DreamLake.

**ChatGPT web:** in your plugin settings, add the marketplace `dreamlake-ai/dreamlake-plugins`, then install DreamLake.

**Codex**

```
codex plugin marketplace add dreamlake-ai/dreamlake-plugins
codex plugin add dreamlake@dreamlake
```

Update with `codex plugin marketplace upgrade dreamlake`.

## What you get

- **Every app:** the DreamLake tools. Search and edit Memos, find past agent sessions by meaning, and work with Projects, datasets, artifacts and workflows.
- **Claude Code and Codex:** the DreamLake CLI skills too, for uploads, downloads and the rest of `dl`. Install `dl` once with `curl -fsSL https://dl.dreamlake.ai/install.sh | bash`, then run `dl auth login`. Codex also needs network allowed in its sandbox; see [the Codex notes](plugins/openai/dreamlake/README.md#the-dreamlake-cli-in-codex).

## Already set up DreamLake by hand?

Remove the old setup so tools and skills load once:

- A custom DreamLake connector, or a server you added yourself: `claude mcp remove dreamlake` or `codex mcp remove dreamlake`.
- Skills installed with `dl init`: `dl skill list` shows them, `dl skill remove <name>` removes one.

## Security

- You sign in with OAuth. The tools act as your DreamLake account and reach only what it can.
- This repository holds no keys or tokens.
- Skills come from the public [dreamlake-skills](https://github.com/dreamlake-ai/dreamlake-skills) releases, verified by SHA-256 (see [`skills.lock.json`](skills.lock.json)).

Maintainers: see [AGENTS.md](AGENTS.md).
