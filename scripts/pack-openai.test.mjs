import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { MCP_AUTH, buildPackage, checkPackage, loadPackage, packOpenai } from './pack-openai.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function tempDir(t, prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// A copy of the plugin folder and review file that a test can change freely.
function copyPackage(t) {
  const root = tempDir(t, 'pack-');
  cpSync(join(REPO, 'plugins/openai/dreamlake'), join(root, 'plugins/openai/dreamlake'), { recursive: true });
  cpSync(join(REPO, 'listing/openai/review.json'), join(root, 'listing/openai/review.json'));
  return root;
}

const codes = (pkg, opts) => [...new Set(checkPackage(pkg, opts).errors.map((e) => e.code))];

test('the real package passes, missing only what the company still provides', () => {
  const pkg = loadPackage(REPO);
  const { errors, missing } = checkPackage(pkg, { draft: true });
  assert.deepEqual(errors, []);
  assert.deepEqual(missing.sort(), ['interface.termsOfServiceURL', 'review.demo_recording_url']);
});

test('without --draft the missing items are errors', () => {
  assert.deepEqual(codes(loadPackage(REPO)).sort(), ['DEMO_URL_MISSING', 'URL_MISSING']);
});

test('the MCP server gets DCR sign-in and keeps its URL', () => {
  const { mcp } = buildPackage(loadPackage(REPO));
  const server = mcp.mcpServers.dreamlake;
  assert.equal(server.url, 'https://mcp.dreamlake.ai/mcp');
  assert.deepEqual(server.extensions['com.openai'].auth, MCP_AUTH);
  assert.equal(MCP_AUTH.client.mode, 'dcr');
});

test('review and publication details go under extensions.com.openai', () => {
  const { manifest } = buildPackage(loadPackage(REPO));
  const openai = manifest.extensions['com.openai'];
  assert.equal(openai.review.test_cases.positive.length, 5);
  assert.equal(openai.review.test_cases.negative.length, 3);
  assert.ok(openai.publication.release_notes);
  assert.equal(manifest.interface.displayName, 'DreamLake');
});

test('listing text over the submission limits is an error', () => {
  const pkg = loadPackage(REPO);
  pkg.manifest.interface.displayName = 'D'.repeat(31);
  pkg.manifest.interface.shortDescription = 'S'.repeat(31);
  pkg.manifest.interface.defaultPrompt = ['a', 'b', 'c', 'd'];
  assert.deepEqual(codes(pkg, { draft: true }).sort(), ['PROMPTS_INVALID', 'TEXT_TOO_LONG']);
});

test('starter prompts must be short, different and free of @mentions', () => {
  for (const prompts of [['P'.repeat(129)], ['List my projects', 'List my projects'], ['Ask @DreamLake for my memos']]) {
    const pkg = loadPackage(REPO);
    pkg.manifest.interface.defaultPrompt = prompts;
    assert.deepEqual(codes(pkg, { draft: true }), ['PROMPTS_INVALID'], JSON.stringify(prompts));
  }
});

test('a brand color without enough contrast is an error', () => {
  const pkg = loadPackage(REPO);
  pkg.manifest.interface.brandColor = '#ffff66';
  pkg.manifest.interface.brandColorDark = '#222222';
  assert.deepEqual(codes(pkg, { draft: true }), ['COLOR_INVALID']);
});

test('review needs five complete positive cases and three negative cases', () => {
  const fewerPositive = loadPackage(REPO);
  fewerPositive.review.review.test_cases.positive.pop();
  assert.deepEqual(codes(fewerPositive, { draft: true }), ['TEST_CASES_INVALID']);

  const fewerNegative = loadPackage(REPO);
  fewerNegative.review.review.test_cases.negative.pop();
  assert.deepEqual(codes(fewerNegative, { draft: true }), ['TEST_CASES_INVALID']);

  const incomplete = loadPackage(REPO);
  delete incomplete.review.review.test_cases.positive[0].tools_triggered;
  assert.deepEqual(codes(incomplete, { draft: true }), ['TEST_CASES_INVALID']);
});

test('release notes are required', () => {
  const pkg = loadPackage(REPO);
  pkg.review.publication.release_notes = ' ';
  assert.deepEqual(codes(pkg, { draft: true }), ['RELEASE_NOTES_MISSING']);
});

test('listing URLs must be plain HTTPS', () => {
  const http = loadPackage(REPO);
  http.manifest.interface.supportURL = 'http://github.com/dreamlake-ai/dreamlake-plugins/issues';
  assert.deepEqual(codes(http, { draft: true }), ['URL_INVALID']);

  const credentials = loadPackage(REPO);
  credentials.manifest.interface.websiteURL = 'https://user:secret@dreamlake.ai';
  assert.deepEqual(codes(credentials, { draft: true }), ['URL_INVALID']);
});

test('icons must exist and be square', (t) => {
  const missing = loadPackage(REPO);
  missing.manifest.interface.composerIcon = './assets/missing.svg';
  assert.deepEqual(codes(missing, { draft: true }), ['ICON_INVALID']);

  const root = copyPackage(t);
  const wide = loadPackage(root);
  writeFileSync(join(wide.dir, 'assets/wide.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 48"/>');
  wide.manifest.interface.logo = './assets/wide.svg';
  assert.deepEqual(codes(wide, { draft: true }), ['ICON_INVALID']);
});

test('the MCP config allows one server and no headers', () => {
  const pkg = loadPackage(REPO);
  pkg.mcp.mcpServers.dreamlake.headers = { Authorization: 'Bearer x' };
  assert.deepEqual(codes(pkg, { draft: true }), ['MCP_INVALID']);

  const two = loadPackage(REPO);
  two.mcp.mcpServers.other = { type: 'http', url: 'https://example.com/mcp' };
  assert.deepEqual(codes(two, { draft: true }), ['MCP_INVALID']);
});

test('lifecycle hooks and app references block submission', (t) => {
  const root = copyPackage(t);
  const pkg = loadPackage(root);
  pkg.manifest.hooks = './hooks.json';
  writeFileSync(join(pkg.dir, '.app.json'), '{}');
  assert.deepEqual(codes(pkg, { draft: true }), ['UNSUPPORTED_CONTENT']);
});

test('packing writes a ZIP of the plugin with the merged files', (t) => {
  const root = copyPackage(t);
  const out = tempDir(t, 'dist-');
  const { zip, missing } = packOpenai(root, { out, draft: true });
  assert.match(zip, /dreamlake-openai-\d+\.\d+\.\d+-draft\.zip$/);
  assert.equal(missing.length, 2);
  const mcp = JSON.parse(execFileSync('unzip', ['-p', zip, '.mcp.json'], { encoding: 'utf8' }));
  assert.deepEqual(mcp.mcpServers.dreamlake.extensions['com.openai'].auth, MCP_AUTH);
  const manifest = JSON.parse(execFileSync('unzip', ['-p', zip, '.codex-plugin/plugin.json'], { encoding: 'utf8' }));
  assert.equal(manifest.extensions['com.openai'].review.test_cases.positive.length, 5);
  const listed = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).split('\n').filter((l) => l && !l.endsWith('/'));
  const files = readdirSync(join(root, 'plugins/openai/dreamlake'), { recursive: true, withFileTypes: true }).filter((d) => d.isFile() && d.name !== '.DS_Store');
  assert.equal(listed.length, files.length);
  assert.ok(listed.includes('assets/logo.png'));
});

test('packing refuses a package with errors', (t) => {
  const root = copyPackage(t);
  assert.throws(() => packOpenai(root, { out: tempDir(t, 'dist-') }), /termsOfServiceURL/);
});
