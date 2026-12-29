#!/usr/bin/env node
// Build the ZIP to upload at platform.openai.com/plugins: the Codex plugin in
// plugins/openai/dreamlake, plus the review details in listing/openai/review.json
// and the MCP server's sign-in settings, checked against OpenAI's submission
// limits (developers.openai.com/plugins/deploy/submission).
// Usage: node scripts/pack-openai.mjs [--draft] [--out <dir>]
// --draft packs even when the terms URL or demo video URL is still missing.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PLUGIN = 'plugins/openai/dreamlake';
const REVIEW = 'listing/openai/review.json';
const MCP_ORIGIN = 'https://mcp.dreamlake.ai';
export const MCP_AUTH = {
  type: 'oauth',
  authorizationUrl: `${MCP_ORIGIN}/authorize`,
  tokenUrl: `${MCP_ORIGIN}/token`,
  registrationUrl: `${MCP_ORIGIN}/register`,
  client: { mode: 'dcr' },
};
const TEXT_LIMITS = { displayName: 30, shortDescription: 30, longDescription: 4000, developerName: 80 };
const LISTING_URLS = ['websiteURL', 'supportURL', 'privacyPolicyURL', 'termsOfServiceURL'];
const REQUIRED_ICONS = ['composerIcon', 'logo'];
const OPTIONAL_ICONS = ['composerIconDark', 'logoDark'];
const POSITIVE_FIELDS = ['description', 'prompt', 'tools_triggered', 'expected_behavior'];
const NEGATIVE_FIELDS = ['description', 'prompt'];

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

export function loadPackage(root) {
  const dir = join(root, PLUGIN);
  return {
    dir,
    manifest: readJson(join(dir, '.codex-plugin/plugin.json')),
    mcp: readJson(join(dir, '.mcp.json')),
    review: readJson(join(root, REVIEW)),
  };
}

// The manifest and MCP config as uploaded: review and publication details under
// extensions.com.openai, and sign-in settings on the MCP server entry.
export function buildPackage(pkg) {
  const manifest = structuredClone(pkg.manifest);
  const own = manifest.extensions?.['com.openai'] ?? {};
  manifest.extensions = {
    ...manifest.extensions,
    'com.openai': { ...own, review: pkg.review.review, publication: pkg.review.publication },
  };
  const mcp = structuredClone(pkg.mcp);
  for (const server of Object.values(mcp.mcpServers ?? {})) {
    server.extensions = { ...server.extensions, 'com.openai': { ...server.extensions?.['com.openai'], auth: MCP_AUTH } };
  }
  return { manifest, mcp };
}

function isPlainHttps(value) {
  if (typeof value !== 'string' || value.length > 1024) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function svgSize(text) {
  const tag = text.match(/<svg\b[^>]*>/i)?.[0] ?? '';
  const number = (name) => {
    const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*["']\\s*([\\d.]+)(?:px)?\\s*["']`));
    return m ? Number(m[1]) : null;
  };
  const [width, height] = [number('width'), number('height')];
  if (width && height) return [width, height];
  const box = tag.match(/viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*["']/i);
  return box ? [Number(box[1]), Number(box[2])] : null;
}

function iconProblem(dir, rel) {
  if (typeof rel !== 'string' || !rel.startsWith('./')) return 'use a ./ path inside the plugin';
  const file = join(dir, rel);
  if (!existsSync(file)) return `${rel} does not exist`;
  if (statSync(file).size > 5 * 1024 * 1024) return `${rel} is over 5 MiB`;
  const ext = extname(file).toLowerCase();
  let size = null;
  if (ext === '.png') {
    const bytes = readFileSync(file);
    if (bytes.toString('ascii', 12, 16) === 'IHDR') size = [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
  } else if (ext === '.svg') {
    size = svgSize(readFileSync(file, 'utf8'));
  } else if (ext === '.jpg' || ext === '.jpeg' || ext === '.webp') {
    return null;
  } else {
    return `${rel} must be PNG, JPEG, WebP or SVG`;
  }
  if (!size) return `could not read the size of ${rel}`;
  const [width, height] = size;
  if (width !== height || width < 48) return `${rel} is ${width}x${height}; icons must be square and at least 48x48`;
  if (ext === '.png' && width > 4096) return `${rel} is over 4096 px`;
  return null;
}

function files(dir, base = dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? files(path, base) : [relative(base, path).split('\\').join('/')];
  });
}

export function checkPackage(pkg, { draft = false } = {}) {
  const errors = [];
  const missing = [];
  const error = (code, message) => errors.push({ code, message });
  // Fields the review needs that a draft may still lack.
  const needed = (field, code, message) => (draft ? missing.push(field) : error(code, message));
  const ui = pkg.manifest.interface ?? {};

  for (const [field, max] of Object.entries(TEXT_LIMITS)) {
    const value = ui[field];
    if (typeof value !== 'string' || !value.trim()) error('TEXT_MISSING', `interface.${field} is required`);
    else if ([...value].length > max) error('TEXT_TOO_LONG', `interface.${field} is ${[...value].length} characters; the limit is ${max}`);
  }
  if (typeof ui.category !== 'string' || !ui.category.trim()) error('TEXT_MISSING', 'interface.category is required');
  const caps = ui.capabilities;
  if (!Array.isArray(caps) || caps.length > 20 || caps.some((c) => typeof c !== 'string' || !c.trim() || c.length > 120)) {
    error('CAPABILITIES_INVALID', 'interface.capabilities takes at most 20 labels of at most 120 characters');
  }
  if (ui.defaultPrompt !== undefined) {
    const prompts = Array.isArray(ui.defaultPrompt) ? ui.defaultPrompt : [ui.defaultPrompt];
    const bad = prompts.some((p) => typeof p !== 'string' || !p.trim() || [...p].length > 128 || p.includes('@'));
    if (prompts.length > 3 || bad || new Set(prompts).size !== prompts.length) {
      error('PROMPTS_INVALID', 'interface.defaultPrompt takes up to three different prompts of at most 128 characters, with no @mentions');
    }
  }
  for (const [field, background] of [['brandColor', '#ffffff'], ['brandColorDark', '#212121']]) {
    const value = ui[field];
    if (value === undefined) continue;
    if (!/^#[0-9a-f]{6}$/i.test(value) || contrast(value, background) < 2) {
      error('COLOR_INVALID', `interface.${field} must be #RRGGBB with at least 2:1 contrast against ${background}`);
    }
  }
  for (const field of LISTING_URLS) {
    const value = ui[field];
    if (value === undefined || value === '') needed(`interface.${field}`, 'URL_MISSING', `interface.${field} is required for review`);
    else if (!isPlainHttps(value)) error('URL_INVALID', `interface.${field} must be an HTTPS URL of at most 1024 characters, without credentials`);
  }
  for (const field of [...REQUIRED_ICONS, ...OPTIONAL_ICONS]) {
    if (ui[field] === undefined) {
      if (REQUIRED_ICONS.includes(field)) error('ICON_INVALID', `interface.${field} is required`);
      continue;
    }
    const problem = iconProblem(pkg.dir, ui[field]);
    if (problem) error('ICON_INVALID', `interface.${field}: ${problem}`);
  }

  const review = pkg.review?.review ?? {};
  const filled = (c, fields) => c && fields.every((f) => typeof c[f] === 'string' && c[f].trim());
  const positive = review.test_cases?.positive;
  const negative = review.test_cases?.negative;
  const positiveOk = Array.isArray(positive) && positive.length === 5 && positive.every((c) => filled(c, POSITIVE_FIELDS) && c.description.length <= 4000);
  const negativeOk = Array.isArray(negative) && negative.length === 3 && negative.every((c) => filled(c, NEGATIVE_FIELDS));
  if (!positiveOk || !negativeOk) {
    error('TEST_CASES_INVALID', 'review needs five positive cases (description, prompt, tools_triggered, expected_behavior) and three negative cases (description, prompt)');
  }
  if (review.demo_recording_url === undefined || review.demo_recording_url === '') {
    needed('review.demo_recording_url', 'DEMO_URL_MISSING', 'review.demo_recording_url is required for review');
  } else if (!isPlainHttps(review.demo_recording_url)) {
    error('URL_INVALID', 'review.demo_recording_url must be an HTTPS URL of at most 1024 characters, without credentials');
  }
  const notes = pkg.review?.publication?.release_notes;
  if (typeof notes !== 'string' || !notes.trim()) error('RELEASE_NOTES_MISSING', 'publication.release_notes is required for review');

  const servers = Object.entries(pkg.mcp?.mcpServers ?? {});
  if (servers.length !== 1) error('MCP_INVALID', 'the MCP config must name exactly one server');
  for (const [name, server] of servers) {
    if (!isPlainHttps(server.url)) error('MCP_INVALID', `${name}: url must be HTTPS`);
    if (server.headers && Object.keys(server.headers).length) error('MCP_INVALID', `${name}: public submissions allow no headers`);
  }

  const appOrHook = files(pkg.dir).some((f) => basename(f) === '.app.json' || f.startsWith('hooks/'));
  if (pkg.manifest.hooks !== undefined || pkg.manifest.apps !== undefined || appOrHook) {
    error('UNSUPPORTED_CONTENT', 'packages with lifecycle hooks or app references cannot be submitted');
  }
  return { errors, missing };
}

export function packOpenai(root, { out = join(root, 'dist'), draft = false } = {}) {
  const pkg = loadPackage(root);
  const { errors, missing } = checkPackage(pkg, { draft });
  if (errors.length) throw new Error(errors.map((e) => `${e.code}: ${e.message}`).join('\n'));
  const built = buildPackage(pkg);
  const work = mkdtempSync(join(tmpdir(), 'openai-pack-'));
  const stage = join(work, 'plugin');
  try {
    cpSync(pkg.dir, stage, { recursive: true, filter: (src) => basename(src) !== '.DS_Store' });
    writeFileSync(join(stage, '.codex-plugin/plugin.json'), `${JSON.stringify(built.manifest, null, 2)}\n`);
    writeFileSync(join(stage, '.mcp.json'), `${JSON.stringify(built.mcp, null, 2)}\n`);
    mkdirSync(out, { recursive: true });
    const zip = join(resolve(out), `dreamlake-openai-${built.manifest.version}${draft ? '-draft' : ''}.zip`);
    rmSync(zip, { force: true });
    execFileSync('zip', ['-r', '-X', '-q', zip, '.'], { cwd: stage });
    return { zip, missing };
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const i = process.argv.indexOf('--out');
  try {
    const { zip, missing } = packOpenai(root, {
      draft: process.argv.includes('--draft'),
      out: i > 0 ? resolve(process.argv[i + 1]) : undefined,
    });
    console.log(`Wrote ${relative(process.cwd(), zip)}`);
    if (missing.length) console.log(`Draft. Still needed before review: ${missing.join(', ')}`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
