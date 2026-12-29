#!/usr/bin/env node
// Render the Claude directory carousel screenshots: DreamLake's real MCP App
// views from a dreamlake-mcp checkout, fed the made-up English sample data in
// listing/claude/scenes.mjs, captured in headless Chrome. No account, network
// or server is involved.
//
//   node scripts/render-screenshots.mjs --mcp ../dreamlake-mcp
//
// Writes listing/claude/screenshots/*.png, cropped to the app response and
// 1440 px wide (Claude asks for at least 1000), and a README pairing each image
// with its prompt. CHROME overrides the browser path.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { scenes } from '../listing/claude/scenes.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const WIDTH = 720; // CSS px, about the width of Claude's conversation column
const SCALE = 2; // device pixels per CSS px
const WEB_ORIGIN = 'https://dreamlake.ai';

function arg(name) {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
}

// The page that plays Claude's part: it answers the view's ui/initialize, hands
// it the tool result, and sizes the frame to what the view reports. The frame
// shares the page's origin so Chrome paints it in the same process.
function hostPage(html, result) {
  const data = JSON.stringify({ html, result }).replace(/</g, '\\u003c');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;background:#fff}
#frame{display:block;width:${WIDTH}px;height:120px;border:0}
</style></head><body>
<iframe id="frame" sandbox="allow-scripts allow-same-origin"></iframe>
<script>
const scene = JSON.parse(${JSON.stringify(data)});
const frame = document.getElementById('frame');
const send = (msg) => frame.contentWindow.postMessage(msg, '*');
window.__sizedAt = 0;
addEventListener('message', (ev) => {
  const m = ev.data;
  if (ev.source !== frame.contentWindow || !m || m.jsonrpc !== '2.0') return;
  if (m.method === 'ui/initialize') {
    send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: '2026-01-26', hostInfo: { name: 'renderer', version: '1' },
      hostCapabilities: {}, hostContext: { theme: 'light', displayMode: 'inline' } } });
  } else if (m.method === 'ui/notifications/initialized') {
    send({ jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: scene.result });
  } else if (m.method === 'ui/notifications/size-changed') {
    frame.style.height = Math.ceil(m.params.height) + 'px';
    window.__width = m.params.width;
    window.__sizedAt = Date.now();
  } else if (m.id != null && m.method) {
    send({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'Not available in the renderer' } });
  }
});
frame.srcdoc = scene.html;
</script></body></html>`;
}

function promptsReadme() {
  const rows = scenes.map((s) => `| [${s.file}](${s.file}) | ${s.prompt} |`).join('\n');
  return `# Claude directory screenshots

Carousel images for the DreamLake connector listing, in upload order, each with
the prompt to enter beside it. \`scripts/render-screenshots.mjs\` renders them
from DreamLake's MCP App views with made-up sample data, and writes this file.

| Image | Prompt |
|---|---|
${rows}
`;
}

async function waitFor(check, ms, what) {
  const end = Date.now() + ms;
  for (;;) {
    const value = await check().catch(() => undefined);
    if (value) return value;
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

// A minimal Chrome DevTools Protocol client over Node's WebSocket.
function cdp(url) {
  const ws = new WebSocket(url);
  let next = 1;
  const pending = new Map();
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    const call = msg.id && pending.get(msg.id);
    if (!call) return;
    pending.delete(msg.id);
    if (msg.error) call.reject(new Error(msg.error.message));
    else call.resolve(msg.result);
  });
  const opened = new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', () => rej(new Error('could not reach Chrome')), { once: true });
  });
  return {
    opened,
    send(method, params = {}) {
      const id = next++;
      ws.send(JSON.stringify({ id, method, params }));
      return new Promise((res, rej) => pending.set(id, { resolve: res, reject: rej }));
    },
    close: () => ws.close(),
  };
}

async function main() {
  const mcp = arg('--mcp');
  if (!mcp) {
    console.error('usage: node scripts/render-screenshots.mjs --mcp <dreamlake-mcp checkout> [--out <dir>]');
    process.exit(2);
  }
  const out = resolve(arg('--out') || join(ROOT, 'listing/claude/screenshots'));
  const { assembleWidget } = await import(pathToFileURL(resolve(mcp, 'src/widgets/compose.ts')).href);
  mkdirSync(out, { recursive: true });

  const work = mkdtempSync(join(tmpdir(), 'dl-shots-'));
  const port = 9400 + Math.floor(Math.random() * 400);
  const chrome = spawn(CHROME, [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${join(work, 'profile')}`,
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--force-color-profile=srgb', 'about:blank',
  ], { stdio: 'ignore' });
  let client;
  try {
    const target = await waitFor(async () => {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      return list.find((t) => t.type === 'page');
    }, 15000, 'Chrome to start');
    client = cdp(target.webSocketDebuggerUrl);
    await client.opened;
    const viewport = (height) => client.send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height, deviceScaleFactor: SCALE, mobile: false });
    const evaluate = async (expression) => (await client.send('Runtime.evaluate', { expression, returnByValue: true })).result.value;
    await client.send('Page.enable');
    await client.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });

    for (const scene of scenes) {
      await viewport(900);
      const page = join(work, scene.file.replace(/\.png$/, '.html'));
      writeFileSync(page, hostPage(assembleWidget(scene.widget, WEB_ORIGIN, scene.views), scene.result));
      await client.send('Page.navigate', { url: pathToFileURL(page).href });
      // Ready once the view has reported its size and then held still for a moment.
      await waitFor(() => evaluate('window.__sizedAt > 0 && Date.now() - window.__sizedAt > 800'), 15000, `${scene.file} to render`);
      const reported = await evaluate('window.__width');
      if (reported !== WIDTH) throw new Error(`${scene.file}: the view laid out at ${reported} px instead of ${WIDTH}`);
      const { x, y, width, height } = JSON.parse(await evaluate('JSON.stringify(document.getElementById("frame").getBoundingClientRect())'));
      // A viewport tall enough to paint the whole view, then a crop to it.
      await viewport(Math.ceil(y + height));
      await new Promise((r) => setTimeout(r, 600));
      const shot = await client.send('Page.captureScreenshot', { format: 'png', clip: { x, y, width, height, scale: 1 } });
      writeFileSync(join(out, scene.file), Buffer.from(shot.data, 'base64'));
      console.log(`${scene.file}  ${Math.round(width * SCALE)}x${Math.round(height * SCALE)}  ${scene.prompt}`);
    }
    writeFileSync(join(out, 'README.md'), promptsReadme());
  } finally {
    client?.close();
    await new Promise((done) => {
      chrome.once('exit', done);
      setTimeout(done, 5000);
      chrome.kill();
    });
    // Chrome's helper processes can outlive the browser for a moment.
    rmSync(work, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
