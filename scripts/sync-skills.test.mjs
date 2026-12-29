import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  addCompatibility,
  applyRelease,
  bumpPatch,
  downloadVerified,
  latestStableRelease,
} from './sync-skills.mjs';

const LINE =
  "compatibility: Needs the DreamLake MCP tools or the DreamLake CLI (dl). Before the first DreamLake step, check which works (call whoami; run `command -v dl || ls ~/.local/bin/dl`, `dl auth status` and, in Codex, `env | grep CODEX_SANDBOX`). If a check or a DreamLake command fails, read ../dreamlake-cli/actions/setup.md and give the user its fix before you answer; never just stop. In claude.ai, the Claude app or ChatGPT, use the MCP tools; the CLI runs only on the user's computer.";
const CLAUDE = 'plugins/claude/dreamlake';
const OPENAI = 'plugins/openai/dreamlake';

function tempDir(t, prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function skillText(name, body = `# ${name}\n`) {
  return `---\nname: ${name}\ndescription: Does ${name} things.\n---\n\n${body}`;
}

function writeFile(path, text) {
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, text);
}

function makeRepo(t) {
  const root = tempDir(t, 'repo-');
  writeFile(join(root, CLAUDE, '.claude-plugin/plugin.json'), '{\n  "name": "dreamlake",\n  "version": "1.0.0"\n}\n');
  writeFile(join(root, OPENAI, '.codex-plugin/plugin.json'), '{\n  "name": "dreamlake",\n  "version": "1.0.0"\n}\n');
  return root;
}

// skills: { name: SKILL.md text }, catalog: names listed in catalog.json
function makeRelease(t, skills, catalog = Object.keys(skills)) {
  const dir = tempDir(t, 'release-');
  writeFile(
    join(dir, 'catalog.json'),
    JSON.stringify({ schema: 1, skills: Object.fromEntries(catalog.map((n) => [n, { description: n }])) }),
  );
  for (const [name, text] of Object.entries(skills)) {
    writeFile(join(dir, name, 'SKILL.md'), text);
    writeFile(join(dir, name, 'reference', 'notes.md'), `notes for ${name}\n`);
  }
  return dir;
}

function version(root, manifest) {
  return JSON.parse(readFileSync(join(root, manifest), 'utf8')).version;
}

function listTree(dir) {
  const out = [];
  const walk = (d, rel) => {
    for (const e of readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(join(d, e.name), r);
      else out.push([r, readFileSync(join(d, e.name), 'utf8')]);
    }
  };
  walk(dir, '');
  return out;
}

async function stub(t, handler) {
  const server = createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  return `http://127.0.0.1:${server.address().port}`;
}

test('addCompatibility adds the line after description', () => {
  const out = addCompatibility(skillText('a'));
  const lines = out.split('\n');
  const i = lines.indexOf('description: Does a things.');
  assert.ok(i > 0);
  assert.equal(lines[i + 1], LINE);
  assert.equal(out.split(LINE).length, 2);
});

test('COMPATIBILITY is safe as a plain YAML value', () => {
  const value = LINE.slice('compatibility: '.length);
  assert.doesNotMatch(value, /: |\s#|:$/);
  assert.doesNotMatch(value, /^[-?:,\[\]{}#&*!|>'"%@`]/);
});

test('addCompatibility keeps an upstream compatibility', () => {
  const text = '---\nname: a\ndescription: Does a things.\ncompatibility: x\n---\n\n# a\n';
  assert.equal(addCompatibility(text), text);
});

test('addCompatibility is idempotent', () => {
  const once = addCompatibility(skillText('a'));
  assert.equal(addCompatibility(once), once);
});

test('bumpPatch', () => {
  assert.equal(bumpPatch('1.0.0'), '1.0.1');
  assert.equal(bumpPatch('1.2.9'), '1.2.10');
});

test('first import copies catalog skills to both vendors', (t) => {
  const root = makeRepo(t);
  const dir = makeRelease(t, { a: skillText('a'), b: skillText('b'), _template: skillText('_template') }, ['a', 'b']);
  const result = applyRelease(root, { dir, tag: 'v1', sha256: 'aa11' });

  assert.deepEqual(result, { changed: true, bumped: false, skills: ['a', 'b'] });
  const claude = listTree(join(root, CLAUDE, 'skills'));
  assert.deepEqual(claude, listTree(join(root, OPENAI, 'skills')));
  assert.deepEqual(readdirSync(join(root, CLAUDE, 'skills')).sort(), ['a', 'b']);
  for (const name of ['a', 'b']) {
    assert.ok(readFileSync(join(root, CLAUDE, 'skills', name, 'SKILL.md'), 'utf8').includes(`\n${LINE}\n`));
  }
  assert.deepEqual(JSON.parse(readFileSync(join(root, 'skills.lock.json'), 'utf8')), {
    source: 'dreamlake-ai/dreamlake-skills',
    tag: 'v1',
    sha256: 'aa11',
    skills: ['a', 'b'],
  });
  assert.equal(version(root, `${CLAUDE}/.claude-plugin/plugin.json`), '1.0.0');
  assert.equal(version(root, `${OPENAI}/.codex-plugin/plugin.json`), '1.0.0');
});

test('a new release replaces skills and bumps once', (t) => {
  const root = makeRepo(t);
  applyRelease(root, { dir: makeRelease(t, { a: skillText('a'), b: skillText('b') }), tag: 'v1', sha256: 'aa11' });
  const dir2 = makeRelease(t, { a: skillText('a', '# a, edited\n'), c: skillText('c') });
  const result = applyRelease(root, { dir: dir2, tag: 'v2', sha256: 'bb22' });

  assert.deepEqual(result, { changed: true, bumped: true, skills: ['a', 'c'] });
  for (const vendor of [CLAUDE, OPENAI]) {
    assert.deepEqual(readdirSync(join(root, vendor, 'skills')).sort(), ['a', 'c']);
    assert.ok(readFileSync(join(root, vendor, 'skills', 'a', 'SKILL.md'), 'utf8').includes('# a, edited'));
  }
  assert.equal(version(root, `${CLAUDE}/.claude-plugin/plugin.json`), '1.0.1');
  assert.equal(version(root, `${OPENAI}/.codex-plugin/plugin.json`), '1.0.1');
  assert.equal(JSON.parse(readFileSync(join(root, 'skills.lock.json'), 'utf8')).tag, 'v2');
});

test('the same release is a no-op', (t) => {
  const root = makeRepo(t);
  applyRelease(root, { dir: makeRelease(t, { a: skillText('a') }), tag: 'v1', sha256: 'aa11' });
  const dir2 = makeRelease(t, { a: skillText('a', '# a, edited\n') });
  applyRelease(root, { dir: dir2, tag: 'v2', sha256: 'bb22' });
  const result = applyRelease(root, { dir: dir2, tag: 'v2', sha256: 'bb22' });

  assert.equal(result.changed, false);
  assert.equal(version(root, `${CLAUDE}/.claude-plugin/plugin.json`), '1.0.1');
  assert.equal(version(root, `${OPENAI}/.codex-plugin/plugin.json`), '1.0.1');
});

test('skills that start sessions with permission prompts off stay out', (t) => {
  const root = makeRepo(t);
  const skills = { a: skillText('a'), 'launch-claude-remote': skillText('launch-claude-remote'), 'launch-codex-chat': skillText('launch-codex-chat') };
  const result = applyRelease(root, { dir: makeRelease(t, skills), tag: 'v1', sha256: 'aa11' });

  assert.deepEqual(result.skills, ['a']);
  for (const vendor of [CLAUDE, OPENAI]) assert.deepEqual(readdirSync(join(root, vendor, 'skills')), ['a']);
  assert.deepEqual(JSON.parse(readFileSync(join(root, 'skills.lock.json'), 'utf8')).skills, ['a']);
});

test('a catalog skill without a folder fails', (t) => {
  const root = makeRepo(t);
  applyRelease(root, { dir: makeRelease(t, { a: skillText('a') }), tag: 'v1', sha256: 'aa11' });
  const before = [listTree(join(root, CLAUDE, 'skills')), listTree(join(root, OPENAI, 'skills'))];
  const lockBefore = readFileSync(join(root, 'skills.lock.json'), 'utf8');

  const dir2 = makeRelease(t, { a: skillText('a', '# changed\n') }, ['a', 'd']);
  assert.throws(() => applyRelease(root, { dir: dir2, tag: 'v2', sha256: 'bb22' }), /SKILL_MISSING/);
  assert.deepEqual([listTree(join(root, CLAUDE, 'skills')), listTree(join(root, OPENAI, 'skills'))], before);
  assert.equal(readFileSync(join(root, 'skills.lock.json'), 'utf8'), lockBefore);
});

test('latestStableRelease skips drafts and pre-releases', async (t) => {
  const asset = (tag, hex) => ({ name: 'skills.tar.gz', browser_download_url: `https://example.test/${tag}.tgz`, digest: `sha256:${hex}` });
  const releases = [
    { tag_name: 'v3', draft: true, prerelease: false, assets: [asset('v3', 'cc03')] },
    { tag_name: 'v2', draft: false, prerelease: true, assets: [asset('v2', 'bb02')] },
    { tag_name: 'v1', draft: false, prerelease: false, assets: [{ name: 'catalog.json', digest: 'sha256:00' }, asset('v1', 'aa01')] },
  ];
  let path = '';
  const apiBase = await stub(t, (req, res) => {
    path = req.url;
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(releases));
  });

  const got = await latestStableRelease('acme/skills', { apiBase });
  assert.deepEqual(got, { tag: 'v1', url: 'https://example.test/v1.tgz', sha256: 'aa01' });
  assert.ok(path.startsWith('/repos/acme/skills/releases'));
});

test('downloadVerified rejects a wrong sha256', async (t) => {
  const base = await stub(t, (req, res) => res.end('hello'));
  const dest = join(tempDir(t, 'dl-'), 'skills.tar.gz');
  await assert.rejects(downloadVerified(`${base}/skills.tar.gz`, dest, '0'.repeat(64)), /SHA_MISMATCH/);
  assert.equal(existsSync(dest), false);
});

test('downloadVerified writes the file when the sha256 matches', async (t) => {
  const base = await stub(t, (req, res) => res.end('hello'));
  const dest = join(tempDir(t, 'dl-'), 'skills.tar.gz');
  const sha = createHash('sha256').update('hello').digest('hex');
  await downloadVerified(`${base}/skills.tar.gz`, dest, sha);
  assert.equal(readFileSync(dest, 'utf8'), 'hello');
});
