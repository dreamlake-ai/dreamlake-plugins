#!/usr/bin/env node
// Checks that the DreamLake MCP endpoint still offers the OAuth sign-in
// discovery Claude and ChatGPT rely on: a 401 that points at protected-resource
// metadata, which names an authorization server that supports client registration.
// Usage: node scripts/probe-mcp.mjs [url]
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const TIMEOUT_MS = 10_000;
const AS_FIELDS = ['authorization_endpoint', 'token_endpoint', 'registration_endpoint'];
const INITIALIZE = {
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'dreamlake-plugins-probe', version: '1.0.0' },
  },
};

function reason(err) {
  return err?.name === 'TimeoutError' ? `no answer within ${TIMEOUT_MS / 1000} s` : String(err?.message ?? err);
}

// GET a JSON document. Transport failures and non-200 statuses are `ok: false`;
// a 200 whose body is not JSON comes back as `ok: true, json: undefined`.
async function getJson(url) {
  let res;
  try {
    res = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (err) {
    return { ok: false, reason: reason(err) };
  }
  let text = '';
  try {
    text = await res.text();
  } catch (err) {
    return { ok: false, reason: reason(err) };
  }
  if (res.status !== 200) return { ok: false, reason: `answered ${res.status}` };
  try {
    return { ok: true, json: JSON.parse(text) };
  } catch {
    return { ok: true, json: undefined };
  }
}

function resourceMetadataUrl(header, base) {
  const match = /(?:^|[\s,])resource_metadata\s*=\s*"([^"]+)"/i.exec(header ?? '');
  if (!match) return null;
  try {
    return new URL(match[1], base).href;
  } catch {
    return null;
  }
}

export async function probeMcp(url) {
  const fail = (code, message) => ({ ok: false, problems: [`${code}: ${message}`] });

  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify(INITIALIZE),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    await res.text();
  } catch (err) {
    return fail('UNEXPECTED_STATUS', `POST ${url} got no response: ${reason(err)}`);
  }
  if (res.status >= 200 && res.status < 300) {
    return fail('NOT_PROTECTED', `POST ${url} answered ${res.status} without a token; expected 401`);
  }
  if (res.status !== 401) return fail('UNEXPECTED_STATUS', `POST ${url} answered ${res.status}; expected 401`);

  const prmUrl = resourceMetadataUrl(res.headers.get('www-authenticate'), url);
  if (!prmUrl) return fail('NO_RESOURCE_METADATA', `the 401 from ${url} has no resource_metadata URL in www-authenticate`);

  const prm = await getJson(prmUrl);
  if (!prm.ok) return fail('PRM_UNREACHABLE', `GET ${prmUrl} ${prm.reason}`);
  const servers = prm.json?.authorization_servers;
  if (!Array.isArray(servers) || typeof servers[0] !== 'string' || servers[0] === '') {
    return fail('PRM_INVALID', `${prmUrl} lists no authorization_servers`);
  }

  const asUrl = `${servers[0].replace(/\/+$/, '')}/.well-known/oauth-authorization-server`;
  const as = await getJson(asUrl);
  if (!as.ok) return fail('AS_UNREACHABLE', `GET ${asUrl} ${as.reason}`);
  const missing = AS_FIELDS.filter((key) => typeof as.json?.[key] !== 'string' || as.json[key] === '');
  if (missing.length > 0) return fail('NO_REGISTRATION_ENDPOINT', `${asUrl} lacks ${missing.join(', ')}`);

  return { ok: true, problems: [] };
}

async function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const url =
    process.argv[2] ??
    JSON.parse(readFileSync(join(root, 'plugins/claude/dreamlake/.mcp.json'), 'utf8')).mcpServers.dreamlake.url;
  const { ok, problems } = await probeMcp(url);
  if (ok) {
    console.log(`✔ sign-in discovery works for ${url}`);
    return;
  }
  for (const p of problems) console.log(p);
  process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main();
