// 动态验证：用 CDP 抓页面真实发出的所有网络请求（这是唯一可信的答案）
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9333;
const URLS = process.argv.slice(2);

const profile = mkdtempSync(join(tmpdir(), 'cdp-'));
const proc = spawn(EDGE, [
  '--headless', '--disable-gpu', '--no-sandbox', '--no-first-run',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${profile}`,
  'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitPort() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (r.ok) return await r.json();
    } catch {}
    await sleep(300);
  }
  throw new Error('CDP port 没起来');
}

await waitPort();
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

let id = 0;
const pending = new Map();
const events = [];
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg.result); pending.delete(msg.id); }
  if (msg.method) events.push(msg);
};
const send = (method, params = {}) => new Promise((res) => {
  const mid = ++id;
  pending.set(mid, res);
  ws.send(JSON.stringify({ id: mid, method, params }));
});

await send('Network.enable', { maxTotalBufferSize: 100000000 });
await send('Page.enable');

for (const url of URLS) {
  events.length = 0;
  const reqs = new Map();
  const onEvt = (msg) => {
    if (msg.method === 'Network.requestWillBeSent') {
      const { requestId, request, type, redirectResponse } = msg.params;
      if (redirectResponse) return;
      reqs.set(requestId, { url: request.url, type });
    }
    if (msg.method === 'Network.responseReceived') {
      const r = reqs.get(msg.params.requestId);
      if (r) r.status = msg.params.response.status;
    }
    if (msg.method === 'Network.loadingFailed') {
      const r = reqs.get(msg.params.requestId);
      if (r) { r.status = 'FAIL:' + msg.params.errorText; }
    }
  };
  const orig = ws.onmessage;
  ws.onmessage = (ev) => { const msg = JSON.parse(ev.data); if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg.result); pending.delete(msg.id); } onEvt(msg); };

  await send('Page.navigate', { url });
  await sleep(15000);

  const all = [...reqs.values()];
  const byHost = {};
  for (const r of all) {
    let h = '?';
    try { h = new URL(r.url).host; } catch { h = 'data/blob'; }
    byHost[h] = byHost[h] || { n: 0, types: new Set(), bad: 0 };
    byHost[h].n++;
    byHost[h].types.add(r.type);
    if (typeof r.status === 'number' ? r.status >= 400 : true) byHost[h].bad++;
  }
  console.log(`\n=== ${url}`);
  console.log(`总请求 ${all.length}`);
  for (const [h, v] of Object.entries(byHost).sort((a, b) => b[1].n - a[1].n)) {
    console.log(`  ${h}: ${v.n} 次 (${[...v.types].join(',')})  失败/非2xx: ${v.bad}`);
  }
  const nonGh = all.filter((r) => { try { return !new URL(r.url).host.endsWith('github.io') && new URL(r.url).protocol.startsWith('http'); } catch { return false; } });
  if (nonGh.length) {
    console.log(`  !! 非 github.io 请求 ${nonGh.length} 条：`);
    for (const r of nonGh.slice(0, 10)) console.log(`     ${r.status} ${r.type} ${r.url.slice(0, 110)}`);
  }
  const bad = all.filter((r) => typeof r.status !== 'number' || r.status >= 400);
  if (bad.length) {
    console.log(`  !! 本域失败请求 ${bad.length} 条：`);
    for (const r of bad.slice(0, 10)) console.log(`     ${r.status} ${r.type} ${r.url.slice(0, 130)}`);
  }
  ws.onmessage = orig;
}

ws.close();
proc.kill();
process.exit(0);
