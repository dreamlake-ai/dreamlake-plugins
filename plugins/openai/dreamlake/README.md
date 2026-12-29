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

## What the plugin runs, sends and fetches

- **Connector:** after you sign in, ChatGPT and Codex call `https://mcp.dreamlake.ai/mcp` as your DreamLake account.
- **Skills (Codex):** when you ask, Codex runs the DreamLake CLI (`dl`), which sends your requests and the files you choose to DreamLake (`api.dreamlake.ai`). If `dl` is missing, Codex offers to install it from `https://dl.dreamlake.ai/install.sh`.
- **Only for the task you ask for**, a skill may also:
  - install packages from PyPI, npm, Homebrew or apt (for example MuJoCo), or build and pull container images;
  - download public assets or datasets, for example from GitHub or Hugging Face;
  - save your local agent sessions to your DreamLake account (session archives);
  - install the Ripple collector from DreamLake's release bucket (`pub-c0109e197b4a4d1abe5884ac4dd3a023.r2.dev`) and report a host's CPU and memory to DreamLake;
  - enroll a GPU host, which looks up its public IP with `ifconfig.me`, and run jobs on hosts you connect;
  - run its bundled Python helpers, which check scenes and render MCAP files on your computer only.
- The plugin installs no hooks and starts nothing in the background by itself.

## Privacy and support

[Privacy](https://github.com/dreamlake-ai/dreamlake-plugins/blob/main/PRIVACY.md) · [Support](https://github.com/dreamlake-ai/dreamlake-plugins/issues) · [MIT License](https://github.com/dreamlake-ai/dreamlake-plugins/blob/main/LICENSE)
