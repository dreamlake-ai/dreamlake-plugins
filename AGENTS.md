# Maintaining dreamlake-plugins

The DreamLake plugin marketplace: Claude reads `.claude-plugin/` and `plugins/claude/`, ChatGPT and Codex read `.agents/plugins/` and `plugins/openai/`.

## Rules

- Never rename the plugin `dreamlake`; change `displayName` instead.
- Any change under `plugins/` bumps `version` in both manifests, to the same value.
- Never hand-edit `skills/` or `skills.lock.json`. Run `node scripts/sync-skills.mjs`; the `sync-skills` job does this every 6 hours.
- Skills in `EXCLUDED_SKILLS` (`scripts/sync-skills.mjs`) stay out of the plugins: they start agent sessions with permission prompts off, which Anthropic's directory rejects.
- Each plugin README says what the plugin runs, sends and fetches; update it when a skill adds a download, upload or install.
- Sync PRs merge themselves when `validate` passes, so `main` must keep requiring the `validate` check.
- Edit icons only in `brand/`, then run `brand/render.sh`. The Claude plugin's icon is the file `.claude-plugin/icon.png`.
- The Claude manifest takes no `icon`, `documentationUrl`, `supportUrl`, `privacyPolicyUrl` or `termsOfServiceUrl`: claude.ai strips them with a warning.
- No hooks, `bin/`, agents, commands, `.app.json` or secrets in a plugin.
- Each vendor folder names only its own apps in its copy.
- Directory listing materials live in `listing/` (see its README). Re-render the screenshots with `scripts/render-screenshots.mjs`, never by hand, and keep their sample data made up and in English. Build the OpenAI upload with `scripts/pack-openai.mjs`.
- Before a PR, run `node --test scripts/*.test.mjs`, `node scripts/check.mjs`, `claude plugin validate . --strict` and `claude plugin validate plugins/claude/dreamlake --strict`.
- Test on every surface (claude.ai, Claude desktop, Claude Code, ChatGPT web and desktop, Codex) before announcing a change.
