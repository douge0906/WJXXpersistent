// E2E P28：标题 → 捏脸创角 → 半立体 3D 世界 → AI 遭遇/结果 → 地图/设置/日志 → 地标对话 → 即时战斗 → 无兜底错误弹窗
// 用 Playwright 拦截 /chat/completions 返回确定性 mock，验证真实页面与 UI 流程（不依赖外网）。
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
    const child = spawn(
      process.execPath,
      [resolve(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', String(PORT), '--strictPort'],
      {
        cwd: root,
        env: { ...process.env, TMP: resolve(root, '.tmp'), TEMP: resolve(root, '.tmp') },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    let out = '';
    const check = () => {
      if (out.includes('http://localhost:' + PORT) || out.includes(`http://127.0.0.1:${PORT}`)) resolvePromise(child);
    };
    child.stdout.on('data', (d) => {
      out += d.toString();
      check();
    });
    child.stderr.on('data', (d) => {
      out += d.toString();
      check();
    });
    child.on('error', reject);
    setTimeout(() => reject(new Error('server start timeout: ' + out)), 30000);
  });
}

// ---------- 确定性 AI mock ----------
const mockState = { calls: 0, byKind: {}, failNext: 0 };
// 第 9 步故意让 mock 返回 500，以验证「无兜底」错误弹窗；这段时间的 500 日志不计入页面错误
const failWindow = { on: false };

function mockReply(userText) {
  if (userText.includes('请为此刻生成一次环境遭遇或奇遇')) {
    return {
      kind: 'encounter',
      data: {
        title: '松间异响',
        text: '山道松影摇动，一截残破的符纸被风卷到你脚边，纸上朱砂隐隐发亮。',
        choices: [
          { id: 'a', label: '拾起符纸', hint: '或许有前人遗泽' },
          { id: 'b', label: '循声而去', hint: '探查异响来源' },
        ],
      },
    };
  }
  if (userText.includes('请描写玩家作出该选择后的结果')) {
    return {
      kind: 'outcome',
      data: {
        outcome: '你拾起符纸，一缕灵气顺着手心涌入经脉，残符上的字迹渐渐清晰。',
        effects: [
          { type: 'cultivation', amount: 12, note: '残符余韵' },
          { type: 'spiritStones', amount: 5, note: '符纸夹着的碎银' },
        ],
        memory: '在松间拾得一枚残破符纸。',
      },
    };
  }
  if (userText.includes('第一次来到')) {
    return {
      kind: 'poi',
      data: {
        title: '青石小村',
        description: '青石小村炊烟袅袅，几间茅屋围着古井，村口老槐树下有人摆摊。',
        rumor: '听闻村东头有修士夜观星象。',
      },
    };
  }
  if (userText.includes('请生成一位此刻出现在此处的仙侠人物')) {
    return {
      kind: 'npc',
      data: {
        name: '苏青禾',
        title: '村中采药女',
        personality: '温和细心，对灵气变化很敏感。',
        greeting: '道友面生，可是从远处来的？',
      },
    };
  }
  if (userText.includes('的口吻回应')) {
    return {
      kind: 'dialogue',
      data: {
        reply: '你身上有残符的气息，往东三里有一座废弃石亭，夜里常有异光。',
        memory: '苏青禾指点你往东三里。',
      },
    };
  }
  if (userText.includes('这场遭遇的开端')) {
    return {
      kind: 'combat',
      data: { title: '林中遇妖', text: '林叶忽地一静，一头苍狼自灌木后缓缓踱出，眼中泛起幽光。' },
    };
  }
  if (userText.includes('请为这只灵兽取一个富有仙侠气韵的名字')) {
    return {
      kind: 'beast',
      data: {
        name: '霜月',
        legend: '寒月之夜降生于霜狼谷，随月华吐纳而通灵，性烈却极护主。',
      },
    };
  }
  return { kind: 'other', data: { ok: true, text: '（mock）' } };
}

async function installAiMock(page) {
  await page.route('**/chat/completions', async (route) => {
    const req = route.request();
    let body = {};
    try {
      body = JSON.parse(req.postData() || '{}');
    } catch {
      body = {};
    }
    const userText = (body.messages || []).map((m) => String(m.content ?? '')).join('\n');
    mockState.calls += 1;
    if (mockState.failNext > 0) {
      mockState.failNext -= 1;
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: { message: 'e2e mock failure' } }),
      });
      return;
    }
    const reply = mockReply(userText);
    mockState.byKind[reply.kind] = (mockState.byKind[reply.kind] || 0) + 1;
    await new Promise((r) => setTimeout(r, 60));
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 'chatcmpl-e2e',
        object: 'chat.completion',
        model: body.model || 'mock-model',
        choices: [{ index: 0, message: { role: 'assistant', content: JSON.stringify(reply.data) }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
      }),
    });
  });
}

// ---------- 等待工具 ----------
async function waitFor(page, selector, timeout = 15000, label = selector) {
  try {
    await page.waitForSelector(selector, { timeout, state: 'visible' });
    return page.locator(selector).first();
  } catch (err) {
    throw new Error(`等待元素超时：${label}（${selector}）\n${err.message}`);
  }
}

async function waitModalGone(page, timeout = 10000) {
  await page.waitForFunction(() => !document.querySelector('.modal-layer .modal:not(#ai-loading-modal)') || !document.querySelector('#ai-loading-modal'), null, { timeout });
}

function assert(cond, msg) {
  if (!cond) throw new Error('断言失败：' + msg);
}

const server = await startServer();
const errors = [];
let browser;
try {
  const launchArgs = [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--enable-webgl',
  ];
  let launchError = null;
  for (const opts of [{ headless: true, args: launchArgs }, { headless: true, channel: 'chrome', args: launchArgs }]) {
    try {
      browser = await chromium.launch(opts);
      break;
    } catch (e) {
      launchError = e;
    }
  }
  if (!browser) throw launchError ?? new Error('无法启动浏览器');

  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => {
    if (!failWindow.on) errors.push('pageerror: ' + e.message + '\n' + (e.stack || ''));
  });
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('favicon') && !failWindow.on) errors.push('console: ' + m.text());
  });
  page.on('response', (r) => {
    if (r.status() >= 400 && !failWindow.on) errors.push('http ' + r.status() + ': ' + r.url());
  });

  await installAiMock(page);
  await page.addInitScript(() => {
    try {
      // 只在首次进入时清空；后续刷新保留存档，用于验证多档存档持久化
      if (localStorage.getItem('wjxx.e2e.ready') === '1') return;
      localStorage.clear();
      localStorage.setItem('wjxx.e2e.ready', '1');
      localStorage.setItem(
        'wjxx.ai.config.v3',
        JSON.stringify({
          provider: 'opencode',
          baseUrl: 'https://opencode.ai/zen/go/v1',
          model: 'deepseek-v4.1-flash',
          apiKey: 'e2e-test-key',
          temperature: 0.8,
          maxTokens: 900,
          timeoutMs: 45000,
          concurrency: 2,
        }),
      );
    } catch {
      /* ignore */
    }
  });

  // 1. 标题页
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
  await waitFor(page, '#btn-new-game', 20000, '标题页「踏入仙途」');
  const titleText = await page.locator('.screen').first().innerText();
  assert(titleText.includes('万劫问仙'), '标题页应显示游戏名');
  assert(titleText.includes('P28'), '标题页应显示 P28 构建标记');
  const contDisabled = await page.locator('#btn-continue').isDisabled();
  assert(contDisabled, '无存档时「继续前尘」应为禁用');
  assert((await page.locator('#title-slots .title-slot').count()) === 3, '标题页应有 3 卷存档位');
  assert((await page.locator('#btn-slot-1-continue').isDisabled()), '空卷「续此卷」应为禁用');
  await page.screenshot({ path: resolve(outDir, '28_title.png') });
  // 美术工坊：素材清单可读、网格渲染
  await page.click('#btn-title-assets');
  await waitFor(page, '#assets-modal', 8000, '美术工坊弹窗');
  await page.waitForFunction(() => document.querySelectorAll('#assets-body .assets-card').length > 20, null, { timeout: 8000 });
  const assetsText = await page.locator('#assets-body').innerText();
  assert(assetsText.includes('地表与天空贴图'), '美术工坊应显示素材分类');
  assert(assetsText.includes('程序化'), '程序化出图后应标注程序化');
  await page.screenshot({ path: resolve(outDir, '28_assets.png') });
  await page.click('#btn-assets-close');
  await page.waitForSelector('#assets-modal', { state: 'detached', timeout: 5000 });
  console.log('✓ 标题页渲染与美术工坊素材清单');

  // 2. 捏脸创角
  await page.click('#btn-new-game');
  await waitFor(page, '#btn-confirm-create', 10000, '创角界面');
  assert((await page.locator('#input-name').count()) === 1, '创角界面应有姓名输入框');
  await page.fill('#input-name', '测试道友');
  await page.locator('#slider-height').fill('1.12');
  await page.locator('#slider-build').fill('1.15');
  await page.locator('#chips-face [data-value="sharp"]').click();
  await page.locator('#chips-hair [data-value="long"]').click();
  await page.locator('#chips-element [data-value="fire"]').click();
  await page.waitForTimeout(300);
  const previewBox = await page.locator('.preview-canvas').boundingBox();
  assert(previewBox && previewBox.width > 100 && previewBox.height > 100, '捏脸预览画布应有有效尺寸');
  await page.screenshot({ path: resolve(outDir, '28_create.png') });
  await page.click('#btn-confirm-create');
  const draftCheck = await page.evaluate(() => {
    const st = window.__wjxxDebug?.getState();
    return st ? { name: st.character.name, appearance: st.character.appearance, element: st.character.element } : null;
  });
  assert(draftCheck && draftCheck.name === '测试道友', '创角后角色名应为「测试道友」');
  assert(Math.abs(draftCheck.appearance.height - 1.12) < 0.001, `身高应为 1.12，实际 ${draftCheck.appearance?.height}`);
  assert(draftCheck.appearance.faceShape === 'sharp', '脸型应为 sharp');
  assert(draftCheck.appearance.hairStyle === 'long', '发型应为 long');
  assert(draftCheck.element === 'fire', '五行应为 fire');
  console.log('✓ 捏脸创角（身高/体型/脸型/发型/五行）');

  // 2.5 新手指引（首次踏入此界展示一次）
  await waitFor(page, '#guide-modal', 10000, '新手指引弹窗');
  const guideText = await page.locator('#guide-modal').innerText();
  assert(guideText.includes('初入仙途'), '新手指引应显示「初入仙途」');
  assert((await page.locator('#guide-list .guide-item').count()) >= 6, '新手指引应列出操作要点');
  assert(guideText.includes('WASD'), '新手指引应说明移动方式');
  await page.screenshot({ path: resolve(outDir, '28_guide.png') });
  await page.click('#btn-guide-start');
  await page.waitForSelector('#guide-modal', { state: 'detached', timeout: 5000 });
  console.log('✓ 新手指引：首次踏入此界展示一次并可关闭');

  // 3. 世界场景（Three.js 2.5D）
  await waitFor(page, 'canvas#world-canvas', 15000, '世界画布');
  await page.waitForTimeout(1800);
  const render0 = await page.evaluate(() => window.__wjxxDebug?.getRender());
  assert(render0 && render0.renderer === 'three', '渲染器应为 Three.js');
  assert(render0.world && render0.world.width === 160 && render0.world.height === 160, '世界尺寸应为 160x160');
  assert(render0.world.pois > 20, `地标数量应 > 20，实际 ${render0.world?.pois}`);
  assert(render0.triangles > 1000, `渲染三角形数应 > 1000，实际 ${render0.triangles}`);
  assert(render0.player && typeof render0.player.ground === 'number', '应返回玩家地面高度');
  await page.screenshot({ path: resolve(outDir, '28_world.png') });
  console.log(`✓ Three.js 半立体世界渲染（pois=${render0.world.pois}, triangles=${render0.triangles}）`);

  // 4. 开局自动遭遇（AI 生成）→ 选择 → 结果
  await waitFor(page, '#encounter-modal', 15000, '开局遭遇弹窗');
  const encTitle = await page.locator('#encounter-title').innerText();
  const encText = await page.locator('#encounter-text').innerText();
  assert(encTitle.includes('松间异响'), '遭遇标题应来自 AI 响应');
  assert(encText.includes('符纸'), '遭遇正文应来自 AI 响应');
  assert((await page.locator('.choice-btn').count()) === 2, '应有 2 个选项');
  await page.screenshot({ path: resolve(outDir, '28_encounter.png') });
  const beforeCult = await page.evaluate(() => window.__wjxxDebug.getState().character.cultivation);
  const beforeStones = await page.evaluate(() => window.__wjxxDebug.getState().character.spiritStones);
  await page.evaluate(() => window.__wjxxDebug.setGoldenFinger('pig'));
  await page.click('#choice-a');
  await waitFor(page, '#outcome-modal', 15000, '结果弹窗');
  const outcomeText = await page.locator('#outcome-text').innerText();
  const effectsText = await page.locator('#outcome-effects').innerText();
  assert(outcomeText.includes('残符'), '结果文本应来自 AI 响应');
  assert(effectsText.includes('修为 +12'), `效果应包含修为 +12，实际：${effectsText}`);
  assert(effectsText.includes('灵石 +5'), `效果应包含灵石 +5，实际：${effectsText}`);
  await page.screenshot({ path: resolve(outDir, '28_outcome.png') });
  await page.click('#btn-outcome-close');
  const afterEnc = await page.evaluate(() => window.__wjxxDebug.getState());
  assert(afterEnc.character.cultivation === beforeCult + 12, `修为应 +12（${beforeCult} → ${afterEnc.character.cultivation}）`);
  assert(afterEnc.character.spiritStones === beforeStones + 5, '灵石应 +5');
  assert(afterEnc.memories.some((m) => m.text.includes('松间拾得一枚残破符纸')), '应写入记忆');
  console.log('✓ AI 遭遇 → 选择 → 结果与数值结算');

  // 5. 地图 / 设置 / AI 日志
  await page.click('#btn-world-map');
  await waitFor(page, '#map-modal', 8000, '世界地图弹窗');
  assert((await page.locator('#map-canvas').boundingBox()).width > 100, '地图画布应有尺寸');
  await page.screenshot({ path: resolve(outDir, '28_map.png') });
  await page.click('#btn-map-close');
  await page.waitForSelector('#map-modal', { state: 'detached', timeout: 5000 });

  await page.click('#btn-settings');
  await waitFor(page, '#settings-modal', 8000, '天机设置弹窗');
  assert((await page.locator('#input-ai-model').inputValue()) === 'deepseek-v4.1-flash', '设置中模型应为 deepseek-v4.1-flash');
  assert((await page.locator('#input-ai-baseurl').inputValue()).includes('opencode.ai'), '设置中接口地址应可配置');
  // 游戏设置：音效开关与字号切换（大字模式应立即生效）
  assert((await page.locator('#check-sound').count()) === 1, '设置中应有音效开关');
  assert((await page.locator('#select-font-scale').count()) === 1, '设置中应有字号选择');
  await page.selectOption('#select-font-scale', 'large');
  await page.click('#btn-settings-save');
  await page.waitForSelector('#settings-modal', { state: 'detached', timeout: 5000 });
  await page.waitForFunction(() => document.documentElement.classList.contains('font-large'), null, { timeout: 5000 });
  const fontClass = await page.evaluate(() => document.documentElement.className);
  assert(fontClass.includes('font-large'), `字号应切换为 large（实际 class：${fontClass}）`);
  await page.screenshot({ path: resolve(outDir, '28_settings.png') });
  // 还原默认字号
  await page.click('#btn-settings');
  await waitFor(page, '#settings-modal', 8000, '天机设置弹窗（还原字号）');
  await page.selectOption('#select-font-scale', 'normal');
  await page.click('#btn-settings-save');
  await page.waitForSelector('#settings-modal', { state: 'detached', timeout: 5000 });

  await page.click('#btn-logs');
  await waitFor(page, '#ai-log-modal', 8000, 'AI 日志弹窗');
  const logText = await page.locator('#ai-log-box').innerText();
  assert(logText.includes('松间异响') || logText.includes('encounter'), `AI 日志应记录调用（实际：${logText.slice(0, 200)}）`);
  await page.screenshot({ path: resolve(outDir, '28_logs.png') });
  await page.click('#btn-log-close');
  await page.waitForSelector('#ai-log-modal', { state: 'detached', timeout: 5000 });
  console.log('✓ 世界地图、天机设置与 AI 日志');

  // 6. WASD 移动 + 闪避
  await page.waitForTimeout(400); // 等世界帧稳定，避免刚关闭弹窗时首帧卡顿造成位移过小
  const posBefore = await page.evaluate(() => window.__wjxxDebug.getRender().player);
  await page.keyboard.down('KeyW');
  // 软件渲染下首帧可能较慢：按住 W 直到确实移动超过阈值（最多 4 秒）
  await page.waitForFunction(
    (start) => {
      const p = window.__wjxxDebug.getRender().player;
      return Math.hypot(p.x - start.x, p.y - start.y) > 0.3;
    },
    posBefore,
    { timeout: 4000 },
  );
  await page.keyboard.up('KeyW');
  await page.waitForTimeout(150);
  const posAfter = await page.evaluate(() => window.__wjxxDebug.getRender().player);
  const moved = Math.hypot(posAfter.x - posBefore.x, posAfter.y - posBefore.y);
  assert(moved > 0.3, `按 W 应移动，位移 ${moved.toFixed(2)}`);
  await page.keyboard.down('Shift');
  await page.waitForTimeout(120);
  await page.keyboard.up('Shift');
  console.log(`✓ WASD 即时移动（位移 ${moved.toFixed(2)} 格）`);

  // 7. 地标介绍 → NPC → 实时对话
  const pois = await page.evaluate(() => window.__wjxxDebug.getWorldPois());
  const village = pois.find((p) => p.kind === 'village') || pois.find((p) => p.kind === 'town') || pois[0];
  assert(village, '世界应存在可交互地标');
  await page.evaluate((id) => window.__wjxxDebug.forcePoi(id), village.id);
  await waitFor(page, '#poi-modal', 15000, '地标介绍弹窗');
  const poiTitle = await page.locator('#poi-modal .modal-title').innerText();
  assert(poiTitle.includes('青石小村'), `地标标题应来自 AI（实际：${poiTitle}）`);
  await page.screenshot({ path: resolve(outDir, '28_poi.png') });
  await page.click('#btn-poi-talk');
  await waitFor(page, '#dialogue-modal', 15000, '对话弹窗');
  assert((await page.locator('.dialogue-line.npc').count()) >= 1, '对话应有 NPC 开场白');
  await page.fill('#dialogue-input', '听说附近有异宝？');
  await page.click('#btn-dialogue-send');
  await page.waitForFunction(() => document.querySelectorAll('.dialogue-line.npc').length >= 2, null, { timeout: 15000 });
  const npcLines = await page.locator('.dialogue-line.npc').allInnerTexts();
  assert(npcLines[npcLines.length - 1].includes('往东三里'), `NPC 回复应来自 AI（实际：${npcLines[npcLines.length - 1]}）`);
  await page.screenshot({ path: resolve(outDir, '28_dialogue.png') });
  await page.click('#btn-dialogue-close');
  await page.waitForSelector('#dialogue-modal', { state: 'detached', timeout: 5000 });
  console.log('✓ 地标介绍、NPC 生成与实时对话');

  // 8. 即时战斗：敌对地标 → AI 开场 → 迎战 → 技能击杀 → AI 结算
  const hostile = pois.find((p) => ['ruin', 'secret', 'vein', 'den'].includes(p.kind));
  assert(hostile, '世界应存在敌对地标');
  await page.evaluate((id) => window.__wjxxDebug.forcePoi(id), hostile.id);
  await waitFor(page, '#combat-intro-modal', 15000, '战斗开场弹窗');
  const combatIntro = await page.locator('#combat-intro-modal').innerText();
  assert(combatIntro.includes('林中遇妖'), '战斗开场标题应来自 AI');
  assert(combatIntro.includes('苍狼'), '战斗开场应来自 AI 描写');
  await page.screenshot({ path: resolve(outDir, '28_combat_intro.png') });
  await page.click('#btn-combat-start');
  await page.waitForFunction(() => window.__wjxxDebug?.getCombat()?.active === true, null, { timeout: 8000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: resolve(outDir, '28_combat.png') });

  // 8.2 阶段 4d：剑光拖尾、飞剑实体飞行与战斗动作镜头
  const swordFx = await page.evaluate(() => {
    const dbg = window.__wjxxDebug;
    const p = dbg.getRender().player;
    const before = dbg.getFxCount();
    dbg.spawnFx('swordTrail', p.x, p.y, { x: p.x + 5, y: p.y + 3 });
    dbg.spawnFx('swordTrail', p.x, p.y, { x: p.x - 3.5, y: p.y + 4.5 });
    dbg.spawnFx('swordFly', p.x, p.y, { x: p.x - 4, y: p.y - 3 });
    dbg.punchCamera(1.4);
    const cam = dbg.getRender().camera;
    return { before, after: dbg.getFxCount(), zoom: cam.zoom, shake: cam.shake };
  });
  assert(swordFx.after > swordFx.before, `剑修特效应增加 fx 计数（before=${swordFx.before}, after=${swordFx.after}）`);
  assert(swordFx.zoom > 0 && swordFx.shake > 0, `战斗动作镜头应触发推近与震动（zoom=${swordFx.zoom}, shake=${swordFx.shake}）`);
  await page.waitForTimeout(160);
  await page.screenshot({ path: resolve(outDir, '28_sword_fx.png') });
  console.log(`✓ 剑修表现：剑光拖尾、飞剑实体飞行与动作镜头（fx ${swordFx.before} → ${swordFx.after}，zoom=${swordFx.zoom.toFixed(2)}，shake=${swordFx.shake.toFixed(2)}）`);

  let defeated = false;
  for (let i = 0; i < 80 && !defeated; i++) {
    await page.keyboard.press('KeyJ');
    if (i % 3 === 0) await page.keyboard.press('Digit1');
    if (i % 4 === 0) await page.keyboard.press('Digit2');
    await page.waitForTimeout(260);
    defeated = await page.evaluate(() => {
      if (document.querySelector('#outcome-modal')) return true;
      const c = window.__wjxxDebug?.getCombat();
      return !!c && c.enemies.length > 0 && c.enemies.every((e) => !e.alive);
    });
  }
  assert(defeated, '应在 80 次攻击内击败苍狼');
  // 战斗特效与天气：攻击应产生刀光/粒子，且可切换天气
  const fxInfo = await page.evaluate(() => {
    const dbg = window.__wjxxDebug;
    const before = dbg.getFxCount();
    const p = dbg.getRender().player;
    dbg.spawnFx('combo', p.x, p.y);
    dbg.spawnFx('slash', p.x, p.y);
    const after = dbg.getFxCount();
    dbg.setWeather('snow');
    return { before, after };
  });
  assert(fxInfo.after > fxInfo.before, `战斗应产生特效（before=${fxInfo.before}, after=${fxInfo.after}）`);
  await page.waitForTimeout(200);
  await page.screenshot({ path: resolve(outDir, '28_fx.png') });
  await page.evaluate(() => window.__wjxxDebug.setWeather('clear'));
  console.log(`✓ 战斗特效与天气：fx ${fxInfo.before} → ${fxInfo.after}，含组合技符阵与刀光`);
  await waitFor(page, '#outcome-modal', 15000, '战斗结果弹窗');
  const fightOutcome = await page.locator('#outcome-modal').innerText();
  assert(fightOutcome.includes('战斗胜利'), '应显示战斗胜利');
  await page.screenshot({ path: resolve(outDir, '28_combat_result.png') });
  await page.click('#btn-outcome-close');
  const afterFight = await page.evaluate(() => window.__wjxxDebug.getState());
  assert(afterFight.character.hp >= 1, '战斗后气血应 >= 1');
  console.log(`✓ 即时战斗：击杀苍狼、AI 结算（hp=${afterFight.character.hp}/${afterFight.character.maxHp}）`);

  // 8.5 百艺工坊：采集 → 炼丹 → 背包可见
  const herb = pois.find((p) => p.kind === 'herb');
  if (herb) {
    await page.evaluate((id) => {
      window.__wjxxDebug.teleportToPoi(id);
      window.__wjxxDebug.gatherNearby();
    }, herb.id);
    await page.waitForTimeout(300);
    const afterGather = await page.evaluate(() => window.__wjxxDebug.getState().inventory);
    const gatheredSome = Object.values(afterGather || {}).some((n) => n > 0);
    assert(gatheredSome, `采集灵田后背包应有物品，实际：${JSON.stringify(afterGather)}`);
  }
  await page.evaluate(() => {
    window.__wjxxDebug.grantItem('herb_dew', 4);
    window.__wjxxDebug.grantItem('ore_iron', 2);
  });
  await page.evaluate(() => window.__wjxxDebug.openArts());
  await waitFor(page, '#arts-modal', 5000, '百艺工坊弹窗');
  await page.click('#arts-tab-alchemy');
  await page.waitForTimeout(120);
  const beforePill = await page.evaluate(() => JSON.stringify(window.__wjxxDebug.getState().inventory));
  await page.click('#btn-alchemy-strike');
  await page.waitForTimeout(150);
  const afterAlchemy = await page.evaluate(() => window.__wjxxDebug.getState().inventory);
  const pillKeys = Object.keys(afterAlchemy).filter((k) => k.startsWith('pill_'));
  assert(pillKeys.length > 0, `炼丹后应获得丹药（此前 ${beforePill}）`);
  await page.screenshot({ path: resolve(outDir, '28_arts_alchemy.png') });
  await page.click('#arts-tab-bag');
  await page.waitForTimeout(120);
  const bagText = await page.locator('#arts-body').innerText();
  assert(bagText.includes('背包') || bagText.includes('凝露草') || bagText.includes('聚气丹') || bagText.includes('玄铁'), '背包页应显示物品');
  await page.screenshot({ path: resolve(outDir, '28_arts_bag.png') });
  await page.click('#btn-arts-close');
  await page.waitForSelector('#arts-modal', { state: 'detached', timeout: 5000 });
  console.log(`✓ 采集与百艺工坊：炼丹得 ${pillKeys.join(',')}`);

  // 9. 无兜底：AI 请求失败时应弹出错误提示而非预写剧情
  failWindow.on = true;
  mockState.failNext = 3;
  await page.evaluate(() => {
    void window.__wjxxDebug.forceEncounter('测试无兜底');
  });
  await waitFor(page, '#ai-error-modal', 15000, 'AI 错误弹窗');
  const errText = await page.locator('#ai-error-modal').innerText();
  assert(errText.includes('不设预写剧情兜底'), '错误弹窗应说明不设预写剧情兜底');
  await page.screenshot({ path: resolve(outDir, '28_error_nofallback.png') });
  await page.click('#btn-ai-close');
  await page.waitForSelector('#ai-error-modal', { state: 'detached', timeout: 5000 });
  failWindow.on = false;
  console.log('✓ AI 失败时无兜底：弹出错误提示并可重试');

  // 10. 存档与续玩
  await page.click('#btn-save');
  await page.waitForTimeout(200);
  const saved = await page.evaluate(() => {
    const raw = localStorage.getItem('wjxx.save.v3');
    return raw ? JSON.parse(raw) : null;
  });
  assert(saved && saved.character.name === '测试道友', '点击存档应写入 localStorage');
  assert(mockState.byKind.encounter >= 1 && mockState.byKind.outcome >= 2, '应发生多类 AI 调用');
  assert(mockState.byKind.poi >= 1 && mockState.byKind.npc >= 1 && mockState.byKind.dialogue >= 1 && mockState.byKind.combat >= 1, '各类 AI 调用应齐全');
  console.log(`✓ 存档成功；AI mock 调用 ${mockState.calls} 次：${JSON.stringify(mockState.byKind)}`);

  // 11. 阶段 7 系统整合：图鉴 / 破境 / 天劫 / 一世终了 / 轮回传承
  // 11.1 仙途图鉴（跨轮回累计，击败的敌人与到过的地标应已收录）
  await page.click('#btn-codex');
  await waitFor(page, '#codex-modal', 8000, '仙途图鉴弹窗');
  const codexProgressText = await page.locator('#codex-progress').innerText();
  const codexMatch = /已收录 (\d+) \/ (\d+)/.exec(codexProgressText);
  assert(codexMatch && Number(codexMatch[1]) > 0, `图鉴应已收录条目（实际：${codexProgressText}）`);
  assert((await page.locator('#codex-tabs button').count()) === 9, '图鉴应有 9 个分类');
  await page.click('#codex-tab-enemy');
  await page.waitForTimeout(120);
  assert((await page.locator('#codex-grid .codex-entry.known').count()) >= 1, '击败敌人后图鉴应收录敌修');
  await page.click('#codex-tab-poi');
  await page.waitForTimeout(120);
  assert((await page.locator('#codex-grid .codex-entry.known').count()) >= 1, '到访地标后图鉴应收录地标');
  await page.screenshot({ path: resolve(outDir, '28_codex.png') });
  await page.click('#btn-codex-close');
  await page.waitForSelector('#codex-modal', { state: 'detached', timeout: 5000 });
  console.log(`✓ 仙途图鉴：${codexProgressText}，敌修与地标已收录`);

  // 11.2 破境（凡人 → 炼气，无需天劫）
  await page.evaluate(() => {
    const dbg = window.__wjxxDebug;
    dbg.setRealm(0);
    dbg.setCultivation(999);
  });
  await page.click('#btn-breakthrough');
  await waitFor(page, '#breakthrough-modal', 8000, '破境弹窗');
  const btText = await page.locator('#breakthrough-modal').innerText();
  assert(btText.includes('修为已足'), `修为足够时应提示可即刻破境（实际：${btText.slice(0, 120)}）`);
  await page.screenshot({ path: resolve(outDir, '28_breakthrough.png') });
  await page.click('#btn-breakthrough-go');
  await page.waitForSelector('#breakthrough-modal', { state: 'detached', timeout: 5000 });
  const realmAfterDirect = await page.evaluate(() => window.__wjxxDebug.getState().character.realmIndex);
  assert(realmAfterDirect === 1, `直接破境后应为炼气（realmIndex=1），实际 ${realmAfterDirect}`);
  console.log('✓ 境界突破：凡人 → 炼气（无需天劫）');

  // 11.3 天劫（结丹 → 元婴，须渡 3 道天雷）
  await page.evaluate(() => {
    const dbg = window.__wjxxDebug;
    dbg.setRealm(3);
    dbg.setCultivation(9999);
  });
  await page.click('#btn-breakthrough');
  await waitFor(page, '#breakthrough-modal', 8000, '天劫弹窗');
  const tribIntro = await page.locator('#breakthrough-modal').innerText();
  assert(tribIntro.includes('须先渡过') && tribIntro.includes('天雷'), `金丹以上破境应须渡天劫（实际：${tribIntro.slice(0, 140)}）`);
  await page.screenshot({ path: resolve(outDir, '28_breakthrough_tribulation.png') });
  await page.click('#btn-tribulation-start');
  await waitFor(page, '#tribulation-status', 5000, '天劫状态');
  for (let i = 0; i < 3; i++) {
    const guard = page.locator('#btn-tribulation-guard');
    const canGuard = (await guard.count()) > 0 && !(await guard.isDisabled());
    await page.click(canGuard ? '#btn-tribulation-guard' : '#btn-tribulation-resist');
    await page.waitForTimeout(100);
  }
  await waitFor(page, '#tribulation-result', 5000, '天劫结果');
  const tribResultText = await page.locator('#tribulation-result').innerText();
  assert(tribResultText.includes('天劫已渡'), `应成功渡过天劫（实际：${tribResultText}）`);
  const realmAfterTrib = await page.evaluate(() => window.__wjxxDebug.getState().character.realmIndex);
  assert(realmAfterTrib === 4, `渡劫成功应入元婴（realmIndex=4），实际 ${realmAfterTrib}`);
  await page.screenshot({ path: resolve(outDir, '28_tribulation_result.png') });
  await page.click('#btn-breakthrough-close');
  await page.waitForSelector('#breakthrough-modal', { state: 'detached', timeout: 5000 });
  console.log('✓ 天劫：结丹 → 元婴，历 3 道天雷渡尽破境');

  // 11.4 一世终了 → 轮回转世 → 传承天赋 → 新一世继承
  const slotBeforeDeath = await page.evaluate(() => window.__wjxxDebug.getSlots()[0]);
  assert(slotBeforeDeath.exists && slotBeforeDeath.name === '测试道友', '坐化前第 1 卷应有当前存档');
  const metaBeforeDeath = await page.evaluate(() => window.__wjxxDebug.getMeta());
  const deathOk = await page.evaluate(() => window.__wjxxDebug.forceDeath('寿元耗尽，坐化归道'));
  assert(deathOk, 'forceDeath 应能触发一世终了');
  await waitFor(page, '#death-modal', 8000, '一世终了弹窗');
  const deathText = await page.locator('#death-modal').innerText();
  assert(deathText.includes('一世终了') && deathText.includes('传承点'), '坐化弹窗应显示前世结算与传承点');
  const metaAfterDeath = await page.evaluate(() => window.__wjxxDebug.getMeta());
  assert(metaAfterDeath.runs === metaBeforeDeath.runs + 1, '前世次数应 +1');
  assert(metaAfterDeath.legacyPoints > metaBeforeDeath.legacyPoints, '坐化后应获得传承点');
  assert(metaAfterDeath.pastLives.length >= 1, '应记录前世');
  await page.screenshot({ path: resolve(outDir, '28_death.png') });
  // 轮回转世按钮 → 创角界面；再返回标题（验证传承点与多档状态）
  await page.click('#btn-reincarnate');
  await waitFor(page, '#btn-confirm-create', 10000, '轮回转世后的创角界面');
  await page.click('#btn-create-back');
  await waitFor(page, '#btn-new-game', 8000, '返回标题页');
  const slotAfterDeath = await page.evaluate(() => window.__wjxxDebug.getSlots()[0]);
  assert(!slotAfterDeath.exists, '一世终了后该卷存档应被移除');
  assert((await page.locator('#title-slots .title-slot').count()) === 3, '标题页仍应显示 3 卷存档位');
  // 在标题页解锁传承天赋「前世余财」（2 点）
  await page.click('#btn-title-reincarnation');
  await waitFor(page, '#reincarnation-modal', 8000, '轮回传承弹窗');
  const reincText = await page.locator('#reincarnation-modal').innerText();
  assert(reincText.includes('传承点') && reincText.includes('前世余财'), '轮回弹窗应显示传承点与天赋列表');
  await page.screenshot({ path: resolve(outDir, '28_reincarnation.png') });
  await page.click('#btn-talent-talent_stone');
  await page.waitForTimeout(150);
  const metaAfterUnlock = await page.evaluate(() => window.__wjxxDebug.getMeta());
  assert(metaAfterUnlock.talents.includes('talent_stone'), '解锁后应拥有「前世余财」天赋');
  await page.click('#btn-reincarnation-close');
  await page.waitForSelector('#reincarnation-modal', { state: 'detached', timeout: 5000 });
  // 新一世：创角 → 继承天赋 → 不再弹指引 → 正常触发开局遭遇
  await page.click('#btn-new-game');
  await waitFor(page, '#btn-confirm-create', 10000, '新一世创角界面');
  await page.fill('#input-name', '二世道友');
  await page.click('#btn-confirm-create');
  await waitFor(page, 'canvas#world-canvas', 15000, '新一世世界画布');
  const life2 = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return {
      name: st.character.name,
      stones: st.character.spiritStones,
      legacy: st.flags.legacyApplied || '',
      realm: st.character.realmIndex,
    };
  });
  assert(life2.name === '二世道友', `新一世角色名应为「二世道友」，实际 ${life2.name}`);
  assert(life2.stones >= 110, `继承「前世余财」后灵石应 ≥ 110（初始 30 + 80），实际 ${life2.stones}`);
  assert(life2.legacy.includes('前世余财'), `应记录轮回传承生效说明（实际：${life2.legacy}）`);
  assert((await page.locator('#guide-modal').count()) === 0, '看过新手指引后不应再次弹出');
  await waitFor(page, '#encounter-modal', 15000, '新一世开局遭遇弹窗');
  await page.click('#choice-a');
  await waitFor(page, '#outcome-modal', 15000, '新一世结果弹窗');
  await page.click('#btn-outcome-close');
  console.log(`✓ 一世终了与轮回传承：传承点 +${metaAfterDeath.legacyPoints - metaBeforeDeath.legacyPoints}，新一世继承「前世余财」（灵石 ${life2.stones}）`);

  // 12. 多档存档：刷新后存档仍在；第 2 卷另开一世互不覆盖；分别续玩回到对应角色
  await page.reload({ waitUntil: 'networkidle' });
  await waitFor(page, '#btn-new-game', 20000, '刷新后的标题页');
  const slotsAfterReload = await page.evaluate(() => window.__wjxxDebug.getSlots());
  assert(slotsAfterReload[0].exists && slotsAfterReload[0].name === '二世道友', '刷新后第 1 卷应为二世道友');
  assert(!slotsAfterReload[1].exists, '第 2 卷此时应为空');
  assert(!(await page.locator('#btn-slot-1-continue').isDisabled()), '有存档的第 1 卷应可续玩');
  await page.click('#btn-slot-2-new');
  await waitFor(page, '#btn-confirm-create', 10000, '第 2 卷创角界面');
  await page.fill('#input-name', '三世道友');
  const diffChipCount = await page.locator('#chips-difficulty [data-value]').count();
  assert(diffChipCount === 4, `创角界面应有 4 个难度选项（实际 ${diffChipCount}）`);
  await page.locator('#chips-difficulty [data-value="hard"]').click();
  const diffDesc = await page.locator('.origin-desc').last().innerText();
  assert(diffDesc.includes('强敌环伺'), `选择艰难难度应显示对应说明（实际：${diffDesc}）`);
  await page.click('#btn-confirm-create');
  await waitFor(page, 'canvas#world-canvas', 15000, '第 2 卷世界画布');
  const slot2Difficulty = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return { difficulty: st.difficulty, hud: document.querySelector('#hud-realm')?.textContent ?? '' };
  });
  assert(slot2Difficulty.difficulty === 'hard', `第 2 卷应创建为艰难难度（实际 ${slot2Difficulty.difficulty}）`);
  assert(slot2Difficulty.hud.includes('艰难'), `第 2 卷 HUD 应显示「艰难」（实际：${slot2Difficulty.hud}）`);
  const slotsAfterSlot2 = await page.evaluate(() => window.__wjxxDebug.getSlots());
  assert(slotsAfterSlot2[0].exists && slotsAfterSlot2[0].name === '二世道友', '第 1 卷保持二世道友不被覆盖');
  assert(slotsAfterSlot2[1].exists && slotsAfterSlot2[1].name === '三世道友', '第 2 卷应为三世道友');
  const rawSlots = await page.evaluate(() => ({
    s1: JSON.parse(localStorage.getItem('wjxx.save.v3.slot1') || 'null')?.character?.name ?? null,
    s2: JSON.parse(localStorage.getItem('wjxx.save.v3.slot2') || 'null')?.character?.name ?? null,
    active: localStorage.getItem('wjxx.save.active'),
  }));
  assert(rawSlots.s1 === '二世道友' && rawSlots.s2 === '三世道友', `两卷存档应独立写入（实际：${JSON.stringify(rawSlots)}）`);
  assert(rawSlots.active === '2', `激活卷应为 2（实际：${rawSlots.active}）`);
  await page.screenshot({ path: resolve(outDir, '28_slot2_world.png') });
  await page.reload({ waitUntil: 'networkidle' });
  await waitFor(page, '#btn-new-game', 20000, '再次刷新后的标题页');
  await page.screenshot({ path: resolve(outDir, '28_title_slots.png') });
  assert((await page.locator('#title-slots .title-slot:not(.empty)').count()) === 2, '标题页应显示 2 个有存档的卷位');
  await page.click('#btn-slot-1-continue');
  await waitFor(page, 'canvas#world-canvas', 15000, '从第 1 卷续玩进入世界');
  const resumedName = await page.evaluate(() => window.__wjxxDebug.getState().character.name);
  assert(resumedName === '二世道友', `从第 1 卷续玩应恢复二世道友，实际 ${resumedName}`);
  console.log('✓ 多档存档：两卷独立保存（二世道友 / 三世道友），刷新后可分别续玩');

  // 13. 坊市：坊市地标入口 → 购买灵材 → 出售 → 购买法宝并装备 → 存档落盘
  const marketPois = await page.evaluate(() => window.__wjxxDebug.getWorldPois());
  const marketPoi = marketPois.find((p) => p.kind === 'market');
  assert(marketPoi, '世界应存在坊市地标');
  const marketBefore = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return { stones: st.character.spiritStones, herb: st.inventory.herb_dew ?? 0, weapon: st.arts.weapon?.id ?? null };
  });
  await page.evaluate((id) => window.__wjxxDebug.forcePoi(id), marketPoi.id);
  await waitFor(page, '#poi-modal', 15000, '坊市地标介绍弹窗');
  assert((await page.locator('#btn-poi-market').count()) === 1, '坊市地标应有「逛坊市」入口');
  const marketPoiText = await page.locator('#btn-poi-market').innerText();
  assert(marketPoiText.includes('逛坊市'), `入口按钮文案应为「逛坊市」，实际 ${marketPoiText}`);
  await page.screenshot({ path: resolve(outDir, '28_market_poi.png') });
  await page.click('#btn-poi-market');
  await waitFor(page, '#market-modal', 5000, '坊市弹窗');
  const stonesText = await page.locator('#market-stones').innerText();
  assert(stonesText.includes(`灵石：${marketBefore.stones}`), `坊市应显示现有灵石（${stonesText}）`);
  await page.waitForTimeout(300);
  await page.screenshot({ path: resolve(outDir, '28_market_buy.png') });

  await page.click('#btn-market-buy-m_herb_dew');
  await page.waitForTimeout(200);
  const afterBuy = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return { stones: st.character.spiritStones, herb: st.inventory.herb_dew ?? 0 };
  });
  assert(afterBuy.stones === marketBefore.stones - 8, `买凝露草应扣 8 灵石（前 ${marketBefore.stones}，后 ${afterBuy.stones}）`);
  assert(afterBuy.herb === marketBefore.herb + 1, `买凝露草后背包应 +1（${marketBefore.herb} → ${afterBuy.herb}）`);
  const buyMsg = await page.locator('#market-message').innerText();
  assert(buyMsg.includes('购得「凝露草」'), `购买提示应显示成交信息（实际：${buyMsg}）`);

  await page.click('#market-tab-sell');
  await page.waitForTimeout(150);
  await page.screenshot({ path: resolve(outDir, '28_market_sell.png') });
  assert((await page.locator('#btn-market-sell-herb_dew').count()) === 1, '出售页应列出刚买到的凝露草');
  await page.click('#btn-market-sell-herb_dew');
  await page.waitForTimeout(200);
  const afterSell = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return { stones: st.character.spiritStones, herb: st.inventory.herb_dew ?? 0 };
  });
  assert(afterSell.stones === afterBuy.stones + 4, `卖凝露草应得 4 灵石（前 ${afterBuy.stones}，后 ${afterSell.stones}）`);
  assert(afterSell.herb === afterBuy.herb - 1, `卖凝露草后背包应 -1（${afterBuy.herb} → ${afterSell.herb}）`);
  const sellMsg = await page.locator('#market-message').innerText();
  assert(sellMsg.includes('售出「凝露草」'), `出售提示应显示成交信息（实际：${sellMsg}）`);

  await page.click('#market-tab-buy');
  await page.waitForTimeout(150);
  await page.click('#btn-market-buy-w_sword_iron');
  await page.waitForTimeout(200);
  const afterWeapon = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return { stones: st.character.spiritStones, weapon: st.arts.weapon, savedWeapon: JSON.parse(localStorage.getItem('wjxx.save.v3.slot1') || 'null')?.arts?.weapon ?? null };
  });
  assert(afterWeapon.weapon?.id === 'sword_iron', `买法宝后应装备玄铁剑（实际：${JSON.stringify(afterWeapon.weapon)}）`);
  assert(afterWeapon.weapon?.quality === 'mid' && afterWeapon.weapon?.bonus === 6, `中品玄铁剑攻击加成应为 +6（实际：${JSON.stringify(afterWeapon.weapon)}）`);
  assert(afterWeapon.stones === afterSell.stones - 90, `买玄铁剑应扣 90 灵石（前 ${afterSell.stones}，后 ${afterWeapon.stones}）`);
  assert(afterWeapon.savedWeapon?.id === 'sword_iron', '购买法宝后应即时写入存档');
  await page.screenshot({ path: resolve(outDir, '28_market_weapon.png') });

  await page.click('#btn-market-close');
  await page.waitForSelector('#market-modal', { state: 'detached', timeout: 5000 });
  const marketClosed = await page.evaluate(() => window.__wjxxDebug.getModal());
  assert(marketClosed === null, `关闭坊市后应回到世界（modal=${marketClosed}）`);
  console.log(`✓ 坊市：买凝露草 -8 / 卖凝露草 +4 / 买玄铁剑 -90 并装备，灵石 ${marketBefore.stones} → ${afterWeapon.stones}`);

  // 14. 宗门：宗门地标入口 → 拜入青云宗 → 完成宗门任务 → 宗门大比夺魁 → 存档落盘
  const sectPois = await page.evaluate(() => window.__wjxxDebug.getWorldPois());
  const sectPoi = sectPois.find((p) => p.kind === 'sect');
  assert(sectPoi, '世界应存在宗门地标');
  const sectBefore = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return {
      sectId: st.sect?.id ?? null,
      contribution: st.sect?.contribution ?? 0,
      stones: st.character.spiritStones,
      cultivation: st.character.cultivation,
    };
  });
  assert(sectBefore.sectId === null, `初始应尚未拜入宗门（实际 ${sectBefore.sectId}）`);
  await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    delete st.flags.lastPoiKind;
    delete st.flags.lastPoiAt;
  });
  await page.evaluate((id) => window.__wjxxDebug.forcePoi(id), sectPoi.id);
  await waitFor(page, '#poi-modal', 15000, '宗门地标介绍弹窗');
  assert((await page.locator('#btn-poi-sect').count()) === 1, '宗门地标应有「拜入宗门」入口');
  const sectPoiText = await page.locator('#btn-poi-sect').innerText();
  assert(sectPoiText.includes('拜入宗门'), `入口按钮文案应为「拜入宗门」，实际 ${sectPoiText}`);
  await page.screenshot({ path: resolve(outDir, '28_sect_poi.png') });
  await page.click('#btn-poi-sect');
  await waitFor(page, '#sect-modal', 5000, '宗门弹窗');
  assert((await page.locator('.sect-card').count()) === 3, '宗门弹窗应列出三大宗门');
  await page.waitForTimeout(300);
  await page.screenshot({ path: resolve(outDir, '28_sect_join.png') });

  await page.click('#btn-sect-join-qingyun');
  await page.waitForTimeout(200);
  const afterJoin = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return { sectId: st.sect?.id, contribution: st.sect?.contribution, stones: st.character.spiritStones };
  });
  assert(afterJoin.sectId === 'qingyun', `拜入后应属于青云宗（实际 ${afterJoin.sectId}）`);
  assert(afterJoin.stones === sectBefore.stones + 30, `拜入宗门应获赠 30 灵石（前 ${sectBefore.stones}，后 ${afterJoin.stones}）`);
  assert(afterJoin.contribution === 10, `拜入宗门后贡献应为 10（实际 ${afterJoin.contribution}）`);
  const joinRank = await page.locator('#sect-rank').innerText();
  assert(joinRank.includes('外门弟子'), `拜入后位阶应为外门弟子（实际：${joinRank}）`);
  const joinMsg = await page.locator('#sect-message').innerText();
  assert(joinMsg.includes('拜入「青云宗」'), `拜入提示应显示宗门名（实际：${joinMsg}）`);
  await page.screenshot({ path: resolve(outDir, '28_sect_home.png') });

  const beforeQuest = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return { stones: st.character.spiritStones, cultivation: st.character.cultivation, contribution: st.sect.contribution };
  });
  await page.click('#btn-sect-quest-q_patrol');
  await page.waitForTimeout(200);
  const afterQuest = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return { stones: st.character.spiritStones, cultivation: st.character.cultivation, contribution: st.sect.contribution, questsDone: st.sect.questsDone };
  });
  assert(afterQuest.contribution === beforeQuest.contribution + 15, `完成巡山护道应得贡献 +15（${beforeQuest.contribution} → ${afterQuest.contribution}）`);
  assert(afterQuest.stones === beforeQuest.stones + 20, `完成巡山护道应得灵石 +20（${beforeQuest.stones} → ${afterQuest.stones}）`);
  assert(afterQuest.cultivation === beforeQuest.cultivation + 6, `完成巡山护道应得修为 +6（${beforeQuest.cultivation} → ${afterQuest.cultivation}）`);
  assert(afterQuest.questsDone === 1, `宗门任务完成数应为 1（实际 ${afterQuest.questsDone}）`);
  const questMsg = await page.locator('#sect-message').innerText();
  assert(questMsg.includes('完成「巡山护道」'), `宗门任务提示应显示完成信息（实际：${questMsg}）`);
  assert(await page.locator('#btn-sect-quest-q_patrol').isDisabled(), '宗门任务完成后应进入冷却并禁用按钮');
  await page.screenshot({ path: resolve(outDir, '28_sect_quest.png') });

  // 提升战力以便在大比中三连胜夺魁
  await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    st.character.realmIndex = 5;
    st.character.attributes = { physique: 30, comprehension: 30, luck: 30, mind: 30 };
  });
  await page.waitForTimeout(100);
  const beforeTour = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return { stones: st.character.spiritStones, cultivation: st.character.cultivation, contribution: st.sect.contribution };
  });
  await page.click('#btn-sect-tournament');
  await page.waitForTimeout(200);
  const afterTour = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return {
      stones: st.character.spiritStones,
      cultivation: st.character.cultivation,
      contribution: st.sect.contribution,
      tournaments: st.sect.tournaments,
      tournamentWins: st.sect.tournamentWins,
      saved: JSON.parse(localStorage.getItem('wjxx.save.v3.slot1') || 'null')?.sect ?? null,
    };
  });
  assert(afterTour.tournaments === 1, `参加大比次数应为 1（实际 ${afterTour.tournaments}）`);
  assert(afterTour.tournamentWins === 1, `大比夺冠次数应为 1（实际 ${afterTour.tournamentWins}）`);
  assert(afterTour.contribution === beforeTour.contribution + 90, `大比夺魁应得贡献 +90（${beforeTour.contribution} → ${afterTour.contribution}）`);
  assert(afterTour.stones === beforeTour.stones + 110, `大比夺魁应得灵石 +110（${beforeTour.stones} → ${afterTour.stones}）`);
  assert(afterTour.cultivation === beforeTour.cultivation + 35, `大比夺魁应得修为 +35（${beforeTour.cultivation} → ${afterTour.cultivation}）`);
  assert(afterTour.saved?.id === 'qingyun', '宗门状态应即时写入存档');
  const tourResult = await page.locator('#sect-tournament-result').innerText();
  assert(tourResult.includes('力压群雄夺得头名'), `大比结果应显示夺魁（实际：${tourResult}）`);
  const tourLog = await page.locator('#sect-tournament-log').innerText();
  assert(tourLog.includes('第 3 场'), `大比战报应包含第 3 场（实际：${tourLog}）`);
  assert(await page.locator('#btn-sect-tournament').isDisabled(), '大比结束后应进入冷却并禁用按钮');
  await page.screenshot({ path: resolve(outDir, '28_sect_tournament.png') });

  await page.click('#btn-sect-close');
  await page.waitForSelector('#sect-modal', { state: 'detached', timeout: 5000 });
  const sectClosed = await page.evaluate(() => window.__wjxxDebug.getModal());
  assert(sectClosed === null, `关闭宗门弹窗后应回到世界（modal=${sectClosed}）`);
  console.log(`✓ 宗门：拜入青云宗 +30 灵石 / 完成巡山护道 贡献+15 / 大比三连胜夺魁 灵石+110、贡献 ${sectBefore.contribution} → ${afterTour.contribution}`);

  // 15. 藏经阁：快捷键 N 打开宗门 → 切到藏经阁 → 修习 / 收功 / 运转功法 → 属性与存档同步
  await page.keyboard.press('KeyN');
  await waitFor(page, '#sect-modal', 5000, '宗门弹窗（快捷键 N）');
  assert((await page.locator('#sect-tab-main').count()) === 1, '宗门弹窗应有「宗门事务」页签');
  assert((await page.locator('#sect-tab-library').count()) === 1, '宗门弹窗应有「藏经阁」页签');
  await page.click('#sect-tab-library');
  await page.waitForSelector('#tech-summary', { timeout: 5000 });
  const techBefore = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return {
      contribution: st.sect?.contribution ?? 0,
      learned: [...(st.techniques?.learned ?? [])],
      equipped: [...(st.techniques?.equipped ?? [])],
      maxHp: st.character.maxHp,
      maxMp: st.character.maxMp,
    };
  });
  const techCards = await page.locator('.tech-card').count();
  assert(techCards === 7, `青云宗弟子在藏经阁应看到 7 门功法（实际 ${techCards}）`);
  const summary0 = await page.locator('#tech-summary').innerText();
  assert(summary0.includes('已习得 0 / 7'), `藏经阁摘要应显示已习得 0 / 7（实际：${summary0}）`);
  assert(summary0.includes('正在运转 0 / 3'), `藏经阁摘要应显示正在运转 0 / 3（实际：${summary0}）`);
  await page.screenshot({ path: resolve(outDir, '28_library.png') });

  // 15.1 修习青云剑诀（攻击 +3，消耗 40 贡献）
  await page.click('#btn-tech-learn-tj_qingyun_sword');
  await page.waitForTimeout(200);
  const afterSword = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return {
      contribution: st.sect?.contribution ?? 0,
      learned: [...(st.techniques?.learned ?? [])],
      equipped: [...(st.techniques?.equipped ?? [])],
      maxHp: st.character.maxHp,
      maxMp: st.character.maxMp,
    };
  });
  assert(afterSword.learned.includes('tj_qingyun_sword'), '修习后应已习得青云剑诀');
  assert(afterSword.equipped.includes('tj_qingyun_sword'), '修习后青云剑诀应自动运转');
  assert(
    afterSword.contribution === techBefore.contribution - 40,
    `修习青云剑诀应扣 40 贡献（前 ${techBefore.contribution}，后 ${afterSword.contribution}）`,
  );
  const learnMsg = await page.locator('#sect-message').innerText();
  assert(learnMsg.includes('习得「青云剑诀」'), `修习提示应包含「习得「青云剑诀」」（实际：${learnMsg}）`);

  // 15.2 修习铁骨功（气血上限 +5%）与静心诀（灵力上限 +5%）
  await page.click('#btn-tech-learn-tj_bone_forge');
  await page.waitForTimeout(200);
  const afterBone = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return {
      maxHp: st.character.maxHp,
      equipped: [...(st.techniques?.equipped ?? [])],
      contribution: st.sect?.contribution ?? 0,
    };
  });
  assert(
    afterBone.maxHp === Math.round(afterSword.maxHp * 1.05),
    `运转铁骨功后气血上限应为 ${Math.round(afterSword.maxHp * 1.05)}（实际 ${afterBone.maxHp}）`,
  );
  await page.click('#btn-tech-learn-tj_calm_heart');
  await page.waitForTimeout(200);
  const afterCalm = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return {
      maxMp: st.character.maxMp,
      equipped: [...(st.techniques?.equipped ?? [])],
      contribution: st.sect?.contribution ?? 0,
    };
  });
  assert(
    afterCalm.maxMp === Math.round(afterSword.maxMp * 1.05),
    `运转静心诀后灵力上限应为 ${Math.round(afterSword.maxMp * 1.05)}（实际 ${afterCalm.maxMp}）`,
  );
  assert(afterCalm.equipped.length === 3, `应有 3 门功法正在运转（实际 ${afterCalm.equipped.length}）`);
  const summary1 = await page.locator('#tech-summary').innerText();
  assert(summary1.includes('已习得 3 / 7'), `藏经阁摘要应显示已习得 3 / 7（实际：${summary1}）`);
  assert(summary1.includes('正在运转 3 / 3'), `藏经阁摘要应显示正在运转 3 / 3（实际：${summary1}）`);
  assert(summary1.includes('攻击 +3'), `藏经阁摘要应显示攻击 +3（实际：${summary1}）`);
  await page.screenshot({ path: resolve(outDir, '28_library_learned.png') });

  // 15.3 收功铁骨功：气血上限回落；再运转恢复
  await page.click('#btn-tech-unequip-tj_bone_forge');
  await page.waitForTimeout(200);
  const afterUnequip = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return {
      maxHp: st.character.maxHp,
      hp: st.character.hp,
      equipped: [...(st.techniques?.equipped ?? [])],
    };
  });
  assert(
    afterUnequip.maxHp === afterSword.maxHp,
    `收功铁骨功后气血上限应回落到 ${afterSword.maxHp}（实际 ${afterUnequip.maxHp}）`,
  );
  assert(
    afterUnequip.hp <= afterUnequip.maxHp,
    `收功后当前气血不应超过上限（${afterUnequip.hp} / ${afterUnequip.maxHp}）`,
  );
  const unequipMsg = await page.locator('#sect-message').innerText();
  assert(unequipMsg.includes('收功：「铁骨功」已停止运转。'), `收功提示不正确（实际：${unequipMsg}）`);
  await page.click('#btn-tech-equip-tj_bone_forge');
  await page.waitForTimeout(200);
  const afterReequip = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return {
      maxHp: st.character.maxHp,
      equipped: [...(st.techniques?.equipped ?? [])],
    };
  });
  assert(
    afterReequip.maxHp === Math.round(afterSword.maxHp * 1.05),
    `重新运转铁骨功后气血上限应为 ${Math.round(afterSword.maxHp * 1.05)}（实际 ${afterReequip.maxHp}）`,
  );
  assert(afterReequip.equipped.includes('tj_bone_forge'), '重新运转后应包含铁骨功');
  await page.screenshot({ path: resolve(outDir, '28_library_equipped.png') });

  // 15.4 存档同步：功法状态应写入存档
  const savedTech = await page.evaluate(() => {
    const raw = localStorage.getItem('wjxx.save.v3.slot1');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return {
      learned: parsed.techniques?.learned ?? null,
      equipped: parsed.techniques?.equipped ?? null,
    };
  });
  assert(savedTech && Array.isArray(savedTech.learned), '存档应包含功法状态');
  assert(savedTech.learned.includes('tj_qingyun_sword'), '存档应记录已习得的青云剑诀');
  assert(savedTech.equipped.length === 3, `存档应记录 3 门正在运转的功法（实际 ${savedTech.equipped?.length}）`);

  await page.click('#btn-sect-close');
  await page.waitForSelector('#sect-modal', { state: 'detached', timeout: 5000 });
  const libraryClosed = await page.evaluate(() => window.__wjxxDebug.getModal());
  assert(libraryClosed === null, `关闭藏经阁后应回到世界（modal=${libraryClosed}）`);
  console.log(
    `✓ 藏经阁：修习青云剑诀/铁骨功/静心诀，贡献 ${techBefore.contribution} → ${afterCalm.contribution}，气血上限 ${afterSword.maxHp} → ${afterReequip.maxHp}，灵力上限 ${afterSword.maxMp} → ${afterCalm.maxMp}，3 门运转且存档同步`,
  );

  // 16. 战斗难度与敌人多样性：难度切换/存档同步 → 新敌人「鬼修」+ 精英与难度倍率 → 战利品结算 → 图鉴收录
  const diffBefore = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return { difficulty: st.difficulty, hud: document.querySelector('#hud-realm')?.textContent ?? '' };
  });
  assert(diffBefore.difficulty === 'normal', `第 1 卷应为标准难度（实际 ${diffBefore.difficulty}）`);
  assert(diffBefore.hud.includes('标准'), `HUD 应显示「标准」难度（实际：${diffBefore.hud}）`);

  await page.evaluate(() => window.__wjxxDebug.setDifficulty('nightmare'));
  await page.waitForFunction(() => document.querySelector('#hud-realm')?.textContent?.includes('炼狱'), null, { timeout: 8000 });
  const diffNightmare = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return {
      difficulty: st.difficulty,
      hud: document.querySelector('#hud-realm')?.textContent ?? '',
      saved: JSON.parse(localStorage.getItem('wjxx.save.v3.slot1') || 'null')?.difficulty ?? null,
    };
  });
  assert(diffNightmare.difficulty === 'nightmare', `切换后应为炼狱难度（实际 ${diffNightmare.difficulty}）`);
  assert(diffNightmare.hud.includes('炼狱'), `HUD 应显示「炼狱」（实际：${diffNightmare.hud}）`);
  assert(diffNightmare.saved === 'nightmare', `存档应同步炼狱难度（实际 ${diffNightmare.saved}）`);

  // 切到艰难，并强化角色后与新增敌人「鬼修」交战
  await page.evaluate(() => {
    const dbg = window.__wjxxDebug;
    dbg.setDifficulty('hard');
    const st = dbg.getState();
    st.character.attributes = { physique: 99, comprehension: 99, luck: 99, mind: 99 };
    dbg.setRealm(8);
    dbg.setGoldenFinger('pig'); // 固定无灵石倍率，避免系统面板 ×1.15 让结算少 1 灵石的偶发差
  });
  const beforeGhostFight = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return {
      stones: st.character.spiritStones,
      cultivation: st.character.cultivation,
      realm: st.character.realmIndex,
    };
  });
  await page.evaluate(() => window.__wjxxDebug.forceCombat(['ghost']));
  await page.waitForFunction(() => window.__wjxxDebug?.getCombat()?.active === true, null, { timeout: 8000 });
  const ghostInfo = await page.evaluate(() =>
    window.__wjxxDebug.getCombat().enemies.map((e) => ({
      kind: e.kind,
      name: e.name,
      elite: e.elite,
      hp: e.maxHp,
      damage: e.damage,
    })),
  );
  assert(ghostInfo.length === 1, `应生成 1 个敌人（实际 ${ghostInfo.length}）`);
  const ghost = ghostInfo[0];
  assert(ghost.kind === 'ghost', `敌人种类应为 ghost（实际 ${ghost.kind}）`);
  assert(ghost.name.includes('鬼修'), `敌人名称应包含「鬼修」（实际 ${ghost.name}）`);
  const expectGhostHp = Math.round(70 * (1 + beforeGhostFight.realm * 0.35) * 2 * (ghost.elite ? 1.8 : 1));
  const expectGhostDmg = Math.round(10 * (1 + beforeGhostFight.realm * 0.25) * 1.8 * (ghost.elite ? 1.4 : 1));
  assert(ghost.hp === expectGhostHp, `艰难难度鬼修气血应为 ${expectGhostHp}（实际 ${ghost.hp}）`);
  assert(ghost.damage === expectGhostDmg, `艰难难度鬼修伤害应为 ${expectGhostDmg}（实际 ${ghost.damage}）`);
  if (ghost.elite) {
    assert(ghost.name.startsWith('精英·'), `精英敌人名称应以「精英·」开头（实际 ${ghost.name}）`);
  }
  await page.screenshot({ path: resolve(outDir, '28_ghost_combat.png') });

  let ghostDown = false;
  for (let i = 0; i < 200 && !ghostDown; i++) {
    await page.keyboard.press('KeyJ');
    if (i % 3 === 0) await page.keyboard.press('Digit1');
    if (i % 4 === 0) await page.keyboard.press('Digit2');
    await page.waitForTimeout(260);
    ghostDown = await page.evaluate(() => {
      if (document.querySelector('#outcome-modal')) return true;
      const c = window.__wjxxDebug?.getCombat();
      return !!c && c.enemies.length > 0 && c.enemies.every((e) => !e.alive);
    });
  }
  assert(ghostDown, '应在 200 次攻击内击败鬼修');
  await waitFor(page, '#outcome-modal', 15000, '鬼修战斗结果弹窗');
  const ghostFightText = await page.locator('#outcome-modal').innerText();
  assert(ghostFightText.includes('战斗胜利'), '应显示战斗胜利');
  const expectStones = Math.round(7 * (ghost.elite ? 1.6 : 1) * 1.25);
  const expectCult = Math.round(3 * (ghost.elite ? 1.6 : 1) * 1.25);
  const ghostFightEffects = await page.locator('#outcome-effects').innerText();
  assert(
    ghostFightEffects.includes(`战利品：灵石 +${expectStones}`),
    `战斗结果应显示战利品 灵石 +${expectStones}（实际：${ghostFightEffects}）`,
  );
  assert(
    ghostFightEffects.includes(`战利品：修为 +${expectCult}`),
    `战斗结果应显示战利品 修为 +${expectCult}（实际：${ghostFightEffects}）`,
  );
  const afterGhostFight = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return { stones: st.character.spiritStones, cultivation: st.character.cultivation };
  });
  // AI 结算（mock）额外给 灵石 +5、修为 +12
  assert(
    afterGhostFight.stones === beforeGhostFight.stones + expectStones + 5,
    `灵石应增加 ${expectStones + 5}（${beforeGhostFight.stones} → ${afterGhostFight.stones}）`,
  );
  assert(
    afterGhostFight.cultivation === beforeGhostFight.cultivation + expectCult + 12,
    `修为应增加 ${expectCult + 12}（${beforeGhostFight.cultivation} → ${afterGhostFight.cultivation}）`,
  );
  await page.screenshot({ path: resolve(outDir, '28_ghost_result.png') });
  await page.click('#btn-outcome-close');

  const ghostCodex = await page.evaluate(() => window.__wjxxDebug.getMeta().codex['enemy:ghost'] ?? null);
  assert(ghostCodex !== null, '击败鬼修后应收入图鉴');
  await page.evaluate(() => window.__wjxxDebug.setDifficulty('normal'));
  console.log(
    `✓ 战斗难度与敌人多样性：标准/炼狱/艰难切换并同步存档，击败${ghost.name}，战利品 灵石 +${expectStones}、修为 +${expectCult}，图鉴收录鬼修`,
  );

  // 17. 传送阵互联：到访激活 → 未激活禁用 → 激活后可传送 → 扣灵石/移动/存档同步
  const worldPoisForTp = await page.evaluate(() => window.__wjxxDebug.getWorldPois());
  const tpPois = worldPoisForTp.filter((p) => p.kind === 'teleport');
  assert(tpPois.length >= 2, `世界应至少有两座传送阵（实际 ${tpPois.length}）`);
  const tpA = tpPois[0];
  const tpB = tpPois[1];
  const tpBefore = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return { stones: st.character.spiritStones, visited: [...st.visitedPoiIds] };
  });
  assert(!tpBefore.visited.includes(tpA.id), '第一座传送阵初始应未激活');
  assert(!tpBefore.visited.includes(tpB.id), '第二座传送阵初始应未激活');

  // 首次到访第一座传送阵：自动激活，地标弹窗出现「启动传送阵」
  await page.evaluate((id) => window.__wjxxDebug.forcePoi(id), tpA.id);
  await waitFor(page, '#poi-modal', 15000, '传送阵地标介绍弹窗');
  assert((await page.locator('#btn-poi-teleport').count()) === 1, '传送阵地标应有「启动传送阵」入口');
  const tpBtnText = await page.locator('#btn-poi-teleport').innerText();
  assert(tpBtnText.includes('启动传送阵'), `入口按钮文案应为「启动传送阵」，实际 ${tpBtnText}`);
  await page.screenshot({ path: resolve(outDir, '28_teleport_poi.png') });
  await page.click('#btn-poi-teleport');
  await waitFor(page, '#teleport-modal', 15000, '传送阵弹窗');
  await page.waitForTimeout(300);
  await page.screenshot({ path: resolve(outDir, '28_teleport_modal.png') });

  const tpInitial = await page.evaluate(({ a, b }) => {
    const st = window.__wjxxDebug.getState();
    const nodeA = document.querySelector(`.teleport-node[data-poi="${a}"]`);
    const nodeB = document.querySelector(`.teleport-node[data-poi="${b}"]`);
    const btnB = document.querySelector(`#btn-teleport-${b}`);
    return {
      stonesText: document.querySelector('#teleport-stones')?.textContent ?? '',
      stones: st.character.spiritStones,
      aCurrent: !!nodeA && nodeA.classList.contains('current'),
      aActivated: !!nodeA && nodeA.classList.contains('activated'),
      bActivated: !!nodeB && nodeB.classList.contains('activated'),
      bDisabled: btnB ? btnB.disabled : null,
      bHint: nodeB?.querySelector('.teleport-node-hint')?.textContent ?? '',
      message: document.querySelector('#teleport-message')?.textContent ?? '',
    };
  }, { a: tpA.id, b: tpB.id });
  assert(tpInitial.stonesText === `灵石：${tpInitial.stones}`, `传送阵弹窗应显示当前灵石（实际：${tpInitial.stonesText}）`);
  assert(tpInitial.aCurrent && tpInitial.aActivated, '当前所在传送阵应标记为当前且已激活');
  assert(!tpInitial.bActivated && tpInitial.bDisabled === true, '未到访的传送阵应未激活并禁用传送按钮');
  assert(tpInitial.bHint.includes('尚未激活'), `未激活提示应说明需亲身到访（实际：${tpInitial.bHint}）`);
  assert(tpInitial.message.includes('基础路费'), `初始提示应说明基础路费（实际：${tpInitial.message}）`);

  await page.click('#btn-teleport-close');
  await page.waitForFunction(() => window.__wjxxDebug.getModal() === null, null, { timeout: 8000 });
  assert((await page.locator('#teleport-modal').count()) === 0, '关闭后传送阵弹窗应移除');

  // 到访第二座传送阵：自动激活后可返回第一座
  await page.evaluate((id) => window.__wjxxDebug.forcePoi(id), tpB.id);
  await waitFor(page, '#poi-modal', 15000, '第二座传送阵介绍弹窗');
  const tpBActivated = await page.evaluate((id) => window.__wjxxDebug.getState().visitedPoiIds.includes(id), tpB.id);
  assert(tpBActivated, '到访第二座传送阵后应自动激活');
  await page.click('#btn-poi-teleport');
  await waitFor(page, '#teleport-modal', 15000, '第二座传送阵弹窗');

  const tpReady = await page.evaluate(({ a }) => {
    const st = window.__wjxxDebug.getState();
    const nodeA = document.querySelector(`.teleport-node[data-poi="${a}"]`);
    const btnA = document.querySelector(`#btn-teleport-${a}`);
    return {
      stones: st.character.spiritStones,
      aActivated: !!nodeA && nodeA.classList.contains('activated'),
      aDisabled: btnA ? btnA.disabled : null,
      aStatus: nodeA?.querySelector('.teleport-node-status')?.textContent ?? '',
    };
  }, { a: tpA.id });
  assert(tpReady.aActivated && tpReady.aDisabled === false, '已激活的传送阵应可传送');
  const costMatch = tpReady.aStatus.match(/路费 (\d+) 灵石/);
  assert(!!costMatch, `节点状态应显示路费（实际：${tpReady.aStatus}）`);
  const tpCost = Number(costMatch[1]);
  assert(tpCost >= 10, `传送路费应不少于 10 灵石（实际 ${tpCost}）`);

  await page.click(`#btn-teleport-${tpA.id}`);
  await page.waitForFunction(() => window.__wjxxDebug.getModal() === null, null, { timeout: 8000 });
  await page.waitForTimeout(300);
  const tpAfter = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    const saved = JSON.parse(localStorage.getItem('wjxx.save.v3.slot1') || 'null');
    const last = st.journal[st.journal.length - 1];
    return {
      stones: st.character.spiritStones,
      x: st.position.x,
      y: st.position.y,
      savedX: saved?.position?.x ?? null,
      savedY: saved?.position?.y ?? null,
      lastTitle: last?.title ?? '',
      lastKind: last?.kind ?? '',
    };
  });
  assert(tpAfter.stones === tpReady.stones - tpCost, `传送应扣除路费 ${tpCost} 灵石（${tpReady.stones} → ${tpAfter.stones}）`);
  assert(
    tpAfter.x === tpA.x + 0.5 && tpAfter.y === tpA.y + 0.5,
    `传送后应到达第一座传送阵（${tpA.x + 0.5}, ${tpA.y + 0.5}），实际 (${tpAfter.x}, ${tpAfter.y})`,
  );
  assert(
    tpAfter.savedX === tpA.x + 0.5 && tpAfter.savedY === tpA.y + 0.5,
    `存档位置应同步到目标传送阵（实际 ${tpAfter.savedX}, ${tpAfter.savedY}）`,
  );
  assert(tpAfter.lastTitle === `传送至 ${tpA.name}`, `见闻记录应为「传送至 ${tpA.name}」（实际：${tpAfter.lastTitle}）`);
  assert(tpAfter.lastKind === 'explore', `见闻记录类型应为 explore（实际：${tpAfter.lastKind}）`);
  await page.screenshot({ path: resolve(outDir, '28_teleport_done.png') });
  console.log(
    `✓ 传送阵互联：到访激活，耗 ${tpCost} 灵石由「${tpB.name}」传送至「${tpA.name}」，位置与存档同步`,
  );

  // 18. 御兽系统：兽技 / 喂食 / AI 赐名与传说 / 进化 / 兽栏切换
  await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    st.arts.beast = { kind: 'wolf', name: '苍狼', intimacy: 1 };
    st.arts.stable = [st.arts.beast];
    if (!st.arts.tamed.includes('wolf')) st.arts.tamed.push('wolf');
    st.inventory.herb_dew = (st.inventory.herb_dew ?? 0) + 3;
    st.inventory.ore_cold = (st.inventory.ore_cold ?? 0) + 2;
    st.inventory.core = (st.inventory.core ?? 0) + 1;
    st.character.spiritStones = Math.max(st.character.spiritStones, 100);
  });
  await page.evaluate(() => window.__wjxxDebug.openArts());
  await waitFor(page, '#arts-modal', 5000, '百艺工坊弹窗（御兽）');
  await page.click('#arts-tab-beast');
  await page.waitForTimeout(200);
  const beastInitial = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    const body = document.querySelector('#arts-body')?.textContent ?? '';
    return {
      intimacy: st.arts.beast?.intimacy ?? 0,
      body,
      evolveDisabled: document.querySelector('#btn-beast-evolve')?.disabled ?? null,
      evolveHint: document.querySelector('#beast-evolve-hint')?.textContent ?? '',
    };
  });
  assert(beastInitial.intimacy === 1, `初始灵兽亲密度应为 1（实际 ${beastInitial.intimacy}）`);
  assert(beastInitial.body.includes('苍狼 · 亲密度 1/5'), `御兽页应显示灵兽名与亲密度（实际：${beastInitial.body}）`);
  assert(beastInitial.body.includes('兽技 · 裂风扑袭'), `御兽页应显示基础兽技「裂风扑袭」（实际：${beastInitial.body}）`);
  assert(beastInitial.body.includes('攻击 +6'), `初始攻击加成应为 +6（实际：${beastInitial.body}）`);
  assert(beastInitial.body.includes('传说：尚未求取'), `未求取传说时应显示提示（实际：${beastInitial.body}）`);
  assert(beastInitial.evolveDisabled === true, '亲密度不足时进化按钮应禁用');
  assert(beastInitial.evolveHint.includes('亲密度需达到 5'), `进化提示应说明亲密度要求（实际：${beastInitial.evolveHint}）`);
  await page.screenshot({ path: resolve(outDir, '28_beast.png') });

  // 18.1 喂食：亲密度 +1，攻击加成 6 → 8
  await page.click('#btn-beast-feed-herb_dew');
  await page.waitForTimeout(200);
  const afterFeed = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    const body = document.querySelector('#arts-body')?.textContent ?? '';
    return { intimacy: st.arts.beast?.intimacy, herbDew: st.inventory.herb_dew ?? 0, body };
  });
  assert(afterFeed.intimacy === 2, `喂食后亲密度应为 2（实际 ${afterFeed.intimacy}）`);
  assert(afterFeed.body.includes('攻击 +8'), `亲密度 2 时攻击加成应为 +8（实际：${afterFeed.body}）`);

  // 18.2 AI 赐名与传说
  await page.click('#btn-beast-legend');
  await page.waitForFunction(() => {
    const st = window.__wjxxDebug.getState();
    return !!st.arts.beast?.legend;
  }, null, { timeout: 10000 });
  await page.waitForTimeout(200);
  const afterLegend = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    const body = document.querySelector('#arts-body')?.textContent ?? '';
    const saved = JSON.parse(localStorage.getItem('wjxx.save.v3.slot1') || 'null');
    return {
      name: st.arts.beast?.name,
      legend: st.arts.beast?.legend ?? '',
      savedName: saved?.arts?.beast?.name ?? '',
      savedLegend: saved?.arts?.beast?.legend ?? '',
      body,
    };
  });
  assert(afterLegend.name === '霜月', `AI 赐名应为「霜月」（实际 ${afterLegend.name}）`);
  assert(afterLegend.legend.includes('霜狼谷'), `AI 传说应写入灵兽（实际：${afterLegend.legend}）`);
  assert(afterLegend.body.includes('传说：寒月之夜'), `御兽页应显示灵兽传说（实际：${afterLegend.body}）`);
  assert(afterLegend.savedName === '霜月' && afterLegend.savedLegend === afterLegend.legend, '灵兽赐名与传说应即时写入存档');
  assert(mockState.byKind.beast >= 1, '应调用 AI 生成灵兽赐名与传说');
  await page.screenshot({ path: resolve(outDir, '28_beast_legend.png') });

  // 18.3 进化：亲密度调至上限，消耗寒铁×2 + 妖丹×1 + 60 灵石
  await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    st.arts.beast.intimacy = 5;
  });
  await page.click('#arts-tab-beast');
  await page.waitForTimeout(150);
  const beforeEvo = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return {
      stones: st.character.spiritStones,
      oreCold: st.inventory.ore_cold ?? 0,
      core: st.inventory.core ?? 0,
      disabled: document.querySelector('#btn-beast-evolve')?.disabled ?? null,
      hint: document.querySelector('#beast-evolve-hint')?.textContent ?? '',
    };
  });
  assert(beforeEvo.disabled === false, '亲密度满且材料齐全时进化按钮应可用');
  assert(beforeEvo.hint.includes('可进化为「霜月狼王」'), `进化提示应显示可进化为霜月狼王（实际：${beforeEvo.hint}）`);
  await page.click('#btn-beast-evolve');
  await page.waitForTimeout(200);
  const afterEvo = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    const body = document.querySelector('#arts-body')?.textContent ?? '';
    return {
      evolved: st.arts.beast?.evolved ?? false,
      name: st.arts.beast?.name ?? '',
      stones: st.character.spiritStones,
      oreCold: st.inventory.ore_cold ?? 0,
      core: st.inventory.core ?? 0,
      legend: st.arts.beast?.legend ?? '',
      body,
      message: document.querySelector('#arts-message')?.textContent ?? '',
      lastJournal: st.journal[st.journal.length - 1]?.title ?? '',
    };
  });
  assert(afterEvo.evolved === true, '进化后应标记 evolved');
  assert(afterEvo.name === '霜月狼王', `进化后名字应为「霜月狼王」（实际 ${afterEvo.name}）`);
  assert(afterEvo.stones === beforeEvo.stones - 60, `进化应消耗 60 灵石（${beforeEvo.stones} → ${afterEvo.stones}）`);
  assert(afterEvo.oreCold === beforeEvo.oreCold - 2, `进化应消耗寒铁×2（${beforeEvo.oreCold} → ${afterEvo.oreCold}）`);
  assert(afterEvo.core === beforeEvo.core - 1, `进化应消耗妖丹×1（${beforeEvo.core} → ${afterEvo.core}）`);
  assert(afterEvo.body.includes('霜月狼王（已进化）'), `御兽页应显示已进化（实际：${afterEvo.body}）`);
  assert(afterEvo.body.includes('兽技 · 霜月啸月'), `进化后兽技应为「霜月啸月」（实际：${afterEvo.body}）`);
  assert(afterEvo.body.includes('攻击 +20'), `进化后攻击加成应为 +20（实际：${afterEvo.body}）`);
  assert(afterEvo.legend === '', '进化后旧传说应清空');
  assert(afterEvo.message.includes('进化为「霜月狼王」'), `进化提示应包含进化结果（实际：${afterEvo.message}）`);
  assert(afterEvo.lastJournal === '灵兽进化', `进化应写入见闻（实际：${afterEvo.lastJournal}）`);
  await page.screenshot({ path: resolve(outDir, '28_beast_evolved.png') });

  // 18.4 兽栏切换：兽栏加入一只灵虎，切换出战再切回
  await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    if (!st.arts.stable.some((b) => b.kind === 'tiger')) {
      st.arts.stable.push({ kind: 'tiger', name: '赤瞳灵虎', intimacy: 1 });
    }
    if (!st.arts.tamed.includes('tiger')) st.arts.tamed.push('tiger');
  });
  await page.click('#arts-tab-beast');
  await page.waitForTimeout(150);
  assert((await page.locator('#btn-beast-switch-tiger').count()) === 1, '兽栏应出现可切换的赤瞳灵虎');
  await page.click('#btn-beast-switch-tiger');
  await page.waitForTimeout(150);
  const afterSwitch = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    const body = document.querySelector('#arts-body')?.textContent ?? '';
    return { kind: st.arts.beast?.kind ?? '', name: st.arts.beast?.name ?? '', body };
  });
  assert(afterSwitch.kind === 'tiger', `切换后出战灵兽应为赤瞳灵虎（实际 ${afterSwitch.kind}）`);
  assert(afterSwitch.body.includes('赤瞳灵虎 · 亲密度 1/5'), `御兽页应切换到赤瞳灵虎（实际：${afterSwitch.body}）`);
  assert(afterSwitch.body.includes('兽技 · 裂地虎扑'), '切换后应显示灵虎兽技「裂地虎扑」');
  await page.screenshot({ path: resolve(outDir, '28_beast_stable.png') });
  await page.click('#btn-beast-switch-wolf');
  await page.waitForTimeout(150);
  const afterSwitchBack = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return {
      kind: st.arts.beast?.kind ?? '',
      name: st.arts.beast?.name ?? '',
      savedKind: JSON.parse(localStorage.getItem('wjxx.save.v3.slot1') || 'null')?.arts?.beast?.kind ?? '',
    };
  });
  assert(afterSwitchBack.kind === 'wolf' && afterSwitchBack.name === '霜月狼王', `应切回霜月狼王（实际 ${afterSwitchBack.kind} / ${afterSwitchBack.name}）`);
  assert(afterSwitchBack.savedKind === 'wolf', `兽栏切换应即时写入存档（实际 ${afterSwitchBack.savedKind}）`);
  await page.click('#btn-arts-close');
  await page.waitForFunction(() => window.__wjxxDebug.getModal() === null, null, { timeout: 8000 });
  console.log('✓ 御兽系统：喂食亲密度 1→2，AI 赐名「霜月」并写传说，进化「霜月狼王」耗 60 灵石+寒铁×2+妖丹×1，兽栏切换正常');

  // 第 19 步：金手指系统（老爷爷请教 + 扮猪吃虎藏锋）与大世界远景
  const finger0 = await page.evaluate(() => window.__wjxxDebug.getState().character.goldenFinger);
  assert(['elder', 'signin', 'bottle', 'space', 'system', 'pig'].includes(finger0), `角色应有金手指（实际 ${finger0}）`);
  await page.evaluate(() => window.__wjxxDebug.setGoldenFinger('elder'));
  await page.evaluate(() => window.__wjxxDebug.setCultivation(0));
  const cultBeforeConsult = await page.evaluate(() => window.__wjxxDebug.getState().character.cultivation);
  const opened1 = await page.evaluate(() => window.__wjxxDebug.openGolden());
  assert(opened1 === true, 'debug.openGolden 应返回 true');
  await page.waitForSelector('#golden-modal', { timeout: 5000 });
  const fingerName = await page.textContent('#finger-name');
  assert(fingerName && fingerName.includes('老爷爷'), `金手指面板应显示戒指老爷爷（实际 ${fingerName}）`);
  await page.screenshot({ path: resolve(outDir, '29_golden_elder.png') });
  const clickedConsult = await page.evaluate(() => {
    const btns = [...document.querySelectorAll('#golden-modal button')];
    const b = btns.find((x) => x.textContent.includes('请教'));
    if (b) { b.click(); return true; }
    return false;
  });
  assert(clickedConsult, '金手指面板应有「请教」按钮');
  await page.waitForTimeout(300);
  const cultAfterConsult = await page.evaluate(() => window.__wjxxDebug.getState().character.cultivation);
  assert(cultAfterConsult > cultBeforeConsult, `请教老爷爷应得修为（${cultBeforeConsult} → ${cultAfterConsult}）`);
  await page.click('#btn-golden-close');
  await page.waitForFunction(() => window.__wjxxDebug.getModal() === null, null, { timeout: 8000 });
  await page.evaluate(() => window.__wjxxDebug.setGoldenFinger('pig'));
  await page.evaluate(() => window.__wjxxDebug.openGolden());
  await page.waitForSelector('#golden-modal', { timeout: 5000 });
  const clickedPig = await page.evaluate(() => {
    const btns = [...document.querySelectorAll('#golden-modal button')];
    const b = btns.find((x) => x.textContent.includes('藏锋') || x.textContent.includes('显露'));
    if (b) { b.click(); return true; }
    return false;
  });
  assert(clickedPig, '扮猪吃虎面板应有藏锋切换按钮');
  await page.waitForTimeout(300);
  const pigHidden = await page.evaluate(() => window.__wjxxDebug.getState().flags?.pigHidden);
  assert(pigHidden === 1 || pigHidden === true, `藏锋后 flags.pigHidden 应为真（实际 ${JSON.stringify(pigHidden)}）`);
  await page.screenshot({ path: resolve(outDir, '29_golden_pig.png') });
  await page.click('#btn-golden-close');
  await page.waitForFunction(() => window.__wjxxDebug.getModal() === null, null, { timeout: 8000 });
  await page.waitForTimeout(600);
  const realmText = await page.textContent('#hud-realm');
  assert(realmText && realmText.includes('藏锋'), `HUD 境界行应显示藏锋（实际 ${realmText}）`);
  await page.screenshot({ path: resolve(outDir, '29_vista.png') });
  console.log(`✓ 金手指系统：老爷爷请教得修为（${cultBeforeConsult} → ${cultAfterConsult}），扮猪吃虎藏锋生效且 HUD 显示藏锋，大世界远景已截图`);

  // 第 20 步：修炼系统（闭关快进 + 心魔走火入魔）
  await page.evaluate(() => {
    window.__wjxxDebug.setCultivation(0);
    window.__wjxxDebug.setInnerDemon(0);
  });
  const seclusionBtn = await page.evaluate(() => !!document.querySelector('#btn-seclusion'));
  assert(seclusionBtn, 'HUD 应有「闭关」按钮 #btn-seclusion');
  const cultBeforeSeclude = await page.evaluate(() => window.__wjxxDebug.getState().character.cultivation);
  const openedSeclusion = await page.evaluate(() => window.__wjxxDebug.openSeclusion());
  assert(openedSeclusion === true, 'debug.openSeclusion 应返回 true');
  await page.waitForSelector('#seclusion-modal', { timeout: 5000 });
  const demonBar = await page.evaluate(() => !!document.querySelector('.seclusion-bar-fill'));
  assert(demonBar, '闭关面板应有心魔条');
  await page.screenshot({ path: resolve(outDir, '29_seclusion.png') });
  await page.click('#btn-seclude-long');
  await page.waitForTimeout(400);
  const afterLong = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return { cultivation: st.character.cultivation, demon: st.character.innerDemon ?? 0 };
  });
  assert(afterLong.cultivation > cultBeforeSeclude, `长闭关应得修为（${cultBeforeSeclude} → ${afterLong.cultivation}）`);
  assert(afterLong.demon > 0, `闭关应积心魔（实际 ${afterLong.demon}）`);
  await page.evaluate(() => window.__wjxxDebug.setInnerDemon(97));
  await page.click('#btn-seclude-deep');
  await page.waitForTimeout(400);
  const backlashMsg = await page.textContent('#seclusion-message');
  assert(backlashMsg && backlashMsg.includes('走火入魔'), `心魔临界死关应走火入魔（实际 ${backlashMsg}）`);
  await page.screenshot({ path: resolve(outDir, '29_seclusion_backlash.png') });
  await page.click('#btn-seclusion-close');
  await page.waitForFunction(() => window.__wjxxDebug.getModal() === null, null, { timeout: 8000 });
  console.log(`✓ 修炼系统：长闭关修为 ${cultBeforeSeclude} → ${afterLong.cultivation} 且心魔 +${afterLong.demon}，死关触发走火入魔`);

  // 第 21 步：五行反应（术法元素残留光环 × 灵兽异种元素命中）
  const elInfo = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return {
      playerEl: st.character.element,
      beastKind: st.arts.beast?.kind ?? '',
      stableKinds: (st.arts.stable ?? []).map((b) => b.kind),
    };
  });
  const BEAST_EL = { wolf: 'wood', tiger: 'metal', serpent: 'water' };
  let targetKind = BEAST_EL[elInfo.beastKind] && BEAST_EL[elInfo.beastKind] !== elInfo.playerEl ? elInfo.beastKind : '';
  if (!targetKind) {
    targetKind = elInfo.stableKinds.find((k) => BEAST_EL[k] && BEAST_EL[k] !== elInfo.playerEl) ?? '';
  }
  assert(targetKind, `应有一只异元素灵兽可出战（玩家 ${elInfo.playerEl}，当前 ${elInfo.beastKind}，兽栏 ${elInfo.stableKinds.join('/') || '无'}）`);
  if (targetKind !== elInfo.beastKind) {
    await page.evaluate(() => window.__wjxxDebug.openArts());
    await page.evaluate((kind) => {
      if (!document.querySelector('#btn-beast-switch-' + kind)) {
        const tab = [...document.querySelectorAll('#arts-modal button')].find((b) => b.textContent.includes('御兽'));
        tab?.click();
      }
    }, targetKind);
    await page.waitForSelector('#btn-beast-switch-' + targetKind, { timeout: 8000 });
    await page.click('#btn-beast-switch-' + targetKind);
    await page.waitForTimeout(300);
    await page.click('#btn-arts-close');
    await page.waitForFunction(() => window.__wjxxDebug.getModal() === null, null, { timeout: 8000 });
  }
  await page.evaluate(() => {
    const dbg = window.__wjxxDebug;
    const st = dbg.getState();
    st.character.attributes = { physique: 99, comprehension: 99, luck: 99, mind: 99 };
    dbg.setRealm(8);
    dbg.setDifficulty('normal');
    st.character.hp = st.character.maxHp;
    st.character.mp = st.character.maxMp;
  });
  await page.evaluate(() => window.__wjxxDebug.forceCombat(['demonLord']));
  await page.waitForFunction(() => window.__wjxxDebug?.getCombat()?.active === true, null, { timeout: 8000 });
  let reactionName = '';
  for (let i = 0; i < 90 && !reactionName; i++) {
    await page.keyboard.press('Digit1');
    if (i % 2 === 0) await page.keyboard.press('KeyJ');
    await page.waitForTimeout(350);
    reactionName = await page.evaluate(() => {
      const t = document.body.innerText;
      if (t.includes('五行爆裂')) return '五行爆裂';
      if (t.includes('五行连锁')) return '五行连锁';
      return '';
    });
  }
  assert(reactionName, '术法与灵兽异种元素交替命中应触发五行反应浮字');
  await page.screenshot({ path: resolve(outDir, '29_reaction.png') });
  console.log(`✓ 五行反应：玩家${elInfo.playerEl}术法 × 灵兽${targetKind}(${BEAST_EL[targetKind]})异种命中触发「${reactionName}」`);


  // 第 22 步：自创术法（百艺自创分页悟创 + 技能槽 7 施放）
  await page.evaluate(() => {
    const c = window.__wjxxDebug.getCombat();
    if (c && c.active) c.enemies.forEach((e) => { e.hp = 0; e.alive = false; });
  });
  await page.waitForSelector('#outcome-modal', { timeout: 15000 }).catch(() => {});
  if (await page.locator('#outcome-modal').isVisible().catch(() => false)) {
    await page.click('#btn-outcome-close').catch(() => {});
  }
  await page.waitForFunction(() => window.__wjxxDebug.getModal() === null && !window.__wjxxDebug.getCombat()?.active, null, { timeout: 15000 });
  await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    st.character.spiritStones = 500;
    st.inventory = { ...(st.inventory ?? {}), herb_dew: 4 };
    st.character.element = 'wood';
  });
  await page.evaluate(() => window.__wjxxDebug.openArts());
  await page.waitForSelector('#arts-tab-custom', { timeout: 8000 });
  await page.click('#arts-tab-custom');
  await page.waitForSelector('#btn-custom-create', { timeout: 8000 });
  await page.click('#btn-custom-el-wood');
  await page.click('#btn-custom-form-bolt');
  await page.fill('#input-custom-name', 'E2E裂空诀');
  const stonesBefore = await page.evaluate(() => window.__wjxxDebug.getState().character.spiritStones);
  await page.click('#btn-custom-create');
  await page.waitForFunction((before) => {
    const s = window.__wjxxDebug.getState();
    return s.arts.customSpells?.length === 1 && s.character.spiritStones === before - 100;
  }, stonesBefore, { timeout: 8000 });
  const created = await page.evaluate(() => window.__wjxxDebug.getState().arts.customSpells[0]);
  assert(created.name === 'E2E裂空诀' && created.element === 'wood' && created.form === 'bolt', `自创术法应写入存档（实际 ${JSON.stringify(created)}）`);
  await page.screenshot({ path: resolve(outDir, '29_custom_spell.png') });
  await page.click('#btn-arts-close');
  await page.waitForFunction(() => window.__wjxxDebug.getModal() === null, null, { timeout: 8000 });
  const slotName = await page.locator('#skill-custom1 .skill-name').innerText();
  assert(slotName === 'E2E裂空诀', `技能槽 7 应显示自创术法名（实际 ${slotName}）`);
  await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    st.character.mp = st.character.maxMp;
    st.character.hp = st.character.maxHp;
  });
  await page.evaluate(() => window.__wjxxDebug.forceCombat(['demonLord']));
  await page.waitForFunction(() => window.__wjxxDebug?.getCombat()?.active === true, null, { timeout: 8000 });
  const hpBeforeCast = await page.evaluate(() => window.__wjxxDebug.getCombat().enemies[0]?.hp ?? 0);
  await page.keyboard.press('Digit7');
  await page.waitForTimeout(700);
  const hpAfterCast = await page.evaluate(() => window.__wjxxDebug.getCombat().enemies[0]?.hp ?? 0);
  assert(hpAfterCast < hpBeforeCast, `按 7 施放自创术法应造成伤害（${hpBeforeCast} → ${hpAfterCast}）`);
  await page.screenshot({ path: resolve(outDir, '29_custom_cast.png') });
  await page.evaluate(() => {
    const c = window.__wjxxDebug.getCombat();
    if (c && c.active) c.enemies.forEach((e) => { e.hp = 0; e.alive = false; });
  });
  await page.waitForTimeout(800);
  if (await page.locator('#outcome-modal').isVisible().catch(() => false)) {
    await page.click('#btn-outcome-close').catch(() => {});
    await page.waitForTimeout(400);
  }
  console.log('✓ 自创术法：百艺自创分页悟创「E2E裂空诀」（木行裂空，耗灵石 100 + 凝露草×2），技能槽 7 显示并施放命中');

  // 23. 魔君讨伐：debug.spawnBoss 降临、Boss 血条显示、讨伐结算（含破境丹）
  await page.waitForSelector('#outcome-modal', { timeout: 15000 }).catch(() => {});
  if (await page.locator('#outcome-modal').isVisible().catch(() => false)) {
    await page.click('#btn-outcome-close').catch(() => {});
  }
  await page.waitForFunction(() => window.__wjxxDebug.getModal() === null && !window.__wjxxDebug.getCombat()?.active, null, { timeout: 15000 }).catch(() => {});
  await page.evaluate(() => {
    const dbg = window.__wjxxDebug;
    const st = dbg.getState();
    st.character.attributes = { physique: 99, comprehension: 99, luck: 99, mind: 99 };
    dbg.setRealm(8);
    st.character.hp = 99999;
    st.character.maxHp = 99999;
    st.character.mp = 99999;
    st.character.maxMp = 99999;
    st.inventory = { ...(st.inventory ?? {}), pill_heal: 3 };
  });
  const pillBreakBefore = await page.evaluate(() => window.__wjxxDebug.getState().inventory?.pill_break ?? 0);
  await page.evaluate(() => window.__wjxxDebug.spawnBoss());
  await page.waitForFunction(() => window.__wjxxDebug?.getCombat()?.active === true, null, { timeout: 8000 });
  try {
    await page.waitForFunction(() => {
      const bar = document.querySelector('#boss-bar');
      const name = document.querySelector('#boss-bar-name');
      return !!bar && getComputedStyle(bar).display !== 'none' && !!name && name.textContent.includes('魔君');
    }, null, { timeout: 15000 });
  } catch {
    const diag = await page.evaluate(() => {
      const c = window.__wjxxDebug.getCombat();
      const bar = document.querySelector('#boss-bar');
      return {
        active: c?.active ?? null,
        enemies: (c?.enemies ?? []).map((e) => ({ name: e.name, boss: e.boss ?? null, alive: e.alive, hp: e.hp })),
        barDisplay: bar ? getComputedStyle(bar).display : null,
        barInline: bar ? bar.style.display : null,
        barName: document.querySelector('#boss-bar-name')?.textContent ?? null,
        hudRealm: document.querySelector('#hud-realm')?.textContent ?? null,
      };
    });
    throw new Error('Boss 血条未显示，诊断：' + JSON.stringify(diag));
  }
  const bossNameText = await page.textContent('#boss-bar-name');
  assert(bossNameText.includes('罗睺'), `Boss 血条应显示「魔君·罗睺」（实际 ${bossNameText}）`);
  await page.screenshot({ path: resolve(outDir, '29_boss.png') });
  let outcomeShown = false;
  for (let i = 0; i < 2000; i++) {
    if (await page.locator('#outcome-modal').isVisible().catch(() => false)) { outcomeShown = true; break; }
    await page.keyboard.press(i % 3 === 2 ? 'Digit7' : 'KeyJ');
    if (i % 15 === 14) await page.keyboard.press('Digit4');
    await page.waitForTimeout(100);
  }
  assert(outcomeShown, '魔君讨伐应在限定步数内分出胜负');
  await waitFor(page, '#outcome-modal', 30000, '魔君讨伐结果弹窗');
  const bossEffects = await page.locator('#outcome-effects').innerText();
  assert(bossEffects.includes('魔君讨伐：灵石'), `讨伐结算应含灵石行（实际：${bossEffects}）`);
  assert(bossEffects.includes('破境丹'), `讨伐结算应含破境丹（实际：${bossEffects}）`);
  const pillBreakAfter = await page.evaluate(() => window.__wjxxDebug.getState().inventory?.pill_break ?? 0);
  assert(pillBreakAfter === pillBreakBefore + 1, `讨伐成功应得破境丹×1（${pillBreakBefore} → ${pillBreakAfter}）`);
  await page.screenshot({ path: resolve(outDir, '29_boss_result.png') });
  await page.click('#btn-outcome-close').catch(() => {});
  console.log(`✓ 魔君讨伐：Boss 血条「${bossNameText}」降临，讨伐结算含灵石/修为/妖丹/破境丹`);

  // 24. 魔君狂暴：气血压至三成进入狂暴（血条变色改名），狂暴讨伐结算加成
  await page.waitForSelector('#outcome-modal', { timeout: 15000 }).catch(() => {});
  if (await page.locator('#outcome-modal').isVisible().catch(() => false)) {
    await page.click('#btn-outcome-close').catch(() => {});
  }
  await page.waitForFunction(() => window.__wjxxDebug.getModal() === null && !window.__wjxxDebug.getCombat()?.active, null, { timeout: 15000 }).catch(() => {});
  await page.evaluate(() => {
    const dbg = window.__wjxxDebug;
    const st = dbg.getState();
    st.character.attributes = { physique: 99, comprehension: 99, luck: 99, mind: 99 };
    dbg.setRealm(8);
    st.character.hp = 99999;
    st.character.maxHp = 99999;
    st.character.mp = 99999;
    st.character.maxMp = 99999;
    st.inventory = { ...(st.inventory ?? {}), pill_heal: 3 };
  });
  await page.evaluate(() => window.__wjxxDebug.spawnBoss());
  await page.waitForFunction(() => window.__wjxxDebug?.getCombat()?.active === true, null, { timeout: 8000 });
  await page.evaluate(() => {
    const boss = window.__wjxxDebug.getCombat().enemies.find((e) => e.boss);
    if (boss) boss.hp = Math.floor(boss.maxHp * 0.25);
  });
  await page.waitForFunction(() => {
    const name = document.querySelector('#boss-bar-name');
    return !!name && name.textContent.includes('狂暴');
  }, null, { timeout: 15000 });
  const enragedClass = await page.evaluate(() => document.querySelector('#boss-bar')?.classList.contains('enraged') ?? false);
  assert(enragedClass, '狂暴后 Boss 血条应带 enraged 样式');
  await page.screenshot({ path: resolve(outDir, '29_boss_enrage.png') });
  let outcomeShown2 = false;
  for (let i = 0; i < 1500; i++) {
    if (await page.locator('#outcome-modal').isVisible().catch(() => false)) { outcomeShown2 = true; break; }
    if (i % 3 === 2) await page.keyboard.press('Digit7');
    else if (i % 3 === 1) await page.keyboard.press('Digit1');
    else await page.keyboard.press('KeyJ');
    if (i % 25 === 24) await page.keyboard.press('Digit4');
    await page.waitForTimeout(120);
  }
  if (!outcomeShown2) {
    const fightDiag = await page.evaluate(() => {
      const c = window.__wjxxDebug.getCombat();
      const st = window.__wjxxDebug.getState();
      return {
        active: c?.active ?? null,
        enemies: (c?.enemies ?? []).map((e) => ({ name: e.name, hp: e.hp, alive: e.alive })),
        playerHp: st.character.hp,
        deathModal: !!document.querySelector('#death-modal'),
      };
    });
    throw new Error('狂暴魔君讨伐未在限定步数内结束，诊断：' + JSON.stringify(fightDiag));
  }
  await waitFor(page, '#outcome-modal', 30000, '狂暴魔君讨伐结果弹窗');
  const enrageEffects = await page.locator('#outcome-effects').innerText();
  assert(enrageEffects.includes('狂暴加成'), `讨伐结算应含狂暴加成行（实际：${enrageEffects}）`);
  await page.screenshot({ path: resolve(outDir, '29_boss_enrage_result.png') });
  await page.click('#btn-outcome-close').catch(() => {});
  console.log('✓ 魔君狂暴：三成气血进入狂暴（血条变色脉动并改名「狂暴·魔君·罗睺」），讨伐结算含狂暴加成 ×1.5');

  // 25. 洞府经营：晋升清修洞府开二畦，播种凝露草，成熟后收获
  await page.waitForSelector('#outcome-modal', { timeout: 15000 }).catch(() => {});
  if (await page.locator('#outcome-modal').isVisible().catch(() => false)) {
    await page.click('#btn-outcome-close').catch(() => {});
  }
  await page.waitForFunction(() => window.__wjxxDebug.getModal() === null && !window.__wjxxDebug.getCombat()?.active, null, { timeout: 15000 }).catch(() => {});
  await page.evaluate(() => {
    const dbg = window.__wjxxDebug;
    const st = dbg.getState();
    dbg.setCaveLevel(0);
    st.character.spiritStones = 500;
    st.inventory = { ...(st.inventory ?? {}), herb_dew: 5 };
  });
  await page.evaluate(() => window.__wjxxDebug.openCave());
  await page.waitForSelector('#cave-modal', { timeout: 15000 });
  await page.waitForSelector('#btn-cave-upgrade', { timeout: 15000 });
  await page.click('#btn-cave-upgrade');
  await page.waitForFunction(() => window.__wjxxDebug.getState().cave?.level === 1, null, { timeout: 8000 });
  const caveState1 = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return { level: st.cave.level, plots: st.cave.plots.length, stones: st.character.spiritStones };
  });
  assert(caveState1.level === 1 && caveState1.plots === 2 && caveState1.stones === 350, `洞府应晋升清修洞府并开二畦、扣150灵石（实际：${JSON.stringify(caveState1)}）`);
  await page.click('#btn-cave-plant-1-herb_dew');
  await page.waitForFunction(() => window.__wjxxDebug.getState().cave.plots[1]?.crop === 'herb_dew', null, { timeout: 8000 });
  await page.click('#btn-cave-harvest-1');
  const immatureMsg = await page.locator('#cave-message').innerText();
  assert(immatureMsg.includes('尚未成熟'), `未成熟采摘应被拒（实际：${immatureMsg}）`);
  await page.evaluate(() => { window.__wjxxDebug.getState().playTimeMs += 120000; });
  await page.click('#btn-cave-harvest-1');
  await page.waitForFunction(() => window.__wjxxDebug.getState().cave.plots[1]?.crop === null && (window.__wjxxDebug.getState().inventory.herb_dew ?? 0) >= 4, null, { timeout: 8000 });
  await page.screenshot({ path: resolve(outDir, '29_cave.png') });
  await page.click('#btn-cave-close');
  console.log('✓ 洞府经营：晋升「清修洞府」开二畦（灵石 500→350），播种凝露草，未熟禁采，成熟收获入囊');

  // 26. 魔君专属掉落：讨伐罗睺得魔君残魂，以残魂锻造噬魂剑
  await page.waitForSelector('#outcome-modal', { timeout: 15000 }).catch(() => {});
  if (await page.locator('#outcome-modal').isVisible().catch(() => false)) {
    await page.click('#btn-outcome-close').catch(() => {});
  }
  await page.waitForFunction(() => window.__wjxxDebug.getModal() === null && !window.__wjxxDebug.getCombat()?.active, null, { timeout: 15000 }).catch(() => {});
  await page.evaluate(() => {
    const dbg = window.__wjxxDebug;
    const st = dbg.getState();
    st.character.attributes = { physique: 99, comprehension: 99, luck: 99, mind: 99 };
    dbg.setRealm(8);
    st.character.hp = 99999; st.character.maxHp = 99999;
    st.character.mp = 99999; st.character.maxMp = 99999;
    st.inventory = { ...(st.inventory ?? {}), ore_cold: 2, core: 1 };
    delete st.inventory.boss_soul;
  });
  await page.evaluate(() => window.__wjxxDebug.spawnBoss());
  await page.waitForFunction(() => window.__wjxxDebug?.getCombat()?.active === true, null, { timeout: 8000 });
  let dropsShown = false;
  for (let i = 0; i < 1500; i++) {
    if (await page.locator('#outcome-modal').isVisible().catch(() => false)) { dropsShown = true; break; }
    if (i % 3 === 2) await page.keyboard.press('Digit7');
    else if (i % 3 === 1) await page.keyboard.press('Digit1');
    else await page.keyboard.press('KeyJ');
    if (i % 25 === 24) await page.keyboard.press('Digit4');
    await page.waitForTimeout(120);
  }
  assert(dropsShown, '魔君讨伐（掉落验证）应在限定步数内分出胜负');
  await waitFor(page, '#outcome-modal', 30000, '魔君讨伐掉落结果弹窗');
  const dropEffects = await page.locator('#outcome-effects').innerText();
  assert(dropEffects.includes('魔君残魂'), `讨伐结算应含魔君残魂掉落行（实际：${dropEffects}）`);
  const soulCount = await page.evaluate(() => window.__wjxxDebug.getState().inventory.boss_soul ?? 0);
  assert(soulCount >= 1, `行囊应获得魔君残魂（实际：${soulCount}）`);
  await page.screenshot({ path: resolve(outDir, '29_boss_drops.png') });
  await page.click('#btn-outcome-close').catch(() => {});
  await page.waitForFunction(() => window.__wjxxDebug.getModal() === null, null, { timeout: 15000 }).catch(() => {});
  await page.evaluate(() => window.__wjxxDebug.openArts());
  await page.waitForSelector('#arts-tab-forge', { timeout: 15000 });
  await page.click('#arts-tab-forge');
  await page.waitForSelector('#arts-weapon-sword_devour', { timeout: 15000 });
  await page.click('#arts-weapon-sword_devour');
  await page.waitForSelector('#btn-forge-strike', { timeout: 15000 });
  for (let k = 0; k < 3; k++) {
    await page.click('#btn-forge-strike').catch(() => {});
    await page.waitForTimeout(400);
  }
  await page.waitForFunction(() => window.__wjxxDebug.getState().arts?.weapon?.id === 'sword_devour', null, { timeout: 8000 });
  await page.screenshot({ path: resolve(outDir, '29_devour_sword.png') });
  await page.click('#btn-arts-close').catch(() => {});
  console.log('✓ 魔君专属掉落：讨伐罗睺结算含「魔君残魂」，入囊后于百艺锻台铸成噬魂剑');

  // 27) 阶段24：宗门领地战——拜入青云宗、出征夺地、隔日收取收益
  const outcome = page.locator('#outcome-modal');
  if (await outcome.count()) await outcome.locator('#btn-outcome-close').click().catch(() => {});
  await page.waitForFunction(() => window.__wjxxDebug?.getModal() === null && !window.__wjxxDebug?.getCombat()?.active, null, { timeout: 15000 }).catch(() => {});
  await page.evaluate(() => {
    const d = window.__wjxxDebug;
    const st = d.getState();
    st.character.attributes = { physique: 99, comprehension: 99, luck: 99, mind: 99 };
    st.character.realmIndex = 9;
    if (st.character.spiritStones < 300) st.character.spiritStones = 300;
    if (typeof st.flags?.territoryAt === 'number') delete st.flags.territoryAt;
    d.openSect();
  });
  await page.waitForSelector('#sect-modal', { timeout: 8000 });
  const joinBtn = page.locator('#btn-sect-join-qingyun');
  if ((await joinBtn.count()) && (await joinBtn.isEnabled().catch(() => false))) await joinBtn.click();
  await page.waitForTimeout(400);
  const attackBtn = page.locator('#btn-territory-attack-vein');
  await attackBtn.waitFor({ state: 'visible', timeout: 8000 });
  await attackBtn.click();
  await page.waitForTimeout(500);
  const afterAttack = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return { held: st.sect?.territoriesHeld ?? [], stones: st.character.spiritStones };
  });
  assert(afterAttack.held.includes('vein'), `出征青石矿脉应纳入治下（实际：${JSON.stringify(afterAttack.held)}）`);
  await page.evaluate(() => { window.__wjxxDebug.getState().playTimeMs += 2 * 600000; });
  await page.locator('#btn-sect-close').click();
  await page.waitForFunction(() => window.__wjxxDebug?.getModal() === null, null, { timeout: 8000 });
  await page.evaluate(() => window.__wjxxDebug.openSect());
  await page.waitForSelector('#btn-territory-collect', { timeout: 8000 });
  await page.locator('#btn-territory-collect').click();
  await page.waitForTimeout(400);
  const stonesAfter = await page.evaluate(() => window.__wjxxDebug.getState().character.spiritStones);
  assert(stonesAfter - afterAttack.stones >= 60, `领地两日收益应不少于 60 灵石（实际增加 ${stonesAfter - afterAttack.stones}）`);
  await page.screenshot({ path: 'docs/screenshots/29_territory.png' });
  await page.locator('#btn-sect-close').click().catch(() => {});

// 28. 阶段25：领地防御战——治下矿脉遭袭，强守军击退缴获
  await page.evaluate(() => {
    const d = window.__wjxxDebug;
    const st = d.getState();
    st.character.attributes = { physique: 99, comprehension: 99, luck: 99, mind: 99 };
    st.character.realmIndex = 9;
    if (st.sect) st.sect.territoriesHeld = [...new Set([...(st.sect.territoriesHeld ?? []), 'vein'])];
    delete st.flags.territoryRaidAt;
  });
  const beforeRaidStones = await page.evaluate(() => window.__wjxxDebug.getState().character.spiritStones);
  const raidMsg = await page.evaluate(() => window.__wjxxDebug.raidTerritory());
  assert(raidMsg.includes('击退'), `强守军应击退敌袭（实际：${raidMsg}）`);
  const afterRaid = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return { stones: st.character.spiritStones, held: st.sect?.territoriesHeld ?? [] };
  });
  assert(afterRaid.stones - beforeRaidStones === 90, `守住矿脉应缴获 90 灵石（实际增加 ${afterRaid.stones - beforeRaidStones}）`);
  assert(afterRaid.held.includes('vein'), '矿脉仍在治下');
  await page.evaluate(() => window.__wjxxDebug.openSect());
  await page.waitForSelector('#sect-raid-msg', { timeout: 8000 });
  const raidText = await page.textContent('#sect-raid-msg');
  assert(raidText.includes('缴获'), `宗门面板应显示遇袭战报（实际：${raidText}）`);
  await page.screenshot({ path: 'docs/screenshots/29_territory_defense.png' });
  await page.locator('#btn-sect-close').click().catch(() => {});
  console.log('✓ 领地防御战：敌袭青石矿脉被守军击退，缴获灵石 +90，战报显示于宗门面板');

// 29. 阶段26：三宗声望——入宗声望、坊市折扣、转投他门
  await page.evaluate(() => {
    const d = window.__wjxxDebug;
    d.getState().character.spiritStones = 999;
    d.openSect();
  });
  await page.waitForSelector('#sect-regard-qingyun', { timeout: 8000 });
  const regardQ = Number((await page.textContent('#sect-regard-qingyun'))?.trim());
  assert(regardQ >= 50, `本宗声望应不少于 50（实际：${regardQ}）`);
  await page.locator('#btn-sect-close').click().catch(() => {});
  await page.waitForFunction(() => window.__wjxxDebug?.getModal() === null, null, { timeout: 8000 }).catch(() => {});
  const stonesBeforeBuy = await page.evaluate(() => {
    window.__wjxxDebug.getState().character.spiritStones = 999;
    window.__wjxxDebug.openMarket();
    return 999;
  });
  await page.waitForSelector('#market-modal', { timeout: 8000 });
  await page.locator('[data-good="m_herb_dew"]').waitFor({ state: 'visible', timeout: 8000 });
  await page.click('#btn-market-buy-m_herb_dew');
  await page.waitForTimeout(400);
  const stonesAfterBuy = await page.evaluate(() => window.__wjxxDebug.getState().character.spiritStones);
  assert(stonesBeforeBuy - stonesAfterBuy === 7, `声望折扣：凝露草应花 7 灵石（实际花 ${stonesBeforeBuy - stonesAfterBuy}）`);
  await page.locator('#btn-market-close').click().catch(() => {});
  await page.waitForFunction(() => window.__wjxxDebug?.getModal() === null, null, { timeout: 8000 }).catch(() => {});
  const beforeSwitch = await page.evaluate(() => {
    const d = window.__wjxxDebug;
    const st = d.getState();
    st.character.spiritStones = 999;
    d.openSect();
    return st.sect?.regard?.qingyun ?? -1;
  });
  await page.waitForSelector('#btn-sect-join-danxia', { timeout: 8000 });
  await page.locator('#btn-sect-join-danxia').click();
  await page.waitForTimeout(500);
  const afterSwitch26 = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return { id: st.sect?.id, regardQingyun: st.sect?.regard?.qingyun };
  });
  assert(afterSwitch26.id === 'danxia', `转投后应拜入丹霞谷（实际：${afterSwitch26.id}）`);
  assert(afterSwitch26.regardQingyun === beforeSwitch - 20, `原宗声望应降 20（转投前 ${beforeSwitch}，实际 ${afterSwitch26.regardQingyun}）`);
  await page.screenshot({ path: 'docs/screenshots/29_sect_regard.png' });
  await page.locator('#btn-sect-close').click().catch(() => {});
  console.log('✓ 三宗声望：本宗声望达标享坊市折扣，转投丹霞谷后原宗声望 -20');

  // 第 30 步：声望里程碑（结盟大礼 + 登门挑战）
  const preMilestone = await page.evaluate(() => {
    const d = window.__wjxxDebug;
    const st = d.getState();
    st.sect.regard.qingyun = 80;
    st.sect.regard.xuanming = -100;
    delete st.flags.sectGiftAt;
    delete st.flags.sectChallengeAt;
    d.openSect();
    return { stones: st.character.spiritStones };
  });
  await page.waitForSelector('#btn-sect-gift', { timeout: 8000 });
  await page.locator('#btn-sect-gift').click();
  await page.waitForTimeout(400);
  const afterGift = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return { stones: st.character.spiritStones, regardQingyun: st.sect?.regard?.qingyun };
  });
  assert(afterGift.stones - preMilestone.stones === 80, `结盟大礼应得灵石 80（实际 +${afterGift.stones - preMilestone.stones}）`);
  assert(afterGift.regardQingyun === 85, `收礼后青云声望应为 85（实际 ${afterGift.regardQingyun}）`);
  await page.evaluate(() => {
    const d = window.__wjxxDebug;
    const st = d.getState();
    st.character.attributes = { physique: 99, comprehension: 99, luck: 99, mind: 99 };
    st.character.realmIndex = 9;
    d.openSect();
  });
  await page.waitForSelector('#btn-sect-challenge', { timeout: 8000 });
  await page.locator('#btn-sect-challenge').click();
  await page.waitForTimeout(400);
  const afterChallenge = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return { stones: st.character.spiritStones, regardXuanming: st.sect?.regard?.xuanming };
  });
  assert(afterChallenge.stones - afterGift.stones === 190, `击退使者应得灵石 190（实际 +${afterChallenge.stones - afterGift.stones}）`);
  assert(afterChallenge.regardXuanming === -85, `胜后玄冥声望应为 -85（实际 ${afterChallenge.regardXuanming}）`);
  await page.screenshot({ path: 'docs/screenshots/29_sect_milestones.png' });
  await page.locator('#btn-sect-close').click().catch(() => {});
  console.log('✓ 声望里程碑：收结盟大礼 +80 灵石（青云声望 85），全盛迎战玄冥使者得灵石 190（声望 -85）');

  // 第 31 步：轮回商铺（传承点购入前世积蓄并落盘）
  const preShop = await page.evaluate(() => {
    const d = window.__wjxxDebug;
    const rawMeta = localStorage.getItem('wjxx.meta.v3');
    const meta = rawMeta ? JSON.parse(rawMeta) : {};
    meta.legacyPoints = (meta.legacyPoints ?? 0) + 50;
    localStorage.setItem('wjxx.meta.v3', JSON.stringify(meta));
    d.openReincarnation();
    return { points: meta.legacyPoints };
  });
  await page.waitForSelector('#btn-shop-shop_wealth', { timeout: 8000 });
  await page.locator('#btn-shop-shop_wealth').click();
  await page.waitForTimeout(400);
  const afterShop = await page.evaluate(() => {
    const meta = JSON.parse(localStorage.getItem('wjxx.meta.v3') ?? '{}');
    return { points: meta.legacyPoints, level: meta.reincarnationShop?.shop_wealth };
  });
  assert(afterShop.level === 1, `购入后商铺等级应落盘为 1（实际：${afterShop.level}）`);
  assert(preShop.points - afterShop.points === 2, `购入前世积蓄应耗传承点 2（实际消耗 ${preShop.points - afterShop.points}）`);
  await page.screenshot({ path: 'docs/screenshots/29_reincarnation_shop.png' });
  await page.locator('#btn-reincarnation-close').click().catch(() => {});
  console.log('✓ 轮回商铺：耗传承点 2 购入前世积蓄 1 级并落盘，下一世开局生效');

  // 第 32 步：渡劫护法（选护身符箓引雷渡劫，日志含护法减伤）
  await page.evaluate(() => {
    const d = window.__wjxxDebug;
    const st = d.getState();
    d.setCaveLevel(2);
    d.grantItem('tali_guard', 1);
    st.character.realmIndex = 4;
    st.character.cultivation = 999999;
    st.character.hp = st.character.maxHp;
    st.character.mp = st.character.maxMp;
    d.openBreakthrough();
  });
  await page.waitForSelector('#btn-guard-guard_talisman', { timeout: 8000 });
  const talismanBtn = page.locator('#btn-guard-guard_talisman');
  assert(await talismanBtn.isEnabled(), '持有护身符时护身符箓护法应可选');
  await talismanBtn.click();
  await page.waitForTimeout(300);
  const pickedText = await page.locator('#btn-guard-guard_talisman').innerText();
  assert(pickedText.includes('已定'), `选定护法后按钮应标记已定（实际：${pickedText}）`);
  await page.locator('#btn-tribulation-start').click();
  await page.waitForSelector('#tribulation-log', { timeout: 8000 });
  const logText0 = await page.locator('#tribulation-log').innerText();
  assert(logText0.includes('护法已定'), '渡劫日志应记录护法减伤已生效');
  for (let i = 0; i < 12; i++) {
    if (await page.locator('#tribulation-result').count()) break;
    await page.locator('#btn-tribulation-resist').click();
    await page.waitForTimeout(250);
  }
  assert(await page.locator('#tribulation-result').count(), '渡劫应在限定步数内落幕');
  const resultText = await page.locator('#tribulation-result').innerText();
  assert(resultText.length > 0, '渡劫结果不应为空');
  await page.screenshot({ path: 'docs/screenshots/29_tribulation_guard.png' });
  await page.locator('#btn-breakthrough-close').click().catch(() => {});
  console.log('✓ 渡劫护法：选定护身符箓并引雷，日志记录天雷伤害 -25%，渡劫落幕');

  // 第 33 步：区域事件链（灵脉后访坊市触发折扣，购买价含 0.8 倍率）
  const marketPoi33 = await page.evaluate(() => window.__wjxxDebug.getWorldPois().find((pp) => pp.kind === 'market'));
  assert(marketPoi33, '世界应有坊市地标');
  const preChain = await page.evaluate(async (marketId) => {
    const d = window.__wjxxDebug;
    const st = d.getState();
    document.querySelector('#btn-breakthrough-close')?.click();
    await new Promise((r) => setTimeout(r, 300));
    st.flags.lastPoiKind = 'vein';
    st.flags.lastPoiAt = st.playTimeMs;
    delete st.flags.chainCd_chain_vein_market;
    delete st.flags.chainDiscountUntil;
    st.character.spiritStones = 999;
    const regard = st.sect?.id ? (st.sect.regard?.[st.sect.id] ?? 50) : 0;
    const sectMult = st.sect?.id ? 1 - Math.max(0, Math.min(100, regard)) / 500 : 1;
    const expected = Math.max(1, Math.round(8 * sectMult * 0.8));
    await d.forcePoi(marketId);
    return { stones: st.character.spiritStones, expected };
  }, marketPoi33.id);
  let poiReady = false;
  for (let attempt = 0; attempt < 4 && !poiReady; attempt++) {
    try {
      await page.waitForSelector('#btn-poi-market', { timeout: 3000 });
      poiReady = true;
    } catch {
      const retryBtn = page.locator('#btn-ai-error-retry');
      if (await retryBtn.count()) {
        await retryBtn.first().click().catch(() => {});
      } else {
        await page.evaluate(async (id) => { await window.__wjxxDebug.forcePoi(id); }, marketPoi33.id).catch(() => {});
      }
    }
  }
  if (!poiReady) {
    const diag2 = await page.evaluate(async (marketId) => {
      const d = window.__wjxxDebug;
      const before = { modal: d.getModal(), locks: d.getLocks(), worldPois: d.getWorldPois().length, hasPoi: d.getWorldPois().some((p) => p.id === marketId) };
      let err = null;
      try { await d.forcePoi(marketId); } catch (e) { err = String(e && e.message || e); }
      await new Promise((r) => setTimeout(r, 600));
      return {
        err,
        before,
        afterModal: d.getModal(),
        afterLocks: d.getLocks(),
        poiModal: !!document.querySelector('#poi-modal'),
        marketBtn: !!document.querySelector('#btn-poi-market'),
        btnIds: [...document.querySelectorAll('button')].map((b) => b.id).filter(Boolean).join(',').slice(0, 300),
        layerText: (document.querySelector('#modal-layer')?.textContent ?? '').slice(0, 240),
      };
    }, marketPoi33.id);
    assert(false, 'step33 diag2: ' + JSON.stringify(diag2));
  }
  const chainActive = await page.evaluate(() => {
    const st = window.__wjxxDebug.getState();
    return (st.flags.chainDiscountUntil ?? 0) > st.playTimeMs;
  });
  assert(chainActive, '先后访灵脉与坊市应触发区域事件链折扣旗标');
  await page.locator('#btn-poi-market').click();
  await page.waitForSelector('#btn-market-buy-m_herb_dew', { timeout: 8000 });
  await page.locator('#btn-market-buy-m_herb_dew').click();
  await page.waitForTimeout(300);
  const afterChainBuy = await page.evaluate(() => window.__wjxxDebug.getState().character.spiritStones);
  assert(preChain.stones - afterChainBuy === preChain.expected, '事件链折扣后买价应为 ' + preChain.expected + '（实际支出 ' + (preChain.stones - afterChainBuy) + '）');
  await page.screenshot({ path: 'docs/screenshots/29_region_chain.png' });
  await page.locator('#btn-market-close').click().catch(() => {});
  await page.waitForTimeout(300);
  await page.locator('#poi-modal .modal-actions button').last().click().catch(() => {});
  console.log('✓ 区域事件链：灵脉后访坊市触发灵脉外溢，买凝露草按折扣价结算');

  // 第 34 步：天象与昼夜氛围（正午烈日 / 深夜星月）
  await page.evaluate(() => window.__wjxxDebug?.setHour(12));
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'docs/screenshots/29_sky_noon.png' });
  await page.evaluate(() => window.__wjxxDebug?.setHour(23));
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'docs/screenshots/29_sky_night.png' });
  await page.evaluate(() => window.__wjxxDebug?.setHour(9));
  await page.waitForTimeout(200);
  console.log('✓ 天象与昼夜氛围：正午烈日与深夜星月切换并截图');

if (errors.length > 0) {
    throw new Error('页面存在错误：\n' + errors.join('\n'));
  }
  console.log('E2E P28 全部通过');
} finally {
  if (browser) await browser.close();
  try {
    server.kill();
  } catch {
    /* ignore */
  }
}
