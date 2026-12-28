// E2E 宗门与势力（P6）：拜入宗门 -> 接任务 -> 捐献 -> 晋升 -> 大比 -> 截图
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const PORT = 5198;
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
  await page.mouse.click(400, 410); // 开启新的一世
  await page.waitForTimeout(500);
  await page.mouse.click(780, 630); // 踏上仙途
  await page.waitForTimeout(500);

  let s = await getState(page);
  if (!s) throw new Error('未读到游戏状态钩子');
  if (s.character.sectId) throw new Error('开局不应已有宗门');

  // 打开宗门面板（左栏按钮 124,600），未入宗视图
  await page.mouse.click(124, 600);
  await page.waitForTimeout(300);
  await page.screenshot({ path: resolve(outDir, '09_sect_join.png') });

  // 测试夹具：确保灵石与精力充足，散修联盟在城镇即可拜入（第 5 行按钮 y=158+4*74+24=478）
  await page.evaluate(() => {
    const st = window.__wanjie?.state;
    if (st?.character) { st.character.spiritStones = 300; st.energy = 3; }
  });
  await page.mouse.click(850, 478);
  await page.waitForTimeout(300);
  s = await getState(page);
  if (s.character.sectId !== 'sanxiu') throw new Error('拜入散修联盟失败: ' + JSON.stringify({ sectId: s.character.sectId }));
  await page.screenshot({ path: resolve(outDir, '09_sect.png') });

  // 切到「任务」页签（392 + 1*110 = 502, 138），接取第一个任务
  await page.mouse.click(502, 138);
  await page.waitForTimeout(300);
  await page.mouse.click(840, 184);
  await page.waitForTimeout(300);
  s = await getState(page);
  if (!s.sectState.tasks.some((t) => t.status === 'active')) throw new Error('接取任务失败: ' + JSON.stringify(s.sectState.tasks));
  await page.screenshot({ path: resolve(outDir, '09b_sect_task.png') });

  // 执行任务（第一个任务为检定类；若随机到战斗任务则进入战斗面板，用攻击打完）
  await page.mouse.click(840, 200);
  await page.waitForTimeout(400);
  s = await getState(page);
  if (s.phase === 'combat' && s.pendingCombat) {
    // 战斗面板攻击按钮 (430,400)，循环直到战斗结束
    for (let i = 0; i < 30 && s.phase === 'combat'; i++) {
      await page.mouse.click(430, 400);
      await page.waitForTimeout(250);
      s = await getState(page);
    }
    // 关闭战斗结算
    if (s.lastResolution) {
      await page.mouse.click(640, 500);
      await page.waitForTimeout(250);
      s = await getState(page);
    }
  } else if (s.lastResolution) {
    await page.mouse.click(640, 500);
    await page.waitForTimeout(250);
    s = await getState(page);
  }
  s = await getState(page);
  if ((s.stats.sectTasks ?? 0) < 1) throw new Error('任务未结算: ' + JSON.stringify(s.stats));

  // 切回「概况」页签（392,138），捐献 10 灵石 -> 贡献增加
  s = await getState(page);
  if (s.lastResolution) {
    await page.mouse.click(640, 500); // 先关掉结算面板
    await page.waitForTimeout(250);
  }
  if (s.phase !== 'playing') throw new Error('任务后未回到 playing: ' + s.phase);
  // 结算关闭后宗门面板仍停留在任务页，点「概况」页签即可
  const contribBefore = (await getState(page)).character.sectContribution;
  await page.evaluate(() => { window.__wanjie.state.energy = 3; });
  await page.mouse.click(392, 138); // 概况页签
  await page.waitForTimeout(200);
  await page.mouse.click(590, 380); // 捐献 10 灵石
  await page.waitForTimeout(300);
  s = await getState(page);
  if (!(s.character.sectContribution > contribBefore)) throw new Error('捐献未增加贡献: ' + contribBefore + ' -> ' + s.character.sectContribution);

  // 晋升：确保贡献足够（测试夹具），点晋升按钮 (430,380)
  await page.evaluate(() => { window.__wanjie.state.character.sectContribution = 60; });
  await page.waitForTimeout(150);
  await page.mouse.click(430, 380);
  await page.waitForTimeout(300);
  s = await getState(page);
  if (s.character.sectRank < 1) throw new Error('晋升失败: rank=' + s.character.sectRank);
  await page.screenshot({ path: resolve(outDir, '09c_sect_promoted.png') });

  // 大比：测试夹具标记大比年，点报名大比 (430,440)，进入战斗
  await page.evaluate(() => {
    const st = window.__wanjie.state;
    st.sectState.examPending = true;
    st.sectState.lastExamYear = -1;
    st.energy = 3;
  });
  await page.waitForTimeout(150);
  await page.mouse.click(392, 138); // 切回概况页签触发重绘，使大比按钮可用
  await page.waitForTimeout(250);
  await page.mouse.click(430, 440);
  await page.waitForTimeout(400);
  s = await getState(page);
  if (s.phase !== 'combat') throw new Error('大比未进入战斗: ' + s.phase);
  await page.screenshot({ path: resolve(outDir, '09d_grand_exam.png') });
  for (let i = 0; i < 40 && s.phase === 'combat'; i++) {
    await page.mouse.click(430, 400);
    await page.waitForTimeout(250);
    s = await getState(page);
  }
  s = await getState(page);
  if ((s.stats.sectExams ?? 0) < 1) throw new Error('大比未结算: ' + JSON.stringify(s.stats));

  // 关闭结算/面板后收尾截图
  await page.mouse.click(640, 500);
  await page.waitForTimeout(200);
  await page.screenshot({ path: resolve(outDir, '09e_sect_after_exam.png') });

  if (errors.length > 0) throw new Error('控制台错误:\n' + errors.join('\n'));
  console.log('E2E 宗门与势力 通过：入宗→任务→捐献→晋升→大比，sect=', s.character.sectId, 'rank=', s.character.sectRank, 'stats=', JSON.stringify(s.stats));
  await browser.close();
} finally {
  server.kill();
}
