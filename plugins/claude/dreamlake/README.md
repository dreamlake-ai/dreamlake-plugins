# DreamLake for Claude

Use DreamLake from Claude: search and edit Memos, find past agent sessions by meaning, and work with Projects, datasets, artifacts and workflows.

You sign in with your DreamLake account (OAuth). The tools act as you and only reach what your account can.

## Install

**Claude Code** (2.1.275 or later):

```
/plugin install dreamlake --marketplace dreamlake-ai/dreamlake-plugins
```

**claude.ai and Claude desktop:** add the marketplace `dreamlake-ai/dreamlake-plugins` in your plugin settings, install DreamLake, then connect it under Connectors. On Team and Enterprise plans, an Owner first adds `https://mcp.dreamlake.ai/mcp` as a custom connector in Organization settings > Connectors.

## The DreamLake CLI in Claude Code

The plugin includes the DreamLake skills. The first time a task needs the CLI, Claude Code installs `dl` with the official script and runs `dl auth login`, which opens your browser once.

## Set up before?

- If you added DreamLake as a custom connector, remove it. If you added it with `claude mcp add`, run `claude mcp remove dreamlake`.
- If you installed DreamLake skills with `dl init`, remove them with `dl skill remove <name> --agent claude` so each skill loads once.
