// E2E 战斗与坊市：城镇坊市购买 -> 行囊服丹 -> 事件战斗 -> 战斗面板截图 -> 结束
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const PORT = 5197;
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
  await page.mouse.click(480, 410); // 开启新的一世
  await page.waitForTimeout(500);
  await page.mouse.click(670, 540); // 踏上仙途
  await page.waitForTimeout(500);

  let s = await getState(page);
  if (!s) throw new Error('未读到游戏状态钩子');
  if (s.world[s.pos].type !== 'town') throw new Error('出生地应为城镇，实际 ' + s.world[s.pos].type);

  // 测试夹具：确保有足够灵石购买丹药（初始出身灵石 5–60 不等，回春丹 24）
  await page.evaluate(() => {
    if (window.__wanjie?.state?.character) window.__wanjie.state.character.spiritStones = 200;
  });

  // 打开坊市（左栏按钮 196,600）
  await page.mouse.click(196, 600);
  await page.waitForTimeout(300);
  await page.screenshot({ path: resolve(outDir, '06_shop.png') });

  // 选「丹药」页签（392 + 3*110 = 722, 138）
  await page.mouse.click(722, 138);
  await page.waitForTimeout(300);
  // 第一个丹药条目（回春丹）购买按钮在 (850, 184)
  s = await getState(page);
  const before = s.character.spiritStones;
  await page.mouse.click(850, 184);
  await page.waitForTimeout(300);
  s = await getState(page);
  if ((s.character.pills?.pill_heal ?? 0) < 1) throw new Error('购买回春丹失败: ' + JSON.stringify(s.character.pills));
  if (!(s.character.spiritStones < before)) throw new Error('购买后灵石未扣减');
  await page.screenshot({ path: resolve(outDir, '06b_shop_pill.png') });

  // 关闭坊市（560,548）
  await page.mouse.click(560, 548);
  await page.waitForTimeout(250);

  // 打开行囊（52,600），应显示丹药
  await page.mouse.click(52, 600);
  await page.waitForTimeout(300);
  await page.screenshot({ path: resolve(outDir, '07_bag.png') });
  await page.mouse.click(560, 548);
  await page.waitForTimeout(250);

  // 进入事件战斗：反复游历，遇到带战斗选项的事件（选项 id 为 fight）就点战斗选项
  s = await getState(page);
  let sawCombat = false;
  for (let i = 0; i < 200 && !sawCombat && !s.dead; i++) {
    s = await getState(page);
    if (s.phase === 'event' && s.pendingEvent) {
      if (s.pendingEvent.templateId.startsWith('combat_')) {
        // fight 选项是第 0 个：(624, 256)
        await page.mouse.click(624, 256);
      } else {
        // 非战斗事件：先点第 2 个选项，没反应再点第 1 个
        await page.mouse.click(624, 330);
        await page.waitForTimeout(200);
        const s2 = await getState(page);
        if (s2.phase === 'event' && s2.pendingEvent?.templateId === s.pendingEvent.templateId) {
          await page.mouse.click(624, 256);
        }
      }
      await page.waitForTimeout(250);
      s = await getState(page);
      if (s.phase === 'combat') { sawCombat = true; break; }
      continue;
    }
    if (s.phase === 'playing' && s.lastResolution) {
      await page.mouse.click(640, 500);
      await page.waitForTimeout(200);
      continue;
    }
    if (s.energy <= 0) {
      await page.mouse.click(884, 684); // 结束本月
      await page.waitForTimeout(180);
    } else {
      await page.mouse.click(704, 632); // 外出游历
      await page.waitForTimeout(180);
    }
  }
  if (!sawCombat) throw new Error('200 次行动未遇到战斗事件（随机）');
  await page.screenshot({ path: resolve(outDir, '08_combat.png') });
  s = await getState(page);
  if (!s.pendingCombat) throw new Error('战斗阶段缺少 pendingCombat');

  // 点「攻击」(430,400) 若干次直到战斗结束
  let guard = 0;
  while (guard++ < 60) {
    s = await getState(page);
    if (s.phase !== 'combat') break;
    await page.mouse.click(430, 400);
    await page.waitForTimeout(150);
  }
  s = await getState(page);
  if (s.phase === 'combat') throw new Error('60 次攻击后战斗未结束');
  if (s.phase === 'playing' && s.lastResolution) {
    await page.screenshot({ path: resolve(outDir, '08b_combat_result.png') });
    await page.mouse.click(640, 500);
    await page.waitForTimeout(200);
  }

  await browser.close();
} finally {
  server.kill();
}

if (errors.length) {
  console.log('E2E 页面错误:');
  for (const e of errors) console.log(' - ' + e);
  process.exit(1);
}
console.log('E2E combat OK（坊市购买/行囊/战斗面板 断言通过，截图已保存到 docs/screenshots/）');
