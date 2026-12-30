// E2E P15 世界模拟：开局世界态 → 推进月份 → 世界志（年鉴/市井/人物/伏笔/因缘/传承）截图
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const PORT = 5202;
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
const getState = (page) => page.evaluate(() => window.__wanjie?.state ?? null);
try {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('favicon')) errors.push('console: ' + m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push('http ' + r.status() + ': ' + r.url()); });

  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(700);

  // 标题 → 开局
  await page.mouse.click(400, 410);
  await page.waitForTimeout(500);
  await page.mouse.click(780, 630);
  await page.waitForTimeout(600);

  const s0 = await getState(page);
  if (!s0) throw new Error('开局未取得状态');
  if (!s0.qiTides || s0.qiTides.length !== 4) throw new Error('qiTides 应为 4 个区域，实际 ' + JSON.stringify(s0.qiTides?.length));
  if (!s0.factionStates || s0.factionStates.length !== 5) throw new Error('factionStates 应为 5 个势力');
  for (const f of s0.factionStates) {
    if (f.leaderNpcId == null) throw new Error('势力缺少首领: ' + f.id);
  }
  if (!Array.isArray(s0.tileResources) || s0.tileResources.length !== 24) throw new Error('tileResources 应覆盖 24 格');
  if (!Array.isArray(s0.worldEvents) || !Array.isArray(s0.chronicle)) throw new Error('缺少 worldEvents / chronicle');

  // 推进数月（打坐耗尽精力后结束本月），确认世界态持续运行
  let cur = s0;
  for (let m = 0; m < 3; m++) {
    for (let i = 0; i < 8 && cur.energy > 0 && !cur.dead; i++) {
      await page.mouse.click(344, 632);
      await page.waitForTimeout(180);
      cur = await getState(page);
      if (cur.phase === 'event') {
        await page.mouse.click(640, 600);
        await page.waitForTimeout(200);
        cur = await getState(page);
      }
    }
    await page.mouse.click(884, 684);
    await page.waitForTimeout(300);
    cur = await getState(page);
    if (cur.phase === 'event' || cur.phase === 'combat') {
      await page.mouse.click(640, 400);
      await page.waitForTimeout(250);
      cur = await getState(page);
    }
  }
  const s1 = await getState(page);
  if (!s1 || s1.turn <= s0.turn) throw new Error('推进月份未生效');
  if (!s1.worldEvents || s1.worldEvents.length < 1) throw new Error('数月后 worldEvents 为空');
  if (!s1.chronicle || s1.chronicle.length < 1) throw new Error('数月后 chronicle 为空');

  // 打开世界志（124,536）→ 年鉴截图 → 市井页签 → 人物页签 → 关闭
  await page.mouse.click(124, 536);
  await page.waitForTimeout(400);
  await page.screenshot({ path: resolve(outDir, '15_codex_chronicle.png') });
  await page.mouse.click(466, 148);
  await page.waitForTimeout(250);
  await page.screenshot({ path: resolve(outDir, '15_codex_rumor.png') });
  await page.mouse.click(570, 148);
  await page.waitForTimeout(250);
  await page.screenshot({ path: resolve(outDir, '15_codex_people.png') });
  await page.mouse.click(674, 144);
  await page.waitForTimeout(250);
  await page.screenshot({ path: resolve(outDir, '15_codex_foreshadow.png') });
  await page.mouse.click(778, 148);
  await page.waitForTimeout(250);
  await page.screenshot({ path: resolve(outDir, '15_codex_chains.png') });
  await page.mouse.click(882, 148);
  await page.waitForTimeout(250);
  await page.screenshot({ path: resolve(outDir, '15_codex_legacy.png') });
  await page.mouse.click(640, 574);
  await page.waitForTimeout(250);
  await page.screenshot({ path: resolve(outDir, '15_world_map.png') });

  await browser.close();
} finally {
  server.kill();
}

if (errors.length) {
  console.log('E2E 页面错误:');
  for (const e of errors) console.log(' - ' + e);
  process.exit(1);
}
console.log('E2E world OK（世界态初始化、月份推进、世界志六页签与地图渲染通过）');
