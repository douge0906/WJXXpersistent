// P16 验收脚本：120 月模拟（游历/均衡混合策略），统计伏笔与事件链占比、编年史条数。
// 验收线：eventsResolved ≥ 10 且「兑现伏笔事件 + 链章节事件」占比 ≥ 15%；每局 chronicle ≥ 30 条（或 200 局平均）。
import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const outDir = resolve(root, '.tmp');
mkdirSync(outDir, { recursive: true });
const outfile = resolve(outDir, 'verify-p16.bundle.mjs');

await build({
  entryPoints: [resolve(root, 'scripts', 'verify_p16.mjs')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile,
  logLevel: 'error',
});

const r = spawnSync(process.execPath, [outfile, ...process.argv.slice(2)], { stdio: 'inherit' });
process.exit(r.status ?? 1);
