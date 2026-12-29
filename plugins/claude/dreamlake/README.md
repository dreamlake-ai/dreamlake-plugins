# DreamLake for Claude

Use DreamLake from Claude: search and edit Memos, find past agent sessions by meaning, and work with Projects, datasets, artifacts and workflows.

You sign in with your DreamLake account (OAuth). The tools act as you and only reach what your account can.

## Install

**Claude Code** (2.1.275 or later):

```
claude plugin install dreamlake --marketplace dreamlake-ai/dreamlake-plugins
claude mcp login plugin:dreamlake:dreamlake
```

**claude.ai and the Claude desktop app:**

1. Click **Plugins** in the sidebar.
2. Click **Add**, choose **Add marketplace**, and enter `dreamlake-ai/dreamlake-plugins`.
3. Under **From your marketplaces**, click **+** next to **DreamLake**.
4. Connect its **DreamLake** connector and sign in.

On Team and Enterprise plans, an Owner first adds `https://mcp.dreamlake.ai/mcp` as a custom connector in Organization settings > Connectors.

## The DreamLake CLI in Claude Code

The skills also run the DreamLake CLI (`dl`). If it is missing, Claude offers to install it and starts the sign-in for you. To do it yourself:

```
curl -fsSL https://dl.dreamlake.ai/install.sh | bash
dl login
```

Something not working? Ask Claude: "Set up DreamLake." Full guide: [docs.dreamlake.ai/plugin](https://docs.dreamlake.ai/plugin).

## Set up before?

- If you added DreamLake as a custom connector, remove it. If you added it with `claude mcp add`, run `claude mcp remove dreamlake`.
- If you installed DreamLake skills with `dl init`, remove them with `dl skill remove <name> --agent claude` so each skill loads once.

## Privacy and support

[Privacy](https://github.com/dreamlake-ai/dreamlake-plugins/blob/main/PRIVACY.md) · [Support](https://github.com/dreamlake-ai/dreamlake-plugins/issues) · [MIT License](https://github.com/dreamlake-ai/dreamlake-plugins/blob/main/LICENSE)
