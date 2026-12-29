# Directory listing materials

What to paste and upload when listing DreamLake in Anthropic's and OpenAI's directories. Everything here is public. Reviewer credentials go only in the review forms, never in this repository.

## Claude

- **Plugin:** submit the folder `plugins/claude/dreamlake` of this repository.
- **Connector** (`https://mcp.dreamlake.ai/mcp`): the listing copy is in [claude/listing.md](claude/listing.md), and the carousel screenshots and their prompts are in [claude/screenshots](claude/screenshots/README.md).

## ChatGPT and Codex

Upload the ZIP that `node scripts/pack-openai.mjs` writes to `dist/`. It is `plugins/openai/dreamlake` plus the test cases and release notes in [openai/review.json](openai/review.json) and the MCP server's sign-in settings. Until the terms of service URL (`interface.termsOfServiceURL`) and the demo video URL (`review.demo_recording_url`) exist, `--draft` builds it without them.

**Iframes**, for the review form: the artifact views embed pages from https://dreamlake.ai, which DreamLake operates. Each embedded page is the live preview of an artifact (an interactive report or small web app) in the signed-in user's DreamLake account, so they can use it without leaving the conversation. Nothing from another domain is embedded.

**Test account:** the test cases expect an account that signs in with email and password only (no MFA or codes) and holds a few English memos, one of them about gripper calibration, and at least one project.

## Updating

- Re-render the screenshots after DreamLake's MCP views change: `node scripts/render-screenshots.mjs --mcp <dreamlake-mcp checkout>`. Sample data is in [claude/scenes.mjs](claude/scenes.mjs); keep it made up and in English.
- Each upload to OpenAI needs a new plugin version and new release notes.
