// Headless-Chromium core-flow test over the Chrome DevTools Protocol (no npm deps).
// Needs: chromium/google-chrome on PATH (or $CHROME), node 22+ (global WebSocket), a built wasm.
// Usage: node web/browser/smoke.mjs   (exit 0 = pass, 77 = no browser available)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const MIME = { '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript', '.wasm': 'application/wasm', '.css': 'text/css' };
const chrome = process.env.CHROME || ['chromium', 'chromium-browser', 'google-chrome'].find((c) => spawnSync('which', [c]).status === 0);
if (!chrome) { console.error('smoke: no chromium found, skipping'); process.exit(77); }

const server = http.createServer((req, res) => {
  const p = path.normalize(path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  if (!p.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  const f = fs.existsSync(p) && fs.statSync(p).isDirectory() ? path.join(p, 'index.html') : p;
  if (!fs.existsSync(f)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }).end(fs.readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tunepc-chrome-'));
const proc = spawn(chrome, ['--headless=new', '--no-sandbox', '--disable-gpu', `--user-data-dir=${profile}`, '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const wsUrl = await new Promise((resolve, reject) => {
  let buf = '';
  const t = setTimeout(() => reject(new Error('chrome did not start')), 20000);
  proc.stderr.on('data', (d) => { buf += d; const m = buf.match(/ws:\/\/\S+/); if (m) { clearTimeout(t); resolve(m[0]); } });
});

let failed = null;
try {
  const ws = new WebSocket(wsUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pending = new Map(); const listeners = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { const [ok, bad] = pending.get(d.id); pending.delete(d.id); d.error ? bad(new Error(d.error.message)) : ok(d.result); }
    else listeners.forEach((l) => l(d));
  };
  const send = (method, params = {}, sessionId) => new Promise((ok, bad) => { const i = ++id; pending.set(i, [ok, bad]); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const cdp = (m, p) => send(m, p, sessionId);
  const problems = [];
  listeners.push((d) => {
    if (d.method === 'Runtime.exceptionThrown') problems.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') problems.push(d.params.args.map((a) => a.value ?? a.description).join(' '));
    if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') problems.push(d.params.entry.text + ' ' + (d.params.entry.url ?? ''));
  });
  await cdp('Runtime.enable'); await cdp('Log.enable'); await cdp('Page.enable');
  const ev = async (expr) => {
    const r = await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const waitFor = async (expr, what) => {
    for (let i = 0; i < 100; i++) { if (await ev(expr)) return; await new Promise((r) => setTimeout(r, 100)); }
    throw new Error(`timeout waiting for ${what}`);
  };

  for (const [w, h] of [[1280, 800], [390, 844]]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 500 });
    await cdp('Page.navigate', { url: `${base}/web/` });
    await waitFor(`document.querySelectorAll('#keys button').length > 0 && !document.getElementById('status').classList.contains('loading')`, 'app load');
    assert.equal(await ev(`document.getElementById('status').textContent`), '', `status at ${w}px should be clear`);
    // no horizontal overflow on phones
    assert.ok(await ev(`document.documentElement.scrollWidth <= window.innerWidth + 1`), `horizontal overflow at ${w}px`);

    // Clicking keys appends notes to the strip.
    await ev(`[0, 2, 4].forEach((i) => document.querySelectorAll('#keys button')[i].click())`);
    assert.equal(await ev(`document.querySelectorAll('#strip .note').length`), 3);
    await ev(`document.getElementById('undo').click()`);
    await waitFor(`document.querySelectorAll('#strip .note').length === 2`, 'undo');

    await ev(`document.getElementById('clear').click()`);

    // Text mode trains and reports lower surprise.
    await ev(`document.getElementById('textIn').value = 'the cat sat on the mat. '; document.getElementById('textTrain').click()`);
    await waitFor(`/Surprise/.test(document.getElementById('textOut').textContent)`, 'text output');
    const out = await ev(`document.getElementById('textOut').textContent`);
    const [, a, b] = out.match(/Surprise ([\d.]+) → ([\d.]+)/);
    assert.ok(Number(b) < Number(a), `text surprise should fall: ${out}`);

    // Save then load round trip through localStorage.
    await ev(`document.querySelectorAll('#keys button')[5].click(); document.getElementById('save').click()`);
    await ev(`document.getElementById('clear').click(); document.getElementById('load').click()`);
    await waitFor(`document.getElementById('status').textContent.includes('restored')`, 'load');
    assert.equal(await ev(`document.querySelectorAll('#strip .note').length`), 1);

    // Preset replaces the melody.
    await ev(`const p = document.getElementById('preset'); p.value = p.options[p.options.length - 1].value; p.dispatchEvent(new Event('change'))`);
    await waitFor(`document.querySelectorAll('#strip .note').length > 3`, 'preset');

    // Optional: SCREENSHOT_DIR=<dir> saves a PNG per viewport (used for docs/screenshots).
    if (process.env.SCREENSHOT_DIR) {
      // Train on a repeated 4-note pattern, then break it once, so the charts show learning and a spike.
      await ev(`document.getElementById('clear').click(); const k = document.querySelectorAll('#keys button');
        for (let r = 0; r < 14; r++) [0, 4, 7, 4].forEach((i) => k[i].click()); k[11].click();`);
      const { data } = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
      fs.mkdirSync(process.env.SCREENSHOT_DIR, { recursive: true });
      fs.writeFileSync(path.join(process.env.SCREENSHOT_DIR, `app-${w}.png`), Buffer.from(data, 'base64'));
    }
  }
  assert.deepEqual(problems, [], `console errors: ${problems.join(' | ')}`);
  console.log('browser smoke: ok');
} catch (e) { failed = e; } finally {
  proc.kill(); server.close();
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* chrome may still hold files */ }
}
if (failed) { console.error(failed); process.exit(1); }
process.exit(0);
