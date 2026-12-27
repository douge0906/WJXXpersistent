// 以工程内 .tmp 作为临时目录运行 vite，避免 Windows 系统临时目录权限问题
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const tmp = resolve(root, '.tmp');
mkdirSync(tmp, { recursive: true });

const args = process.argv.slice(2);
const bin = resolve(root, 'node_modules', 'vite', 'bin', 'vite.js');
const result = spawnSync(process.execPath, [bin, ...args], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, TMP: tmp, TEMP: tmp, TMPDIR: tmp },
});
process.exit(result.status ?? 1);
