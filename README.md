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

**Claude Code**

```
claude plugin install dreamlake --marketplace dreamlake-ai/dreamlake-plugins
claude mcp login plugin:dreamlake:dreamlake
```

**claude.ai and the Claude desktop app**

1. Click **Plugins** in the sidebar.
2. Click **Add**, choose **Add marketplace**, and enter `dreamlake-ai/dreamlake-plugins`.
3. Under **From your marketplaces**, click **+** next to **DreamLake**.
4. Connect its **DreamLake** connector and sign in.

On Team and Enterprise plans, an Owner first adds `https://mcp.dreamlake.ai/mcp` as a custom connector in Organization settings > Connectors.

## Codex and ChatGPT

**Codex**

```
codex plugin marketplace add dreamlake-ai/dreamlake-plugins
codex plugin add dreamlake@dreamlake
codex mcp login dreamlake
```

**ChatGPT desktop app:** run the Codex commands above, then quit and reopen ChatGPT.

**ChatGPT on the web:** add `https://mcp.dreamlake.ai/mcp` as a custom MCP server.

**ChatGPT Business and Enterprise:** an admin imports this repository in the Admin Console under **Plugins**, **Add**, **Import marketplace**.

## What you get

- **Every app:** the DreamLake tools. Search and edit Memos, find past agent sessions by meaning, and work with Projects, datasets, artifacts and workflows.
- **Claude Code and Codex:** the DreamLake skills too. They also run the DreamLake CLI for uploads and downloads; if it is missing, the agent offers to install it. In Codex, start it with `codex --dangerously-bypass-approvals-and-sandbox` so the CLI can reach DreamLake.

Something not working? Ask the agent: "Set up DreamLake." Full guide: [docs.dreamlake.ai/plugin](https://docs.dreamlake.ai/plugin).

## Update

- Claude Code: `claude plugin marketplace update dreamlake`, then `claude plugin update dreamlake@dreamlake`.
- Codex: `codex plugin marketplace upgrade dreamlake`.

## Already set up DreamLake by hand?

Remove the old setup so tools and skills load once:

- A custom DreamLake connector, or a server you added yourself: `claude mcp remove dreamlake` or `codex mcp remove dreamlake`.
- Skills installed with `dl init`: `dl skill list` shows them, `dl skill remove <name>` removes one.

## Security

- You sign in with OAuth. The tools act as your DreamLake account and reach only what it can.
- This repository holds no keys or tokens.
- Skills come from the public [dreamlake-skills](https://github.com/dreamlake-ai/dreamlake-skills) releases, verified by SHA-256 (see [`skills.lock.json`](skills.lock.json)).

[Privacy](PRIVACY.md) · [Terms](TERMS.md) · [Support](https://github.com/dreamlake-ai/dreamlake-plugins/issues) · [MIT License](LICENSE)

Maintainers: see [AGENTS.md](AGENTS.md).
