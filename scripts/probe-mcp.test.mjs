import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';

import { probeMcp } from './probe-mcp.mjs';

// A local stand-in for mcp.dreamlake.ai. The default routes serve the shapes
// the live server returned on 2026-12-28; `tweak(routes, base)` edits them.
async function startStub(t, tweak = () => {}) {
  let base = '';
  const routes = () => {
    const r = {
      'POST /mcp': {
        status: 401,
        headers: {
          'www-authenticate': `Bearer error="invalid_token", error_description="Missing Authorization header", scope="dreamlake:read", resource_metadata="${base}/.well-known/oauth-protected-resource/mcp"`,
        },
        body: { error: 'invalid_token' },
      },
      'GET /.well-known/oauth-protected-resource/mcp': {
        status: 200,
        body: {
          resource: `${base}/mcp`,
          authorization_servers: [`${base}/`],
          scopes_supported: ['dreamlake:read'],
          resource_name: 'DreamLake MCP',
        },
      },
      'GET /.well-known/oauth-authorization-server': {
        status: 200,
        body: {
          issuer: `${base}/`,
          authorization_endpoint: `${base}/authorize`,
          token_endpoint: `${base}/token`,
          registration_endpoint: `${base}/register`,
          response_types_supported: ['code'],
          code_challenge_methods_supported: ['S256'],
        },
      },
    };
    tweak(r, base);
    return r;
  };

  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => (raw += chunk));
    req.on('end', () => {
      const key = `${req.method} ${req.url}`;
      const route = routes()[key];
      if (!route) {
        res.writeHead(404, { 'content-type': 'application/json' });
        res.end('{"error":"not_found"}');
        return;
      }
      if (key === 'POST /mcp' && !isInitialize(req, raw)) {
        res.writeHead(400, { 'content-type': 'application/json' });
        res.end('{"error":"bad_request"}');
        return;
      }
      res.writeHead(route.status, { 'content-type': 'application/json', ...(route.headers ?? {}) });
      res.end(JSON.stringify(route.body ?? {}));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return `${base}/mcp`;
}

// The stub only answers a well-formed MCP initialize POST, as the real server would.
function isInitialize(req, raw) {
  const type = req.headers['content-type'] ?? '';
  const accept = req.headers.accept ?? '';
  if (!type.includes('application/json')) return false;
  if (!accept.includes('application/json') || !accept.includes('text/event-stream')) return false;
  try {
    const msg = JSON.parse(raw);
    return msg.jsonrpc === '2.0' && msg.method === 'initialize' && msg.id !== undefined;
  } catch {
    return false;
  }
}

function codes(result) {
  return result.problems.map((p) => p.split(':')[0]);
}

test('ok against a healthy server', async (t) => {
  const url = await startStub(t);
  const result = await probeMcp(url);
  assert.deepEqual(result, { ok: true, problems: [] });
});

test('NOT_PROTECTED', async (t) => {
  const url = await startStub(t, (r) => {
    r['POST /mcp'] = { status: 200, body: { jsonrpc: '2.0', id: 1, result: {} } };
  });
  const result = await probeMcp(url);
  assert.equal(result.ok, false);
  assert.deepEqual(codes(result), ['NOT_PROTECTED']);
});

test('UNEXPECTED_STATUS', async (t) => {
  const url = await startStub(t, (r) => {
    r['POST /mcp'] = { status: 500, body: { error: 'boom' } };
  });
  const result = await probeMcp(url);
  assert.equal(result.ok, false);
  assert.deepEqual(codes(result), ['UNEXPECTED_STATUS']);
});

test('NO_RESOURCE_METADATA', async (t) => {
  const url = await startStub(t, (r) => {
    r['POST /mcp'].headers = { 'www-authenticate': 'Bearer' };
  });
  const result = await probeMcp(url);
  assert.equal(result.ok, false);
  assert.deepEqual(codes(result), ['NO_RESOURCE_METADATA']);
});

test('PRM_UNREACHABLE', async (t) => {
  const url = await startStub(t, (r) => {
    r['GET /.well-known/oauth-protected-resource/mcp'] = { status: 404, body: { error: 'not_found' } };
  });
  const result = await probeMcp(url);
  assert.equal(result.ok, false);
  assert.deepEqual(codes(result), ['PRM_UNREACHABLE']);
});

test('PRM_INVALID', async (t) => {
  const url = await startStub(t, (r) => {
    r['GET /.well-known/oauth-protected-resource/mcp'].body.authorization_servers = [];
  });
  const result = await probeMcp(url);
  assert.equal(result.ok, false);
  assert.deepEqual(codes(result), ['PRM_INVALID']);
});

test('AS_UNREACHABLE', async (t) => {
  const url = await startStub(t, (r) => {
    r['GET /.well-known/oauth-authorization-server'] = { status: 503, body: { error: 'down' } };
  });
  const result = await probeMcp(url);
  assert.equal(result.ok, false);
  assert.deepEqual(codes(result), ['AS_UNREACHABLE']);
});

test('NO_REGISTRATION_ENDPOINT', async (t) => {
  const url = await startStub(t, (r) => {
    delete r['GET /.well-known/oauth-authorization-server'].body.registration_endpoint;
  });
  const result = await probeMcp(url);
  assert.equal(result.ok, false);
  assert.deepEqual(codes(result), ['NO_REGISTRATION_ENDPOINT']);
});
