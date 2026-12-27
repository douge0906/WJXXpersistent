// 用 esbuild 打包 scripts/simulate.mjs（含 TS 内核）后运行，解决 Node 无法直接加载 TS 的问题
import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const outDir = resolve(root, '.tmp');
mkdirSync(outDir, { recursive: true });
const outfile = resolve(outDir, 'simulate.bundle.mjs');

await build({
  entryPoints: [resolve(root, 'scripts', 'simulate.mjs')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile,
  logLevel: 'error',
});

const r = spawnSync(process.execPath, [outfile, ...process.argv.slice(2)], { stdio: 'inherit' });
process.exit(r.status ?? 1);
