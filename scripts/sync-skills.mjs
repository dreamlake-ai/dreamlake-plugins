#!/usr/bin/env node
// Copies the latest stable dreamlake-skills release into both vendor plugins.
// Usage: node scripts/sync-skills.mjs [--tag <tag>]
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const SOURCE_REPO = 'dreamlake-ai/dreamlake-skills';
export const COMPATIBILITY =
  "Needs the DreamLake MCP tools or the DreamLake CLI (dl). Before the first DreamLake step, check which works (call whoami; run `command -v dl || ls ~/.local/bin/dl`, `dl auth status` and, in Codex, `env | grep CODEX_SANDBOX`). If a check or a DreamLake command fails, read ../dreamlake-cli/actions/setup.md and give the user its fix before you answer; never just stop. In claude.ai, the Claude app or ChatGPT, use the MCP tools; the CLI runs only on the user's computer.";
// Catalog skills the plugins leave out. These start new Claude or Codex
// sessions with permission prompts and the sandbox turned off; Anthropic's
// directory policy forbids getting around those guardrails, and its security
// scan rejects plugins that change Claude's permission settings. Users who
// want them can still install them with `dl skill`.
export const EXCLUDED_SKILLS = ['launch-claude-remote', 'launch-codex-chat'];
const SKILL_DIRS = ['plugins/claude/dreamlake/skills', 'plugins/openai/dreamlake/skills'];
const MANIFESTS = ['plugins/claude/dreamlake/.claude-plugin/plugin.json', 'plugins/openai/dreamlake/.codex-plugin/plugin.json'];
const LOCK = 'skills.lock.json';

// Adds the compatibility line right after the frontmatter description,
// unless the frontmatter already has one.
export function addCompatibility(text) {
  const lines = text.split('\n');
  if (lines[0] !== '---') return text;
  const end = lines.indexOf('---', 1);
  if (end < 0) return text;
  const front = lines.slice(1, end);
  if (front.some((l) => /^compatibility\s*:/.test(l))) return text;
  const d = front.findIndex((l) => /^description\s*:/.test(l));
  if (d < 0) return text;
  let at = d + 1; // skip indented continuation lines of the description
  while (at < front.length && /^\s+\S/.test(front[at])) at++;
  front.splice(at, 0, `compatibility: ${COMPATIBILITY}`);
  return ['---', ...front, ...lines.slice(end)].join('\n');
}

export function bumpPatch(version) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!m) throw new Error(`VERSION_INVALID: ${version}`);
  return `${m[1]}.${m[2]}.${Number(m[3]) + 1}`;
}

function listFiles(dir) {
  const out = [];
  const walk = (d, rel) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(join(d, e.name), r);
      else out.push(r);
    }
  };
  if (existsSync(dir)) walk(dir, '');
  return out.sort();
}

function sameTree(a, b) {
  const fa = listFiles(a);
  const fb = listFiles(b);
  if (fa.length !== fb.length || fa.some((f, i) => f !== fb[i])) return false;
  return fa.every((f) => readFileSync(join(a, f)).equals(readFileSync(join(b, f))));
}

function readJson(path) {
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null;
}

// release.dir is an extracted skills.tar.gz: catalog.json plus one folder per skill.
export function applyRelease(root, { dir, tag, sha256 }) {
  const catalog = JSON.parse(readFileSync(join(dir, 'catalog.json'), 'utf8'));
  const skills = Object.keys(catalog.skills ?? {})
    .filter((name) => !EXCLUDED_SKILLS.includes(name))
    .sort();
  if (skills.length === 0) throw new Error('CATALOG_EMPTY: catalog.json lists no skills');
  for (const name of skills) {
    if (!existsSync(join(dir, name, 'SKILL.md'))) throw new Error(`SKILL_MISSING: ${name} has no SKILL.md`);
  }

  const stage = mkdtempSync(join(tmpdir(), 'dl-skills-'));
  try {
    for (const name of skills) {
      cpSync(join(dir, name), join(stage, name), { recursive: true });
      const md = join(stage, name, 'SKILL.md');
      writeFileSync(md, addCompatibility(readFileSync(md, 'utf8')));
    }

    const oldLock = readJson(join(root, LOCK));
    const lock = { source: SOURCE_REPO, tag, sha256, skills };
    const treeChanged = SKILL_DIRS.some((d) => !sameTree(stage, join(root, d)));
    const lockChanged = JSON.stringify(oldLock) !== JSON.stringify(lock);
    const bump = treeChanged && oldLock !== null;
    if (bump) {
      for (const m of MANIFESTS) {
        if (!existsSync(join(root, m))) throw new Error(`MANIFEST_MISSING: ${m}`);
      }
    }

    if (treeChanged) {
      for (const d of SKILL_DIRS) {
        rmSync(join(root, d), { recursive: true, force: true });
        mkdirSync(dirname(join(root, d)), { recursive: true });
        cpSync(stage, join(root, d), { recursive: true });
      }
    }
    if (lockChanged) writeFileSync(join(root, LOCK), `${JSON.stringify(lock, null, 2)}\n`);
    if (bump) {
      for (const m of MANIFESTS) {
        const path = join(root, m);
        const text = readFileSync(path, 'utf8');
        const next = text.replace(/("version"\s*:\s*")(\d+\.\d+\.\d+)(")/, (_, a, v, b) => `${a}${bumpPatch(v)}${b}`);
        writeFileSync(path, next);
      }
    }
    return { changed: treeChanged || lockChanged, bumped: bump, skills };
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

async function getJson(url, token) {
  const headers = { accept: 'application/vnd.github+json', 'user-agent': 'dreamlake-plugins-sync' };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`GITHUB_API: ${res.status} for ${url}`);
  return res.json();
}

function pickAsset(release) {
  const asset = (release.assets ?? []).find((a) => a.name === 'skills.tar.gz');
  const m = /^sha256:([0-9a-f]+)$/i.exec(asset?.digest ?? '');
  return asset && m ? { tag: release.tag_name, url: asset.browser_download_url, sha256: m[1].toLowerCase() } : null;
}

export async function latestStableRelease(repo, { apiBase = 'https://api.github.com', token } = {}) {
  const releases = await getJson(`${apiBase}/repos/${repo}/releases?per_page=30`, token);
  for (const r of releases) {
    if (r.draft || r.prerelease) continue;
    const picked = pickAsset(r);
    if (picked) return picked;
  }
  throw new Error(`NO_STABLE_RELEASE: no stable release of ${repo} has skills.tar.gz with a sha256 digest`);
}

async function releaseByTag(repo, tag, { apiBase = 'https://api.github.com', token } = {}) {
  const r = await getJson(`${apiBase}/repos/${repo}/releases/tags/${encodeURIComponent(tag)}`, token);
  const picked = pickAsset(r);
  if (!picked) throw new Error(`NO_ASSET: ${tag} has no skills.tar.gz with a sha256 digest`);
  return picked;
}

export async function downloadVerified(url, dest, sha256) {
  const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`DOWNLOAD_FAILED: ${res.status} for ${url}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  const got = createHash('sha256').update(bytes).digest('hex');
  if (got !== sha256.toLowerCase()) throw new Error(`SHA_MISMATCH: expected ${sha256}, got ${got}`);
  writeFileSync(dest, bytes);
}

async function main() {
  const args = process.argv.slice(2);
  const i = args.indexOf('--tag');
  const tag = i >= 0 ? args[i + 1] : undefined;
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || undefined;

  const release = tag ? await releaseByTag(SOURCE_REPO, tag, { token }) : await latestStableRelease(SOURCE_REPO, { token });
  const before = readJson(join(root, LOCK));
  const work = mkdtempSync(join(tmpdir(), 'dl-sync-'));
  try {
    const tgz = join(work, 'skills.tar.gz');
    await downloadVerified(release.url, tgz, release.sha256);
    const dir = join(work, 'release');
    mkdirSync(dir);
    execFileSync('tar', ['-xzf', tgz, '-C', dir]);
    const result = applyRelease(root, { dir, tag: release.tag, sha256: release.sha256 });
    console.log(result.changed ? `synced ${before?.tag ?? 'none'} -> ${release.tag}` : `up to date ${release.tag}`);
    if (process.env.GITHUB_OUTPUT) {
      appendFileSync(process.env.GITHUB_OUTPUT, `changed=${result.changed}\ntag=${release.tag}\nsha256=${release.sha256}\n`);
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
