import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { checkRepo } from './check.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CLAUDE = 'plugins/claude/dreamlake';
const OPENAI = 'plugins/openai/dreamlake';
const CLAUDE_MANIFEST = `${CLAUDE}/.claude-plugin/plugin.json`;
const OPENAI_MANIFEST = `${OPENAI}/.codex-plugin/plugin.json`;
const SKIP = new Set(['.git', '.superpowers', 'node_modules']);

function copyRepo(t) {
  const dir = mkdtempSync(join(tmpdir(), 'check-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  cpSync(REPO, dir, {
    recursive: true,
    filter: (src) => !relative(REPO, src).split(sep).some((part) => SKIP.has(part)),
  });
  return dir;
}

const codes = (root, opts) => [...new Set(checkRepo(root, opts).map((p) => p.code))];

function editJson(root, rel, fn) {
  const path = join(root, rel);
  const json = JSON.parse(readFileSync(path, 'utf8'));
  fn(json);
  writeFileSync(path, `${JSON.stringify(json, null, 2)}\n`);
}

function write(root, rel, text) {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), text);
}

test('passes on the real tree', (t) => {
  assert.deepEqual(checkRepo(copyRepo(t)), []);
});

test('MCP_MISMATCH', (t) => {
  const root = copyRepo(t);
  write(root, `${OPENAI}/.mcp.json`, '{ "mcpServers": { "dreamlake": { "type": "http", "url": "https://example.test/mcp" } } }\n');
  assert.deepEqual(codes(root), ['MCP_MISMATCH']);
});

test('MCP_INVALID', (t) => {
  const root = copyRepo(t);
  const text = '{ "mcpServers": { "dreamlake": { "type": "http", "url": "https://mcp.dreamlake.ai/mcp", "headers": {} } } }\n';
  write(root, `${CLAUDE}/.mcp.json`, text);
  write(root, `${OPENAI}/.mcp.json`, text);
  assert.deepEqual(codes(root), ['MCP_INVALID']);
});

test('ASSET_MISMATCH', (t) => {
  const root = copyRepo(t);
  appendFileSync(join(root, OPENAI, 'assets/logo.svg'), ' ');
  assert.deepEqual(codes(root), ['ASSET_MISMATCH']);
});

test('SKILLS_MISMATCH', (t) => {
  const root = copyRepo(t);
  appendFileSync(join(root, OPENAI, 'skills/dreamlake-memos/SKILL.md'), ' ');
  assert.deepEqual(codes(root), ['SKILLS_MISMATCH']);
});

test('SKILL_INVALID', (t) => {
  const root = copyRepo(t);
  for (const vendor of [CLAUDE, OPENAI]) {
    const path = join(root, vendor, 'skills/dreamlake-memos/SKILL.md');
    writeFileSync(path, readFileSync(path, 'utf8').replace('\nname: dreamlake-memos\n', '\nname: dreamlake-memos\nversion: 1\n'));
  }
  assert.deepEqual(codes(root), ['SKILL_INVALID']);
});

test('SKILL_INVALID when a frontmatter value has an unquoted colon', (t) => {
  const root = copyRepo(t);
  for (const vendor of [CLAUDE, OPENAI]) {
    const path = join(root, vendor, 'skills/dreamlake-memos/SKILL.md');
    writeFileSync(path, readFileSync(path, 'utf8').replace(/\ncompatibility: [^\n]*\n/, '\ncompatibility: Needs dl: or MCP.\n'));
  }
  assert.deepEqual(codes(root), ['SKILL_INVALID']);
});

test('LOCK_MISMATCH', (t) => {
  const root = copyRepo(t);
  editJson(root, 'skills.lock.json', (j) => {
    j.skills = j.skills.filter((s) => s !== 'dreamlake-memos');
  });
  assert.deepEqual(codes(root), ['LOCK_MISMATCH']);
});

test('NAME_MISMATCH', (t) => {
  const root = copyRepo(t);
  editJson(root, CLAUDE_MANIFEST, (j) => {
    j.name = 'dream-lake';
  });
  assert.deepEqual(codes(root), ['NAME_MISMATCH']);
});

test('VERSION_MISMATCH', (t) => {
  const root = copyRepo(t);
  editJson(root, OPENAI_MANIFEST, (j) => {
    j.version = j.version.replace(/\d+$/, (n) => String(Number(n) + 1));
  });
  assert.deepEqual(codes(root), ['VERSION_MISMATCH']);
});

test('VERSION_INVALID', (t) => {
  const root = copyRepo(t);
  for (const m of [CLAUDE_MANIFEST, OPENAI_MANIFEST]) {
    editJson(root, m, (j) => {
      j.version = '1.0';
    });
  }
  assert.deepEqual(codes(root), ['VERSION_INVALID']);
});

test('TEXT_TOO_LONG', (t) => {
  const root = copyRepo(t);
  editJson(root, OPENAI_MANIFEST, (j) => {
    j.interface.shortDescription = 'x'.repeat(31);
  });
  assert.deepEqual(codes(root), ['TEXT_TOO_LONG']);
});

test('FIELD_MISSING', (t) => {
  const root = copyRepo(t);
  editJson(root, OPENAI_MANIFEST, (j) => {
    delete j.interface.composerIconDark;
  });
  assert.deepEqual(codes(root), ['FIELD_MISSING']);
});

test('PATH_MISSING', (t) => {
  const root = copyRepo(t);
  editJson(root, OPENAI_MANIFEST, (j) => {
    j.interface.logo = './assets/nope.png';
  });
  assert.deepEqual(codes(root), ['PATH_MISSING']);
});

test('PATH_OUTSIDE', (t) => {
  const root = copyRepo(t);
  editJson(root, OPENAI_MANIFEST, (j) => {
    j.interface.logo = '../logo.png';
  });
  assert.deepEqual(codes(root), ['PATH_OUTSIDE']);
});

test('SOURCE_MISSING', (t) => {
  const root = copyRepo(t);
  editJson(root, '.claude-plugin/marketplace.json', (j) => {
    j.plugins[0].source = './plugins/claude/nope';
  });
  assert.deepEqual(codes(root), ['SOURCE_MISSING']);
});

test('CROSS_VENDOR_FILE', (t) => {
  const root = copyRepo(t);
  write(root, `${CLAUDE}/.codex-plugin/plugin.json`, '{}\n');
  assert.deepEqual(codes(root), ['CROSS_VENDOR_FILE']);
});

test('FORBIDDEN_COMPONENT', (t) => {
  const root = copyRepo(t);
  write(root, `${OPENAI}/hooks/hooks.json`, '{}\n');
  assert.deepEqual(codes(root), ['FORBIDDEN_COMPONENT']);
});

test('claude icon differs from the brand logo', (t) => {
  const root = copyRepo(t);
  write(root, `${CLAUDE}/.claude-plugin/icon.png`, 'not the logo');
  assert.deepEqual(codes(root), ['ASSET_MISMATCH']);
});

test('claude icon is missing', (t) => {
  const root = copyRepo(t);
  rmSync(join(root, CLAUDE, '.claude-plugin/icon.png'), { force: true });
  assert.deepEqual(codes(root), ['ASSET_MISMATCH']);
});

test('claude plugin has no assets folder', (t) => {
  const root = copyRepo(t);
  write(root, `${CLAUDE}/assets/logo.svg`, '<svg/>\n');
  assert.deepEqual(codes(root), ['FORBIDDEN_COMPONENT']);
});

test('UNSUPPORTED_FIELD', (t) => {
  const root = copyRepo(t);
  editJson(root, CLAUDE_MANIFEST, (j) => {
    j.icon = './README.md';
  });
  assert.deepEqual(codes(root), ['UNSUPPORTED_FIELD']);
});

test('LICENSE_MISSING when the root LICENSE is gone', (t) => {
  const root = copyRepo(t);
  rmSync(join(root, 'LICENSE'));
  assert.deepEqual(codes(root), ['LICENSE_MISSING']);
});

// Writes the same file into both skills/ copies so SKILLS_MISMATCH stays quiet.
function writeBoth(root, rel, text) {
  for (const vendor of [CLAUDE, OPENAI]) write(root, `${vendor}/skills/${rel}`, text);
}

test('EXCLUDED_SKILL when a full-access launch skill is in the plugins', (t) => {
  const root = copyRepo(t);
  writeBoth(root, 'launch-codex-chat/SKILL.md', '---\nname: launch-codex-chat\ndescription: Starts Codex.\n---\n');
  editJson(root, 'skills.lock.json', (j) => {
    j.skills = [...j.skills, 'launch-codex-chat'].sort();
  });
  assert.deepEqual(codes(root), ['EXCLUDED_SKILL']);
});

test('DIRECTORY_LIMIT when a text file is over 256 KiB', (t) => {
  const root = copyRepo(t);
  writeBoth(root, 'dreamlake-memos/reference/big.md', 'x'.repeat(256 * 1024 + 1));
  assert.deepEqual(codes(root), ['DIRECTORY_LIMIT']);
});

test('DIRECTORY_LIMIT when the Claude plugin has more than 512 files', (t) => {
  const root = copyRepo(t);
  for (let i = 0; i < 513; i++) writeBoth(root, `dreamlake-memos/many/${i}.md`, 'x\n');
  assert.deepEqual(codes(root), ['DIRECTORY_LIMIT']);
});

test('DIRECTORY_LIMIT when the Claude plugin holds a symlink', (t) => {
  const root = copyRepo(t);
  for (const vendor of [CLAUDE, OPENAI]) symlinkSync('SKILL.md', join(root, vendor, 'skills/dreamlake-memos/link.md'));
  assert.deepEqual(codes(root), ['DIRECTORY_LIMIT']);
});

test('LICENSE_MISSING when the OpenAI manifest names no license', (t) => {
  const root = copyRepo(t);
  editJson(root, OPENAI_MANIFEST, (j) => {
    delete j.license;
  });
  assert.deepEqual(codes(root), ['LICENSE_MISSING']);
});

test('PRIVACY_MISSING when a plugin README has no Privacy link', (t) => {
  const root = copyRepo(t);
  const path = join(root, CLAUDE, 'README.md');
  writeFileSync(path, readFileSync(path, 'utf8').replaceAll('[Privacy](', '[Data]('));
  assert.deepEqual(codes(root), ['PRIVACY_MISSING']);
});

test('PRIVACY_MISSING when PRIVACY.md is gone', (t) => {
  const root = copyRepo(t);
  rmSync(join(root, 'PRIVACY.md'));
  assert.deepEqual(codes(root), ['PRIVACY_MISSING']);
});

test('FIELD_MISSING when a listing URL the review needs is gone', (t) => {
  const root = copyRepo(t);
  editJson(root, OPENAI_MANIFEST, (j) => {
    delete j.interface.privacyPolicyURL;
  });
  assert.deepEqual(codes(root), ['FIELD_MISSING']);
});

test('URL_INVALID when a listing URL is not plain https', (t) => {
  const root = copyRepo(t);
  editJson(root, OPENAI_MANIFEST, (j) => {
    j.interface.supportURL = 'http://github.com/dreamlake-ai/dreamlake-plugins/issues';
  });
  assert.deepEqual(codes(root), ['URL_INVALID']);
});

test('SECRET_LIKE', (t) => {
  const root = copyRepo(t);
  const token = 'Bearer ' + 'eyJhbGciOiJIUzI1NiJ9' + '.e30.x';
  appendFileSync(join(root, OPENAI, 'README.md'), `\nAuthorization: ${token}\n`);
  assert.deepEqual(codes(root), ['SECRET_LIKE']);
});

test('VERSION_NOT_BUMPED', (t) => {
  const root = copyRepo(t);
  const git = (...args) =>
    execFileSync('git', ['-C', root, '-c', 'user.name=test', '-c', 'user.email=test@example.com', ...args], {
      stdio: 'pipe',
    })
      .toString()
      .trim();
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('commit', '-qm', 'base');
  const base = git('rev-parse', 'HEAD');

  appendFileSync(join(root, OPENAI, 'README.md'), '\nMore.\n');
  git('commit', '-qam', 'edit a plugin file');
  assert.deepEqual(codes(root, { base }), ['VERSION_NOT_BUMPED']);

  for (const m of [CLAUDE_MANIFEST, OPENAI_MANIFEST]) {
    editJson(root, m, (j) => {
      j.version = j.version.replace(/\d+$/, (n) => String(Number(n) + 1));
    });
  }
  git('commit', '-qam', 'bump');
  assert.deepEqual(codes(root, { base }), []);
});

test('zero base skips bump rule', (t) => {
  const root = copyRepo(t);
  appendFileSync(join(root, OPENAI, 'README.md'), '\nMore.\n');
  assert.deepEqual(codes(root, { base: '0'.repeat(40) }), []);
});
