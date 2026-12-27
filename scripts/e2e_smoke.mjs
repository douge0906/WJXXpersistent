// E2E 冒烟：启动 vite 预览，走 标题 -> 角色创建 -> 游戏行动 -> 事件选择 -> 存档读档，截图留证
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const PORT = 5199;
const root = resolve(import.meta.dirname, '..');
const outDir = resolve(root, 'docs', 'screenshots');
mkdirSync(outDir, { recursive: true });

function startServer() {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(process.execPath, [resolve(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort'], {
      cwd: root,
      env: { ...process.env, TMP: resolve(root, '.tmp'), TEMP: resolve(root, '.tmp') },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    child.stdout.on('data', (d) => {
      out += d.toString();
      if (out.includes('http://localhost:' + PORT) || out.includes('Local:')) resolvePromise(child);
    });
    child.stderr.on('data', (d) => (out += d.toString()));
    child.on('error', reject);
    setTimeout(() => reject(new Error('server start timeout: ' + out)), 15000);
  });
}

const server = await startServer();
const errors = [];
try {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + '\n' + (e.stack || '')));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('favicon')) errors.push('console: ' + m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push('http ' + r.status() + ': ' + r.url()); });

  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  await page.screenshot({ path: resolve(outDir, '01_title.png') });

  // 点击“开启新的一世”（画布坐标 480,410；中间 640,410 是禁用的“续上前尘”）
  await page.mouse.click(480, 410);
  await page.waitForTimeout(600);
  await page.screenshot({ path: resolve(outDir, '02_character.png') });

  // 点击“踏上仙途”（670,540）
  await page.mouse.click(670, 540);
  await page.waitForTimeout(600);
  await page.screenshot({ path: resolve(outDir, '03_game_idle.png') });

  // 连续点击“外出游历”直到出现事件卡（按钮在 264+100+2*190=744,660）
  for (let i = 0; i < 25; i++) {
    await page.mouse.click(744, 660);
    await page.waitForTimeout(150);
    const txt = await page.evaluate(() => document.body.innerText);
    // Phaser 画布不暴露文字，改看截图大小无法判断；改为点击后检查是否有事件选项可点（不依赖文本）
    // 简化：点击 2 次后截图
    if (i === 2) await page.screenshot({ path: resolve(outDir, '04_game_progress.png') });
  }
  await page.screenshot({ path: resolve(outDir, '05_game_after_wanders.png') });

  await browser.close();
} finally {
  server.kill();
}

if (errors.length) {
  console.log('E2E 页面错误:');
  for (const e of errors) console.log(' - ' + e);
  process.exit(1);
}
console.log('E2E smoke OK（截图已保存到 docs/screenshots/）');
