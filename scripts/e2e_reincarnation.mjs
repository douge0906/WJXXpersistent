// E2E 轮回与长线（P7）：死亡 → 传承点分配 → 转世 → 天赋/前世回响 → 图鉴持久化
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const PORT = 5196;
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
  await page.waitForTimeout(600);
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(700);

  // 标题页：开启新的一世（按钮 i=0 位于 400,410）
  await page.mouse.click(400, 410);
  await page.waitForTimeout(500);
  // 角色创建：踏上仙途（780,630）
  await page.mouse.click(780, 630);
  await page.waitForTimeout(500);

  let s = await getState(page);
  if (!s) throw new Error('未读到游戏状态钩子');
  if (s.meta?.lives !== 1) throw new Error('首世 lives 应为 1: ' + JSON.stringify(s.meta));

  // 测试夹具：寿元耗尽触发死亡（境界结丹以保证传承点充足；清空免死次数）
  await page.evaluate(() => {
    const st = window.__wanjie.state;
    st.character.realmId = 2;
    st.character.heartDemon = 0;
    st.character.age = st.character.lifespan + 1;
    st.character.deathSaves = 0;
  });
  // 结束本月（884,684）→ 月推进触发 checkDeath
  await page.mouse.click(884, 684);
  await page.waitForTimeout(400);
  s = await getState(page);
  if (!s.dead || s.phase !== 'dead') throw new Error('未进入死亡状态: ' + JSON.stringify({ dead: s.dead, phase: s.phase }));
  if (s.endingId !== 'foundation') throw new Error('预期筑基结局 foundation，实际: ' + s.endingId);
  if (!(s.legacyPoints >= 20)) throw new Error('传承点不足: ' + s.legacyPoints);
  if (!s.meta.endings.includes('foundation')) throw new Error('结局图鉴未解锁 foundation');
  if (!Array.isArray(s.meta.achievements) || !s.meta.achievements.includes('first_life') || !s.meta.achievements.includes('reach_foundation')) {
    throw new Error('成就未在死亡结算解锁: ' + JSON.stringify(s.meta.achievements));
  }
  if (s.meta.lives !== 1 || s.meta.legacyPoints !== s.legacyPoints) throw new Error('死亡 meta 结算异常: ' + JSON.stringify(s.meta));
  const legacyBefore = s.meta.legacyPoints;
  await page.screenshot({ path: resolve(outDir, '11_reincarnate.png') });

  // 死亡结算里的「轮回图鉴」开关（640,548）→ 截图 →「返回结算」（640,570）
  await page.mouse.click(640, 548);
  await page.waitForTimeout(300);
  await page.screenshot({ path: resolve(outDir, '12_death_gallery.png') });
  // 点击首个未解锁结局项（430,196），确认详情区显示达成线索
  await page.mouse.click(430, 196);
  await page.waitForTimeout(250);
  await page.screenshot({ path: resolve(outDir, '12b_death_gallery_hint.png') });
  await page.mouse.click(640, 570);
  await page.waitForTimeout(300);

  // 传承点分配：悟性 +2（＋按钮 484,326 点两次）
  await page.mouse.click(484, 326);
  await page.waitForTimeout(150);
  await page.mouse.click(484, 326);
  await page.waitForTimeout(150);
  // 轮回转世（460,548）
  await page.mouse.click(460, 548);
  await page.waitForTimeout(500);

  s = await getState(page);
  if (!s || s.dead) throw new Error('转世后未回到存活状态');
  if (s.meta.lives !== 2) throw new Error('转世后 lives 应为 2，实际: ' + s.meta.lives);
  if (!Array.isArray(s.character.talents) || s.character.talents.length !== 2) throw new Error('第二世应携带 2 个天赋: ' + JSON.stringify(s.character.talents));
  if (s.character.flags.past_life_echo !== true) throw new Error('第二世缺少 past_life_echo 标记');
  if (s.meta.legacyPoints !== legacyBefore - 2) throw new Error(`传承点消费异常: ${legacyBefore} -> ${s.meta.legacyPoints}`);
  if (!s.meta.endings.includes('foundation')) throw new Error('转世后图鉴丢失 foundation');
  if (!s.meta.achievements.includes('reach_foundation')) throw new Error('转世后成就丢失');
  if (!(s.character.attributes.comprehension >= 1)) throw new Error('悟性属性异常');
  await page.waitForTimeout(300);

  // 存档与 meta 持久化检查
  const persisted = await page.evaluate(() => ({
    save: localStorage.getItem('wanjie-save-v10'),
    meta: localStorage.getItem('wanjie-meta-v1'),
  }));
  if (!persisted.save) throw new Error('未写入 v9 存档');
  if (!persisted.meta) throw new Error('未写入 wanjie-meta-v1');
  const savedObj = JSON.parse(persisted.save);
  const metaObj = JSON.parse(persisted.meta);
  if (savedObj.version !== 10) throw new Error('存档版本号不是 10: ' + savedObj.version);
  if (!Array.isArray(savedObj.state?.character?.talents) || savedObj.state.character.talents.length !== 2) throw new Error('存档缺少天赋');
  if (savedObj.state?.meta?.lives !== 2 || metaObj.lives !== 2) throw new Error('存档 meta.lives 异常');
  if (!metaObj.endings.includes('foundation')) throw new Error('meta 键图鉴缺少 foundation');
  if (!Array.isArray(metaObj.achievements) || !metaObj.achievements.includes('first_life')) throw new Error('meta 键缺少成就持久化');
  if (metaObj.legacyPoints !== legacyBefore - 2) throw new Error('meta 键传承点余额异常');

  // 刷新回到标题 → 打开轮回图鉴（880,410）验证持久化并截图（10_title_meta.png）
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(700);
  await page.mouse.click(880, 410);
  await page.waitForTimeout(400);
  await page.screenshot({ path: resolve(outDir, '10_title_meta.png') });
  // 关闭图鉴（640,570）
  await page.mouse.click(640, 570);
  await page.waitForTimeout(200);

  // 续上前尘应恢复第二世存档
  await page.mouse.click(560, 410);
  await page.waitForTimeout(500);
  const resumed = await getState(page);
  if (!resumed || resumed.meta?.lives !== 2) throw new Error('续上前尘未恢复第二世存档: ' + JSON.stringify(resumed?.meta));
  if (!resumed.character.flags?.past_life_echo) throw new Error('续档后前世回响标记丢失');

  if (errors.length > 0) throw new Error('控制台错误:\n' + errors.join('\n'));
  console.log('E2E 轮回与长线 通过：死亡→分配2点→转世（lives=2，天赋2个，回响标记）→图鉴与存档持久化→续档恢复，legacy=', legacyBefore, '→', s.meta.legacyPoints, 'ending=', s.meta.endings.join(','));
  await browser.close();
} finally {
  server.kill();
}
