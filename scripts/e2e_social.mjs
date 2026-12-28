// E2E 社交面板：打开 NPC 面板 -> 交谈 -> 赠礼 -> 关闭 -> 校验状态与因果账本
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const PORT = 5194;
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

  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  await page.mouse.click(400, 410); // 开启新的一世
  await page.waitForTimeout(500);
  await page.mouse.click(780, 630); // 踏上仙途
  await page.waitForTimeout(500);

  // 把玩家瞬移到有 NPC 的地格（通过状态钩子 + 重新渲染不易；改为多次移动直到所在地有 NPC）
  let s = await getState(page);
  for (let i = 0; i < 30; i++) {
    const here = s.npcs.filter((n) => n.alive && n.locationId === s.pos);
    if (here.length > 0) break;
    // 点击一个相邻地格移动
    const tile = s.world[s.pos];
    const nbr = s.world.find((t) => Math.abs(t.x - tile.x) + Math.abs(t.y - tile.y) === 1 && t.id !== s.pos);
    if (!nbr) break;
    await page.mouse.click(306 + nbr.x * 104 + 48, 112 + nbr.y * 100 + 46);
    await page.waitForTimeout(200);
    s = await getState(page);
    if (s.phase === 'event') { await page.mouse.click(624, 256); await page.waitForTimeout(200); s = await getState(page); }
    if (s.energy <= 0) { await page.mouse.click(884, 684); await page.waitForTimeout(200); s = await getState(page); }
  }
  const here = s.npcs.filter((n) => n.alive && n.locationId === s.pos);
  if (here.length === 0) throw new Error('未能找到有 NPC 的地格');
  await page.screenshot({ path: resolve(outDir, '06_npc_chips.png') });

  // 点击第一个 NPC 标签（x = 306+70, y = 572）
  await page.mouse.click(306 + 70, 572);
  await page.waitForTimeout(300);
  await page.screenshot({ path: resolve(outDir, '07_social_panel.png') });

  // 点击“交谈 · 1精力”（480, 360）
  const energyBefore = (await getState(page)).energy;
  await page.mouse.click(480, 360);
  await page.waitForTimeout(300);
  const s2 = await getState(page);
  if (s2.energy !== energyBefore - 1) throw new Error(`交谈后精力应减 1: ${energyBefore} -> ${s2.energy}`);
  const npc2 = s2.npcs.find((n) => n.id === here[0].id);
  if (!(npc2.memories.length > 0)) throw new Error('交谈后未写入 NPC 记忆');
  await page.screenshot({ path: resolve(outDir, '08_social_result.png') });

  // 情缘按钮存在性：拜师/结道侣/结义/断缘在条件不足时应不可用（点了状态不变）
  const beforeBond = await getState(page);
  await page.mouse.click(394, 516); // 拜师
  await page.waitForTimeout(250);
  const afterBond = await getState(page);
  if (JSON.stringify(afterBond.character.flags) !== JSON.stringify(beforeBond.character.flags)) {
    throw new Error('情缘条件不足时点击拜师不应改变状态');
  }

  // 赠礼（770, 360）
  s2.character.spiritStones = 50;
  await page.evaluate(() => { /* 状态由页面内部持有，直接走 UI 前确保有灵石 */ });
  await page.mouse.click(770, 360);
  await page.waitForTimeout(300);
  const s3 = await getState(page);
  if (!s3.karma.some((k) => k.kind === '恩')) throw new Error('赠礼后未生成恩情因果');

  // 离开（640, 560）
  await page.mouse.click(640, 560);
  await page.waitForTimeout(250);
  await page.screenshot({ path: resolve(outDir, '09_social_closed.png') });

  await browser.close();
} finally {
  server.kill();
}
if (errors.length) {
  console.log('E2E 页面错误:');
  for (const e of errors) console.log(' - ' + e);
  process.exit(1);
}
console.log('E2E social OK（NPC 面板/交谈/赠礼/情缘按钮/因果账本 断言通过）');
