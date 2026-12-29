// 串行执行全部 E2E：逐脚本启动、限时、失败即停并清理残留 vite 预览进程
// 解决 npm run e2e:all 直接串联时偶发挂起（残留子进程/端口未释放）的问题。
import { spawn, spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const STEPS = [
  { name: 'smoke', file: 'scripts/e2e_smoke.mjs', timeout: 120000 },
  { name: 'social', file: 'scripts/e2e_social.mjs', timeout: 120000 },
  { name: 'combat', file: 'scripts/e2e_combat.mjs', timeout: 120000 },
  { name: 'sect', file: 'scripts/e2e_sect.mjs', timeout: 120000 },
  { name: 'reincarnation', file: 'scripts/e2e_reincarnation.mjs', timeout: 120000 },
  { name: 'polish', file: 'scripts/e2e_polish.mjs', timeout: 120000 },
  { name: 'replay', file: 'scripts/e2e_replay.mjs', timeout: 120000 },
  { name: 'world', file: 'scripts/e2e_world.mjs', timeout: 150000 },
];

function killTree(pid) {
  if (!pid) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    try { process.kill(-pid, 'SIGKILL'); } catch { /* ignore */ }
  }
}

function runStep(step) {
  return new Promise((resolveStep) => {
    const child = spawn(process.execPath, [resolve(root, step.file)], {
      cwd: root,
      env: { ...process.env, TMP: resolve(root, '.tmp'), TEMP: resolve(root, '.tmp') },
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: process.platform !== 'win32',
    });
    let out = '';
    child.stdout.on('data', (d) => { out += d.toString(); process.stdout.write(`[${step.name}] ${d}`); });
    child.stderr.on('data', (d) => { out += d.toString(); process.stderr.write(`[${step.name}] ${d}`); });
    const timer = setTimeout(() => {
      killTree(child.pid);
      resolveStep({ ok: false, reason: `超时 ${step.timeout}ms`, out });
    }, step.timeout);
    child.on('error', (e) => {
      clearTimeout(timer);
      resolveStep({ ok: false, reason: 'spawn error: ' + e.message, out });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      killTree(child.pid);
      resolveStep({ ok: code === 0, reason: code === 0 ? '' : `exit ${code}`, out });
    });
  });
}

const failures = [];
for (const step of STEPS) {
  const started = Date.now();
  const r = await runStep(step);
  const secs = ((Date.now() - started) / 1000).toFixed(1);
  if (!r.ok) {
    console.log(`✗ ${step.name} 失败（${r.reason}, ${secs}s）`);
    failures.push(step.name);
    break;
  }
  console.log(`✓ ${step.name} 通过（${secs}s）`);
}

if (failures.length > 0) {
  console.log('E2E 串行失败:', failures.join(', '));
  process.exit(1);
}
console.log(`E2E 串行全部通过（${STEPS.length}/${STEPS.length}）`);
process.exit(0);
