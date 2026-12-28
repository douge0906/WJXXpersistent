// E2E 冒烟：启动 vite 预览，走 标题 -> 角色创建 -> 游戏行动 -> 事件选择 -> 闭关 -> 截图留证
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
const getState = (page) => page.evaluate(() => window.__wanjie?.state ?? null);
try {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + '\n' + (e.stack || '')));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('favicon')) errors.push('console: ' + m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push('http ' + r.status() + ': ' + r.url()); });

  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  await page.screenshot({ path: resolve(outDir, '01_title.png') });

  // 点击“开启新的一世”（画布坐标 480,410）
  await page.mouse.click(400, 410);
  await page.waitForTimeout(600);
  await page.screenshot({ path: resolve(outDir, '02_character.png') });

  // 点击“踏上仙途”（670,540）
  await page.mouse.click(780, 630);
  await page.waitForTimeout(600);
  await page.screenshot({ path: resolve(outDir, '03_game_idle.png') });

  const s0 = await getState(page);
  if (!s0) throw new Error('未读到游戏状态钩子');
  if (s0.month !== 1 || s0.energy !== 3) throw new Error(`开局月/精力异常: ${JSON.stringify({ month: s0.month, energy: s0.energy })}`);
  if (!Array.isArray(s0.world) || s0.world.length !== 24) throw new Error(`世界地图格数异常: ${s0.world?.length}`);
  const startTile = s0.world[s0.pos];
  if (!startTile) throw new Error('玩家出生地缺失');

  // 点击相邻地格移动（地图网格 x0=306 y0=112 cellW=96 cellH=92 gap=8）
  const neighbors = s0.world.filter((t) => Math.abs(t.x - startTile.x) + Math.abs(t.y - startTile.y) === 1);
  const target = neighbors[0];
  await page.mouse.click(306 + target.x * 104 + 48, 112 + target.y * 100 + 46);
  await page.waitForTimeout(250);
  const sMove = await getState(page);
  if (sMove.pos !== target.id) throw new Error(`地图移动失败: pos ${sMove.pos} != ${target.id}`);
  if (sMove.energy !== s0.energy - 1) throw new Error(`移动后精力应为 ${s0.energy - 1}，实际 ${sMove.energy}`);
  await page.screenshot({ path: resolve(outDir, '03b_game_map.png') });

  // 打坐修炼（344,632）：耗 1 精力、修为上升
  await page.mouse.click(344, 632);
  await page.waitForTimeout(250);
  const s1 = await getState(page);
  if (s1.energy !== 1) throw new Error(`修炼后精力应为 1，实际 ${s1.energy}`);
  if (!(s1.character.cultivation > s0.character.cultivation)) throw new Error('修炼后修为未上升');

  // 反复游历直到出现事件（704,632；精力尽则结束本月 884,684）；途中若遭遇战斗则自动打完
  let s2 = s1;
  for (let i = 0; i < 60 && s2.phase !== 'event' && !s2.dead; i++) {
    if (s2.phase === 'combat') {
      for (let k = 0; k < 40 && s2.phase === 'combat'; k++) {
        await page.mouse.click(430, 400);
        await page.waitForTimeout(180);
        s2 = await getState(page);
      }
      if (s2.lastResolution) {
        await page.mouse.click(640, 500);
        await page.waitForTimeout(200);
        s2 = await getState(page);
      }
      continue;
    }
    if (s2.energy <= 0) {
      await page.mouse.click(884, 684);
    } else {
      await page.mouse.click(704, 632);
    }
    await page.waitForTimeout(160);
    s2 = await getState(page);
  }
  if (s2.phase !== 'event') throw new Error('40 次游历内未触发事件');
  await page.screenshot({ path: resolve(outDir, '04_game_event.png') });

  // 点击事件第一个选项（624,256）
  await page.mouse.click(624, 256);
  await page.waitForTimeout(300);
  let s3 = await getState(page);
  // 若该选项触发战斗，则自动打完（攻击 430,400）再关闭结算
  for (let i = 0; i < 40 && s3.phase === 'combat'; i++) {
    await page.mouse.click(430, 400);
    await page.waitForTimeout(200);
    s3 = await getState(page);
  }
  if (s3.phase === 'dead') throw new Error('冒烟测试中角色意外身死');
  if (s3.phase !== 'playing') throw new Error(`事件结算后应回到 playing，实际 ${s3.phase}`);
  if (s3.lastResolution) {
    await page.screenshot({ path: resolve(outDir, '04b_resolution.png') });
    // 公示骰面板「继续」（640,500）
    await page.mouse.click(640, 500);
    await page.waitForTimeout(250);
    const s3b = await getState(page);
    if (s3b.lastResolution) throw new Error('结算面板继续后 lastResolution 未清空');
  }

  // 闭关 1 年（344,684）：月份/修为应推进（修为满则提前出关，未必跨年）
  const yearBefore = s3.year;
  const cultBefore = s3.character.cultivation;
  await page.mouse.click(344, 684);
  await page.waitForTimeout(400);
  const s4 = await getState(page);
  if (!(s4.year > yearBefore)) throw new Error(`闭关后时间未推进: year ${yearBefore} -> ${s4.year}`);
  if (!(s4.character.cultivation > cultBefore || s4.breakthroughFlash)) throw new Error('闭关后修为未增长');
  await page.screenshot({ path: resolve(outDir, '05_game_progress.png') });

  await browser.close();
} finally {
  server.kill();
}

if (errors.length) {
  console.log('E2E 页面错误:');
  for (const e of errors) console.log(' - ' + e);
  process.exit(1);
}
console.log('E2E smoke OK（月历/精力/事件/闭关 断言通过，截图已保存到 docs/screenshots/）');
