# Privacy

This notice covers the DreamLake plugin in this repository and the DreamLake connector it adds to Claude, ChatGPT and Codex (`https://mcp.dreamlake.ai/mcp`).

Last updated: December 29, 2026

## The plugin

The plugin is a set of files: skills, which are instructions for the AI app, and the address of the DreamLake connector. It collects and sends nothing by itself.

## Signing in

You connect with your DreamLake account: you sign in through DreamLake's sign-in service (`auth.vuer.ai`) and approve the app on a DreamLake consent page. The connector then stores, on Amazon Web Services:

- the app's registration (its name and redirect addresses), so it can sign in again;
- for each connection, your DreamLake user ID, namespace and the access you granted, with your DreamLake credentials encrypted by AWS KMS. Access tokens expire after 1 hour and refresh tokens after 30 days. Tokens are stored only as SHA-256 hashes.

Your email address is shown on the consent page and kept for at most 10 minutes while you decide.

## Using the tools

When your AI app calls a DreamLake tool, the connector sends the request to the DreamLake service (`api.dreamlake.ai`) as you and returns the result to the app. It reads or changes only what your DreamLake account can, and it doesn't keep tool inputs or results. Your content stays in your DreamLake account.

The provider of your AI app, such as Anthropic or OpenAI, receives the results its app asks for and handles them under its own privacy policy.

## Logs

To keep the connector working and secure, it logs each request's tool name, duration, outcome and the kind of app (for example Claude or ChatGPT). These logs never contain your identity, tool inputs, results or tokens. Like any website, the hosting infrastructure processes network data such as IP addresses to deliver and protect the service.

## The DreamLake CLI

In Claude Code and Codex, the skills can run the DreamLake CLI (`dl`) on your computer. It sends requests to DreamLake as you, for example to upload or download files. If you ask, the skills can also set up the CLI to save your local Claude Code or Codex sessions to your DreamLake account so you can search them later. Nothing is saved until you set it up and agree, and you can disable it at any time.

## Sharing

The connector doesn't sell your data or share it with anyone for advertising. It runs on Amazon Web Services in the United States.

## Your choices

- Disconnect DreamLake in your AI app at any time.
- Manage or delete your DreamLake content at [dreamlake.ai](https://dreamlake.ai).
- Questions or requests: email love@fortyfive.ai.

We update this page when the plugin or connector changes how it handles data.
