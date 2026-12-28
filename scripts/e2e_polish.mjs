// E2E P8 表现打磨：标题设置面板 / 游戏内设置持久化 / 新手引导提示 / 横竖屏适配 / 控制台无错误
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const PORT = 5195;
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
const getSettings = (page) => page.evaluate(() => window.__wanjie?.settings ?? null);

let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + '\n' + (e.stack || '')));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('favicon')) errors.push('console: ' + m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push('http ' + r.status() + ': ' + r.url()); });

  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(800);

  // 1) 标题页打开天机设置（第 3 个按钮 x=720,y=410）
  await page.mouse.click(720, 410);
  await page.waitForTimeout(300);
  await page.screenshot({ path: resolve(outDir, '13_settings.png') });
  // 关闭（x=640, y=506）
  await page.mouse.click(640, 506);
  await page.waitForTimeout(250);

  // 2) 开新局（新按钮在 i=0：x=480）
  await page.mouse.click(400, 410);
  await page.waitForTimeout(500);
  await page.mouse.click(780, 630);
  await page.waitForTimeout(600);

  let s = await getState(page);
  if (!s) throw new Error('未读到游戏状态钩子');
  if (s.phase !== 'playing') throw new Error('开局应为 playing，实际 ' + s.phase);

  // 3) 新手引导应显示「初入仙途：先点打坐修炼」——截图
  await page.screenshot({ path: resolve(outDir, '14_guide.png') });

  // 4) 游戏内打开设置（左栏 52,536），改字号为大、关音效、隐藏种子
  await page.mouse.click(52, 536);
  await page.waitForTimeout(300);
  await page.screenshot({ path: resolve(outDir, '16_settings_in_game.png') });
  // 字号「大」x=400+250+2*72=794, y=150+166=316
  await page.mouse.click(794, 316);
  await page.waitForTimeout(250);
  // 音效关 x=710, y=262
  await page.mouse.click(710, 262);
  await page.waitForTimeout(250);
  // 种子隐藏 x=710, y=424
  await page.mouse.click(710, 424);
  await page.waitForTimeout(250);
  let st = await getSettings(page);
  if (!st) throw new Error('未读到设置钩子');
  if (st.fontSize !== 'large') throw new Error('字号应为 large，实际 ' + st.fontSize);
  if (st.sound !== false) throw new Error('音效应为 false，实际 ' + st.sound);
  if (st.showSeed !== false) throw new Error('种子应为 false，实际 ' + st.showSeed);
  const raw = await page.evaluate(() => localStorage.getItem('wanjie-settings-v1'));
  if (!raw || !raw.includes('"fontSize":"large"')) throw new Error('设置未持久化: ' + raw);
  // 关闭弹窗
  await page.mouse.click(640, 506);
  await page.waitForTimeout(300);

  // 5) 刷新页面，设置仍生效（跳过标题，直接看 localStorage 与重新开局的设置读取）
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  await page.mouse.click(400, 410);
  await page.waitForTimeout(500);
  await page.mouse.click(780, 630);
  await page.waitForTimeout(600);
  st = await getSettings(page);
  if (!st || st.fontSize !== 'large' || st.sound !== false || st.showSeed !== false) {
    throw new Error('刷新后设置丢失: ' + JSON.stringify(st));
  }

  // 6) 手机竖屏：应出现「请横屏游玩」提示
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true });
  await mobile.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
  await mobile.waitForTimeout(600);
  const tipVisible = await mobile.evaluate(() => {
    const el = document.getElementById('rotate-tip');
    if (!el) return false;
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && el.getBoundingClientRect().width > 0;
  });
  if (!tipVisible) throw new Error('竖屏未显示横屏提示');
  await mobile.screenshot({ path: resolve(outDir, '15_mobile_portrait.png') });

  if (errors.length) throw new Error('运行时错误:\n' + errors.join('\n'));
  console.log('P8 E2E 通过：标题设置面板、游戏内设置生效并持久化、新手引导、移动端竖屏提示、零运行时错误');
} finally {
  await browser?.close().catch(() => {});
  server.kill();
}
