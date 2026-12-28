# P8 · 表现打磨 计划

> 目标：把「能玩」打磨成「玩得舒服」——动效、音效、引导、设置、移动端适配。
> 对应 MASTERPLAN 表 P8 行：交付 动效、音效、引导、设置、移动端适配；验收 E2E 无错；截图审阅。

## 一、范围与不变量

- 规则内核不动（`src/core/` 除 `save.ts` 的 `sanitizeSettings` 与 `types.ts` 的 `GameSettings` 外不改）；所有表现层改动在 `src/ui/` 与少量 `core/save.ts`。
- 现有 E2E（smoke/social/combat/sect/reincarnation）全部继续通过；新增 `scripts/e2e_polish.mjs`（端口 5195）。
- 不新增 npm 依赖：音效用 Web Audio 合成（零资源），动效用 Phaser 补间；移动端适配用 CSS + `Phaser.Scale.RESIZE` 可选，优先保证现有 1280×720 坐标不变。

## 二、改动文件清单

### 1. 设置（补齐「天机设置」空按钮）
- `src/core/types.ts`：`GameSettings` 保持四字段（`sound`、`fontSize`、`aiProposalEnabled`、`showSeed`），新增 `sanitizeSettings(raw)` 放在 `src/core/save.ts`。
- `src/core/save.ts`：新增 `sanitizeSettings`（过滤非法 `fontSize`、非布尔字段回落默认）；`loadSettings` 走 sanitize。
- 新建 `src/ui/SettingsModal.ts`：在标题页与游戏页内弹出设置面板（音效 开/关、字号 小/中/大、显示种子 开/关、AI 提案 开/关），改动立即 `saveSettings` 并触发事件/回调刷新；面板位置避开现有按钮：标题页在 (380,150,520,400)，游戏页在 (420,180,440,360)。
- `src/ui/TitleScene.ts`：`i === 2` 天机设置按钮打开 `SettingsModal`；标题页显示种子（`showSeed` 时）与版本号小字。
- `src/ui/GameScene.ts`：左栏新增小按钮「设置」（或顶栏点击）打开设置；`showSeed` 打开时顶栏/日志标题旁显示 `种子 xxxxx ✔`。

### 2. 音效（Web Audio 合成，零资源）
- 新建 `src/ui/sfx.ts`：`playSfx(name)` 合成短音（`click` 点击、`step` 移动、`success` 成功、`fail` 失败、`breakthrough` 突破、`combat` 战斗、`death` 死亡、`coin` 灵石）；静默处理 `AudioContext` 不可用（Node/无交互）；读取 `loadSettings().sound` 决定开关，首次用户手势后解锁 AudioContext。
- 在 `GameScene` 各行动回调、事件结算、战斗回合、突破、死亡、按钮点击处调用；在 `makeButton` 的点击里调用 `click`（通过重入保护避免设置面板里关音效后无回执）。
- 音效开关在设置面板可即时验证：`window.__wanjie.settings` 暴露当前 settings（只读钩子供 E2E）。

### 3. 动效
- `src/ui/GameScene.ts`：
  - 行动按钮点击后短暂按压缩放（`scale 0.96→1` 60ms）与行动栏淡入（`alpha 0→1` 120ms，仅对新建按钮容器）。
  - 数值变化反馈：`renderTop` 检测 `spiritStones`/`cultivation`/`energy` 变化时对对应文本做 200ms 金色闪动（不改变布局与状态）。
  - 事件选项悬停 `fill` 过渡（已有即时换色，补 tween 180ms）；选择后选项容器淡出 120ms 再 `renderAll` 风险：直接 `renderAll` 会销毁容器，所以用 `scene.tweens.add` 前先 `this.time.delayedCall(120, ...)` 风险：现有 E2E 等 200-300ms，120ms 偏紧；改为**不延迟状态变更**，选后立即 `renderAll`，仅在新建面板播放淡入（alpha 0→1 180ms）。
  - 战斗受击飘字 `-N` 与己方受损飘字（在 `renderCombat` 根据 `cs.log` 末尾解析；或战斗动作回调里读取前后 `enemy.hp` 差）。
  - 突破成功粒子（`renderBreakthroughFlash` 内 `this.add.particles` 用 Phaser 3.60+ API 或简单多矩形补间；避免启动耗时）。
- `src/ui/TitleScene.ts`：标题星河微闪（定时 alpha 呼吸）或云缓慢漂移（只在标题场景，不增加 E2E 负载）。
- 动效必须在 `config` 或场景层可降级：若 `window.matchMedia('(prefers-reduced-motion: reduce)').matches` 则跳过 tween。

### 4. 引导
- 新建 `src/ui/guide.ts`：轻量引导状态机（纯数据 + 文案），按条件返回一条当前提示：如「本月还有精力：打坐修炼」「修为已满：点击『冲击炼气』」「去城镇坊市买法诀」「入宗可领宗门任务」「点击相邻地格移动」。
- 在 `GameScene.renderIdle` 顶部或行动栏上方以金色小字展示当前提示；首次进入游戏（`state.stats.eventsResolved === 0` 且 `state.month === 1`）显示置顶提示。引导不阻塞操作、不写入存档。
- 死亡/轮回到新世后行动区恢复：`reincarnate` 后 `renderAll` 已有状态；确认 `setActionButtons` 在 `dead=false` 时执行。

### 5. 移动端适配
- `index.html`：现有 viewport；增加 `body { touch-action: none; -webkit-tap-highlight-color: transparent; }`；横屏提示（竖屏时显示「请横屏游玩」覆盖层，纯 CSS `@media (orientation: portrait) and (max-width: 900px)`）。
- `src/main.ts`：`scale` 保持 FIT + CENTER_BOTH（自动缩放已适配）；`input: { activePointers: 2 }` 支持触控；确保 `canvas { touch-action: none }`。
- Phaser 点击事件使用 `pointerdown` 已兼容触控；无需改坐标。

### 6. 文档与测试
- `tests/settings.test.ts`：`sanitizeSettings` 各分支、`loadSettings`/`saveSettings` 往返、非法 JSON 回落、无 localStorage 静默降级。
- `scripts/e2e_polish.mjs`：标题页点「天机设置」打开面板→切字号/音效→关闭→开启新世→游戏内打开设置→验证 `window.__wanjie.settings` 变化→行动→引导文本出现→行囊/战斗/事件无错误；截图 `13_settings.png`、`14_guide.png`、`15_mobile_portrait.png`（视口 390×844 竖屏提示）。
- `docs/PROGRESS.md`、`docs/ROADMAP.md`、`docs/MASTERPLAN.md` 更新 P8 完成状态与验收。
- `package.json` 加 `e2e:polish`。

## 三、验收标准（已完成 2026-12-28）

- [x] `npm run typecheck` 通过
- [x] `npm run test` 168/168 通过（含新 settings 测试 8 项）
- [x] `npm run build` 成功
- [x] 现有 5 个 E2E + 新 `e2e_polish` 全部通过且零 console error
- [x] 截图审阅：`13_settings.png`、`14_guide.png`、`15_mobile_portrait.png`、`16_settings_in_game.png`
- [x] 提交并打 tag `p8`

## 四、实施顺序

1. 设置内核与设置面板（标题 + 游戏）
2. 音效模块与场景接入
3. 动效（淡入、闪动、飘字、标题微动）
4. 引导
5. 移动端适配与 CSS
6. 测试、E2E、文档与提交
