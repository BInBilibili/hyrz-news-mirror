// 静态扫描：找出发布页面里所有「会触发网络请求」的绝对 URL（<a href> 不算，属于点击跳转）
import { readdirSync, readFileSync } from 'node:fs';

const dir = 'D:\\仓库\\hyrz-page';
const files = readdirSync(dir).filter((f) => f.endsWith('.html') && !f.endsWith('_dom.html'));
const hits = new Map(); // url -> {kind, files:Set}

function add(url, kind, file) {
  if (!/^https?:\/\//i.test(url)) return;
  if (!hits.has(url)) hits.set(url, { kind, files: new Set() });
  hits.get(url).files.add(file);
}

const ATTRS = [
  ['src', /(?:^|\s)src="(https?:\/\/[^"]+)"/g],
  ['data-src', /data-src="(https?:\/\/[^"]+)"/g],
  ['srcset', /srcset="([^"]+)"/g],
  ['poster', /poster="(https?:\/\/[^"]+)"/g],
  ['data-lazy-bgimg', /data-lazy-bgimg="(https?:\/\/[^"]+)"/g],
  ['link-href', /<link[^>]+href="(https?:\/\/[^"]+)"/g],
  ['css-url', /url\((['"]?)(https?:\/\/[^)'"]+)\1\)/g],
];

for (const f of files) {
  const s = readFileSync(`${dir}\\${f}`, 'utf8');
  for (const [kind, re] of ATTRS) {
    for (const m of s.matchAll(re)) {
      const v = kind === 'css-url' ? m[2] : (kind === 'srcset' ? m[1].split(',').pop().trim().split(/\s+/)[0] : m[1]);
      add(v, kind, f);
    }
  }
}

console.log('published html files:', files.length);
console.log('external request URLs found:', hits.size);
const byHost = {};
for (const [u, info] of hits) {
  const h = new URL(u).host;
  byHost[h] = byHost[h] || { n: 0, kinds: new Set() };
  byHost[h].n++;
  byHost[h].kinds.add(info.kind);
}
for (const [h, v] of Object.entries(byHost)) console.log(`  ${h}: ${v.n}  (${[...v.kinds].join(',')})`);
if (hits.size) {
  console.log('--- 前 5 条 ---');
  let i = 0;
  for (const [u, info] of hits) { if (i++ >= 5) break; console.log(`  [${info.kind}] ${u.slice(0, 120)}`); }
}
