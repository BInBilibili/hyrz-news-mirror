// 只查接口有没有变化，不构建、不下载图片、不需要 npm 依赖。
// 用法：node check.mjs
// 输出：GITHUB_OUTPUT 的 changed=true|false；退出码 0（变化与否都不算失败）
import { readFileSync, existsSync, appendFileSync } from 'node:fs';
import { TABS, list, signature } from './api.mjs';

const SNAP = 'state/snapshot.json';

const data = [];
for (const t of TABS) {
  try {
    data.push(await list(t));
  } catch (e) {
    console.log(`:warning: ${t.text} 接口失败：${e.message}`);
    process.exit(0); // 接口不稳定时不要误判成「有变化」
  }
}

const sig = signature(data);
const prev = existsSync(SNAP) ? readFileSync(SNAP, 'utf8') : '';
const force = process.env.FORCE === 'true';
const changed = force || sig !== prev;

for (const [i, t] of TABS.entries()) console.log(`  ${t.text}: ${(data[i].result || []).length} 条`);
console.log(changed ? '⇒ 检测到变化，需要重建' : '⇒ 无变化，跳过构建');
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `changed=${changed}\n`);
process.exit(0);
