#!/usr/bin/env node
// Repository invariants for the DreamLake plugin marketplace.
// Usage: node scripts/check.mjs [--base <git-ref>]
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { EXCLUDED_SKILLS } from './sync-skills.mjs';

const NAME = 'dreamlake';
// Claude's directory holds a plugin for a reviewer above these limits.
const CLAUDE_MAX_FILES = 512;
const CLAUDE_MAX_TEXT_BYTES = 256 * 1024;
const IMAGE = /\.(png|jpe?g|gif|webp|avif|bmp|ico|svg)$/i;
const MCP = { mcpServers: { dreamlake: { type: 'http', url: 'https://mcp.dreamlake.ai/mcp' } } };
const ASSETS = ['logo.svg', 'logo.png', 'composer-icon.svg', 'composer-icon-dark.svg'];
// claude.ai strips `icon` (and the other directory-only fields) from a
// marketplace plugin with a warning, so the Claude plugin has no assets/ and
// uses Anthropic's file convention instead: .claude-plugin/icon.png.
const CLAUDE_ICON = '.claude-plugin/icon.png';
const VENDORS = {
  claude: { dir: 'plugins/claude/dreamlake', manifestDir: '.claude-plugin', entries: ['.mcp.json', 'skills', 'README.md'] },
  openai: { dir: 'plugins/openai/dreamlake', manifestDir: '.codex-plugin', entries: ['.mcp.json', 'assets', 'skills', 'README.md'] },
};
const CLAUDE_UNSUPPORTED = ['icon', 'documentationUrl', 'supportUrl', 'privacyPolicyUrl', 'termsOfServiceUrl'];
const MANIFESTS = {
  claude: 'plugins/claude/dreamlake/.claude-plugin/plugin.json',
  openai: 'plugins/openai/dreamlake/.codex-plugin/plugin.json',
};
const MARKETS = { claude: '.claude-plugin/marketplace.json', openai: '.agents/plugins/marketplace.json' };
const IGNORED_ENTRIES = new Set(['.DS_Store']);
const FRONTMATTER_KEYS = new Set(['name', 'description', 'license', 'compatibility', 'metadata', 'allowed-tools']);
const INTERFACE_FIELDS = [
  'displayName',
  'shortDescription',
  'longDescription',
  'developerName',
  'category',
  'capabilities',
  'websiteURL',
  'supportURL',
  'privacyPolicyURL',
  'defaultPrompt',
  'composerIcon',
  'composerIconDark',
  'logo',
  'brandColor',
];
// OpenAI review: HTTPS, no embedded credentials, at most 1024 characters.
const LISTING_URLS = ['websiteURL', 'supportURL', 'privacyPolicyURL', 'termsOfServiceURL'];
// Claude's directory warns without a 'Privacy' link in the plugin README (the
// manifest can't carry privacyPolicyUrl, see CLAUDE_UNSUPPORTED).
const PRIVACY_LINK = '[Privacy](https://github.com/dreamlake-ai/dreamlake-plugins/blob/main/PRIVACY.md)';
const SECRETS = [
  /Bearer\s+[A-Za-z0-9._-]{10,}/,
  /\bsk-[A-Za-z0-9]{20,}/,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/,
  /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]+\./,
];
const SEMVER = /^\d+\.\d+\.\d+$/;
const WALK_SKIP = new Set(['.git', '.superpowers', 'node_modules']);

function listFiles(dir) {
  const out = [];
  const walk = (d, rel) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (IGNORED_ENTRIES.has(e.name)) continue;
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

function isInside(base, target) {
  const rel = relative(base, target);
  return rel === '' || (!rel.startsWith('..') && !rel.startsWith(sep) && rel !== '..');
}

// Top-level frontmatter keys and their (unquoted, continuation-joined) values.
export function parseFrontmatter(text) {
  const lines = text.split('\n');
  if (lines[0] !== '---') return null;
  const end = lines.indexOf('---', 1);
  if (end < 0) return null;
  const fields = {};
  let key = null;
  for (const line of lines.slice(1, end)) {
    const m = /^([A-Za-z][\w-]*)\s*:\s?(.*)$/.exec(line);
    if (m) {
      key = m[1];
      fields[key] = m[2];
    } else if (key && /^\s+\S/.test(line)) {
      fields[key] = `${fields[key]} ${line.trim()}`.trim();
    }
  }
  for (const k of Object.keys(fields)) {
    let v = fields[k].trim();
    if (/^[>|][-+]?$/.test(v.split(' ')[0])) v = v.split(' ').slice(1).join(' ');
    if (v.length >= 2 && ((v[0] === '"' && v.at(-1) === '"') || (v[0] === "'" && v.at(-1) === "'"))) v = v.slice(1, -1);
    fields[k] = v;
  }
  return fields;
}

// Top-level frontmatter keys whose unquoted one-line value a YAML parser rejects
// or misreads (": " or " #" inside it), as Codex and Claude parse SKILL.md.
export function yamlUnsafeKeys(text) {
  const lines = text.split('\n');
  if (lines[0] !== '---') return [];
  const end = lines.indexOf('---', 1);
  const out = [];
  for (const line of lines.slice(1, end < 0 ? 1 : end)) {
    const m = /^([A-Za-z][\w-]*):\s+(\S.*)$/.exec(line);
    if (!m) continue;
    const v = m[2].trim();
    if (/^["'|>]/.test(v)) continue;
    if (/: |\s#|:$/.test(v)) out.push(m[1]);
  }
  return out;
}

function trackedFiles(root) {
  if (existsSync(join(root, '.git'))) {
    try {
      return execFileSync('git', ['-C', root, 'ls-files', '-z'], { stdio: ['ignore', 'pipe', 'ignore'] })
        .toString()
        .split('\0')
        .filter(Boolean);
    } catch {
      // fall through to a filesystem walk
    }
  }
  const out = [];
  const walk = (d, rel) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (WALK_SKIP.has(e.name)) continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(join(d, e.name), r);
      else out.push(r);
    }
  };
  walk(root, '');
  return out;
}

export function checkRepo(root, opts = {}) {
  const problems = [];
  const add = (code, message) => problems.push({ code, message });
  const read = (rel) => readFileSync(join(root, rel));
  const json = {};
  for (const [key, rel] of Object.entries({ ...MARKETS, claudeManifest: MANIFESTS.claude, openaiManifest: MANIFESTS.openai })) {
    try {
      json[key] = JSON.parse(read(rel).toString('utf8'));
    } catch (err) {
      add('JSON_INVALID', `${rel}: ${err.code === 'ENOENT' ? 'missing' : err.message}`);
    }
  }
  const cm = json.claudeManifest;
  const om = json.openaiManifest;

  // MCP config: identical copies with exactly the expected content.
  const mcpPaths = Object.values(VENDORS).map((v) => `${v.dir}/.mcp.json`);
  const mcpBytes = mcpPaths.map((p) => (existsSync(join(root, p)) ? read(p) : null));
  if (mcpBytes.some((b) => b === null)) add('MCP_INVALID', '.mcp.json is missing in a vendor folder');
  else if (!mcpBytes[0].equals(mcpBytes[1])) add('MCP_MISMATCH', `${mcpPaths[0]} and ${mcpPaths[1]} differ`);
  else {
    let parsed = null;
    try {
      parsed = JSON.parse(mcpBytes[0].toString('utf8'));
    } catch {
      // reported below
    }
    if (JSON.stringify(parsed) !== JSON.stringify(MCP)) add('MCP_INVALID', `.mcp.json must be exactly ${JSON.stringify(MCP)}`);
  }

  // Assets: brand/ copies. OpenAI gets all four, Claude gets the logo as its icon.
  const sameAsBrand = (brandFile, rel) => {
    const a = join(root, 'brand', brandFile);
    const b = join(root, rel);
    return existsSync(a) && existsSync(b) && readFileSync(a).equals(readFileSync(b));
  };
  const assetsDir = `${VENDORS.openai.dir}/assets`;
  if (listFiles(join(root, assetsDir)).join(',') !== [...ASSETS].sort().join(',')) {
    add('ASSET_MISMATCH', `${assetsDir} must hold exactly ${ASSETS.join(', ')}`);
  }
  for (const f of ASSETS) {
    if (!sameAsBrand(f, `${assetsDir}/${f}`)) add('ASSET_MISMATCH', `${assetsDir}/${f} differs from brand/${f}`);
  }
  if (!sameAsBrand('logo.png', `${VENDORS.claude.dir}/${CLAUDE_ICON}`)) {
    add('ASSET_MISMATCH', `${VENDORS.claude.dir}/${CLAUDE_ICON} differs from brand/logo.png`);
  }

  // Skills: identical copies, valid frontmatter, matching lock.
  const skillsDirs = Object.values(VENDORS).map((v) => join(root, v.dir, 'skills'));
  if (!sameTree(skillsDirs[0], skillsDirs[1])) add('SKILLS_MISMATCH', 'the two skills/ copies differ');
  const skillNames = existsSync(skillsDirs[0])
    ? readdirSync(skillsDirs[0], { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .map((e) => e.name)
        .sort()
    : [];
  for (const dir of skillsDirs) {
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)) {
      const where = `${relative(root, dir)}/${name}/SKILL.md`;
      const md = join(dir, name, 'SKILL.md');
      if (!existsSync(md)) {
        add('SKILL_INVALID', `${where} is missing`);
        continue;
      }
      const fm = parseFrontmatter(readFileSync(md, 'utf8'));
      if (!fm) {
        add('SKILL_INVALID', `${where} has no frontmatter`);
        continue;
      }
      const extra = Object.keys(fm).filter((k) => !FRONTMATTER_KEYS.has(k));
      if (extra.length) add('SKILL_INVALID', `${where} has unsupported frontmatter keys: ${extra.join(', ')}`);
      if (fm.name !== name) add('SKILL_INVALID', `${where} name must be ${name}`);
      if (!fm.description) add('SKILL_INVALID', `${where} has no description`);
      else if (fm.description.length > 1024) add('SKILL_INVALID', `${where} description is over 1024 characters`);
      if (fm.compatibility && fm.compatibility.length > 500) add('SKILL_INVALID', `${where} compatibility is over 500 characters`);
      for (const key of yamlUnsafeKeys(readFileSync(md, 'utf8'))) add('SKILL_INVALID', `${where} ${key} is not valid YAML: quote its value`);
    }
  }
  let lock = null;
  try {
    lock = JSON.parse(read('skills.lock.json').toString('utf8'));
  } catch {
    // reported below
  }
  if (
    !lock ||
    lock.source !== 'dreamlake-ai/dreamlake-skills' ||
    typeof lock.tag !== 'string' ||
    !/^[0-9a-f]{64}$/.test(lock.sha256 ?? '') ||
    !Array.isArray(lock.skills) ||
    JSON.stringify(lock.skills) !== JSON.stringify(skillNames)
  ) {
    add('LOCK_MISMATCH', 'skills.lock.json must name the source, tag, sha256 and exactly the skill folders');
  }
  const excluded = skillNames.filter((n) => EXCLUDED_SKILLS.includes(n));
  if (excluded.length) add('EXCLUDED_SKILL', `${excluded.join(', ')} must stay out of the plugins (EXCLUDED_SKILLS in sync-skills.mjs)`);

  // Claude directory holds: too many files, a large non-image file, or a symlink.
  const claudeDir = join(root, VENDORS.claude.dir);
  const claudeFiles = [];
  const walkClaude = (d, rel) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (IGNORED_ENTRIES.has(e.name)) continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isSymbolicLink()) add('DIRECTORY_LIMIT', `${VENDORS.claude.dir}/${r} is a symlink`);
      else if (e.isDirectory()) walkClaude(join(d, e.name), r);
      else claudeFiles.push(r);
    }
  };
  if (existsSync(claudeDir)) walkClaude(claudeDir, '');
  if (claudeFiles.length > CLAUDE_MAX_FILES) add('DIRECTORY_LIMIT', `${VENDORS.claude.dir} has ${claudeFiles.length} files, over ${CLAUDE_MAX_FILES}`);
  for (const f of claudeFiles) {
    if (!IMAGE.test(f) && statSync(join(claudeDir, f)).size > CLAUDE_MAX_TEXT_BYTES) add('DIRECTORY_LIMIT', `${VENDORS.claude.dir}/${f} is over 256 KiB`);
  }

  // Components: each vendor folder holds only its own manifest folder and the allowed entries.
  for (const [vendor, v] of Object.entries(VENDORS)) {
    const dir = join(root, v.dir);
    if (!existsSync(dir)) continue;
    const otherManifests = Object.entries(VENDORS)
      .filter(([k]) => k !== vendor)
      .map(([, o]) => o.manifestDir);
    for (const entry of readdirSync(dir)) {
      if (IGNORED_ENTRIES.has(entry)) continue;
      if (otherManifests.includes(entry)) add('CROSS_VENDOR_FILE', `${v.dir}/${entry} belongs to another vendor`);
      else if (entry !== v.manifestDir && !v.entries.includes(entry)) add('FORBIDDEN_COMPONENT', `${v.dir}/${entry} is not allowed`);
    }
  }

  // Names.
  const names = {
    [`${MARKETS.claude} name`]: json.claude?.name,
    [`${MARKETS.claude} plugin`]: json.claude?.plugins?.[0]?.name,
    [`${MARKETS.openai} name`]: json.openai?.name,
    [`${MARKETS.openai} plugin`]: json.openai?.plugins?.[0]?.name,
    [MANIFESTS.claude]: cm?.name,
    [MANIFESTS.openai]: om?.name,
  };
  const wrong = Object.entries(names).filter(([, n]) => n !== NAME);
  if (wrong.length) add('NAME_MISMATCH', `must all be "${NAME}": ${wrong.map(([k, n]) => `${k}=${n}`).join(', ')}`);

  // Versions.
  if (cm && om) {
    const invalid = [cm, om].filter((m) => !SEMVER.test(m.version ?? ''));
    if (invalid.length) add('VERSION_INVALID', 'both manifests need a semver version (x.y.z)');
    if (cm.version !== om.version) add('VERSION_MISMATCH', `claude ${cm.version} != openai ${om.version}`);
  }

  // OpenAI listing fields.
  const iface = om?.interface;
  if (om) {
    for (const f of INTERFACE_FIELDS) {
      const value = iface?.[f];
      if (value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0)) {
        add('FIELD_MISSING', `interface.${f} is missing`);
      }
    }
    if (Array.isArray(iface?.defaultPrompt) && iface.defaultPrompt.length > 3) add('FIELD_MISSING', 'interface.defaultPrompt has more than 3 items');
    if (iface?.brandColor && !/^#[0-9a-f]{6}$/i.test(iface.brandColor)) add('FIELD_MISSING', 'interface.brandColor must be #rrggbb');
    for (const f of ['displayName', 'shortDescription']) {
      if (typeof iface?.[f] === 'string' && iface[f].length > 30) add('TEXT_TOO_LONG', `interface.${f} is over 30 characters`);
    }
    for (const f of LISTING_URLS) {
      const value = iface?.[f];
      if (value === undefined) continue;
      if (typeof value !== 'string' || value.length > 1024 || !/^https:\/\/[^\s/@]+(\/\S*)?$/.test(value)) {
        add('URL_INVALID', `interface.${f} must be an https URL without credentials, at most 1024 characters`);
      }
    }
  }

  // Directory listings: Claude blocks a plugin without a license, OpenAI reads
  // `license` from the manifest, and both want a privacy policy.
  if (!existsSync(join(root, 'LICENSE')) || (om && !(typeof om.license === 'string' && om.license))) {
    add('LICENSE_MISSING', 'the repository needs a root LICENSE and the OpenAI manifest a `license`');
  }
  const noPrivacyLink = Object.values(VENDORS).filter((v) => {
    const readme = join(root, v.dir, 'README.md');
    return !existsSync(readme) || !readFileSync(readme, 'utf8').includes(PRIVACY_LINK);
  });
  if (!existsSync(join(root, 'PRIVACY.md')) || noPrivacyLink.length) {
    add('PRIVACY_MISSING', `PRIVACY.md must exist and each plugin README must contain ${PRIVACY_LINK}`);
  }

  // Fields claude.ai strips from a marketplace plugin with a warning.
  const unsupported = CLAUDE_UNSUPPORTED.filter((k) => cm && k in cm);
  if (unsupported.length) add('UNSUPPORTED_FIELD', `${MANIFESTS.claude} must not set ${unsupported.join(', ')}: claude.ai strips them with a warning`);

  // Paths referenced by the manifests.
  const refs = [
    [VENDORS.openai.dir, 'mcpServers', om?.mcpServers],
    [VENDORS.openai.dir, 'skills', om?.skills],
    [VENDORS.openai.dir, 'interface.logo', iface?.logo],
    [VENDORS.openai.dir, 'interface.composerIcon', iface?.composerIcon],
    [VENDORS.openai.dir, 'interface.composerIconDark', iface?.composerIconDark],
  ];
  for (const [base, field, value] of refs) {
    if (typeof value !== 'string') continue;
    const target = resolve(root, base, value);
    if (!value.startsWith('./') || !isInside(resolve(root, base), target)) add('PATH_OUTSIDE', `${field} "${value}" must start with ./ and stay inside ${base}`);
    else if (!existsSync(target)) add('PATH_MISSING', `${field} "${value}" does not exist in ${base}`);
  }

  // Marketplace sources.
  const sources = [
    ['claude', json.claude?.plugins?.[0]?.source],
    ['openai', json.openai?.plugins?.[0]?.source?.path],
  ];
  for (const [vendor, src] of sources) {
    const v = VENDORS[vendor];
    const target = typeof src === 'string' ? resolve(root, src) : null;
    if (
      !target ||
      !src.startsWith('./') ||
      !isInside(root, target) ||
      !existsSync(join(target, v.manifestDir, 'plugin.json')) ||
      resolve(root, v.dir) !== target
    ) {
      add('SOURCE_MISSING', `${MARKETS[vendor]} source "${src}" must be ./${v.dir}`);
    }
  }

  // Secret-like strings in tracked text files.
  for (const rel of trackedFiles(root)) {
    const path = join(root, rel);
    if (!existsSync(path) || !statSync(path).isFile()) continue;
    const bytes = readFileSync(path);
    if (bytes.subarray(0, 8000).includes(0)) continue; // binary
    const text = bytes.toString('utf8');
    if (SECRETS.some((re) => re.test(text))) add('SECRET_LIKE', `${rel} contains a secret-like string`);
  }

  // Version bump rule.
  const base = opts.base?.trim();
  if (base && !/^0+$/.test(base)) {
    const git = (...args) => execFileSync('git', ['-C', root, ...args], { stdio: ['ignore', 'pipe', 'ignore'] }).toString();
    const changed = git('diff', '--name-only', `${base}...HEAD`, '--', 'plugins/').trim();
    if (changed) {
      for (const [vendor, path] of Object.entries(MANIFESTS)) {
        let old;
        try {
          old = JSON.parse(git('show', `${base}:${path}`)).version;
        } catch {
          continue; // new at base
        }
        const now = vendor === 'claude' ? cm?.version : om?.version;
        if (old === now) add('VERSION_NOT_BUMPED', `${path} is still ${now} but plugins/ changed since ${base.slice(0, 7)}`);
      }
    }
  }

  return problems;
}

function main() {
  const args = process.argv.slice(2);
  const i = args.indexOf('--base');
  const base = i >= 0 ? args[i + 1] : undefined;
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const problems = checkRepo(root, { base });
  if (problems.length === 0) {
    console.log('✔ all checks passed');
    return;
  }
  for (const p of problems) console.log(`${p.code}: ${p.message}`);
  process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
