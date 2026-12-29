# DreamLake for ChatGPT and Codex

Use DreamLake from ChatGPT and Codex: search and edit Memos, find past agent sessions by meaning, and work with Projects, datasets, artifacts and workflows.

You sign in with your DreamLake account (OAuth). The tools act as you and only reach what your account can.

## Install

**Codex:**

```
codex plugin marketplace add dreamlake-ai/dreamlake-plugins
codex plugin add dreamlake@dreamlake
codex mcp login dreamlake
```

**ChatGPT desktop app:** run the Codex commands above, then quit and reopen ChatGPT.

**ChatGPT on the web:** add `https://mcp.dreamlake.ai/mcp` as a custom MCP server.

**ChatGPT Business and Enterprise:** an admin imports `https://github.com/dreamlake-ai/dreamlake-plugins` in the Admin Console under **Plugins**, **Add**, **Import marketplace**.

## The DreamLake CLI in Codex

The skills also run the DreamLake CLI (`dl`). If it is missing, Codex offers to install it and starts the sign-in for you. To do it yourself:

```
curl -fsSL https://dl.dreamlake.ai/install.sh | bash
dl login
```

Codex runs commands in a sandbox without network, so `dl` can't reach DreamLake. Start Codex without the sandbox:

```
codex --dangerously-bypass-approvals-and-sandbox
```

Something not working? Ask Codex: "Set up DreamLake." Full guide: [docs.dreamlake.ai/plugin](https://docs.dreamlake.ai/plugin).

## Set up before?

- If you added DreamLake as a custom connector before, remove it.
- If you installed DreamLake skills with `dl init`, remove them with `dl skill remove <name> --agent codex` so each skill loads once.

## Privacy and support

[Privacy](https://github.com/dreamlake-ai/dreamlake-plugins/blob/main/PRIVACY.md) · [Support](https://github.com/dreamlake-ai/dreamlake-plugins/issues) · [MIT License](https://github.com/dreamlake-ai/dreamlake-plugins/blob/main/LICENSE)
