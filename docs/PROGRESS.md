# 进度台账 · 万劫问仙


## 2026-12-28 · 会话 3（P2 世界地图收尾 + 平衡立项）

### 已完成
- P2 世界地图：`src/core/world.ts`、`moveTo`、灵气倍率、存档 v3 迁移、GameScene 地图面板、E2E 地图断言、`tests/world.test.ts`。
- 补全 12 个事件模板的 `tileTypes`，地点加权分支生效。
- 文档：`docs/plans/P2-world-map.md` 验收全勾、`ROADMAP.md` P1/P2 状态更新。
- 验证：`tsc --noEmit` 通过；`vitest` 40/40；`vite-run build` 成功；`e2e_smoke` OK；模拟 200 局无崩溃（avgAge 922，avgMonths 10866，avgEvents 5460）。
- 提交并打 tag `p2`。

### 发现（待立项处理，先方案后动手）
- 数值严重失衡：200 局模拟 100% 寿终、化神 74%、炼虚 14%，平均 10866 月 / 5460 事件；远超 MASTERPLAN 验收曲线（筑基 65–75%、结丹 30–40%、元婴 12–18%、化神 4–6%）。
- 公示骰 UI（lastRoll/lastResolution）在 GameScene 中尚未渲染，需补回。
- 根因初步：闭关逐月 85% 效率 + 每次 3 精力相当于每月 3 次打坐；修为需求偏低；事件收益偏高。

## 2026-12-28 · 会话 2（P1 收尾）

### 已完成
- P1 代码实现（未提交）：月历/精力/闭关/存档 v2 迁移/像素字体/新场景（23 文件改动）。
- 修复中文换行：`src/ui/widgets.ts` 新增 `cjkWordWrap` 回调（按 Canvas 测宽逐字折行、英文串不拆、行首禁则）与 `wrapStyle(width)`；`GameScene.ts` 7 处、`widgets.ts` 1 处 `wordWrap` 全部替换。
- 字体加载：`src/main.ts` 启动前等待 `document.fonts.ready`（最多 1.5s 超时兜底）。
- 文档：`docs/ROADMAP.md` 重写为 P0–P9 版本，与 `MASTERPLAN.md` 对齐。

### 验证
- `npx tsc --noEmit` 通过。
- `npx vitest run` 26/26 通过。
- `npm run build` 成功（dist 1.25MB / gzip 348KB）。
- `npm run e2e` 通过；`docs/screenshots/03_game_idle.png` 审阅：右栏日志换行正常、无「·」独占行。

### 下一步
- 跑 `npm run simulate` 200 局确认 P1 数值无回归 → 提交 P1 并打 tag `p1`。
- 之后进入 P2：先在 ROADMAP 写清地图方案，再动手。

## 2026-12-28 · 会话 1（新工程）

### 已完成
- 清理旧工程 `D:\workdsh\xiuxian-pixel`。
- 建立新工程 `D:\workdsh\wanjie-wenxian`，git 初始化。
- 竞品研究与文档：`CHARTER.md`、`DESIGN.md`、`ROADMAP.md`、`WORKFLOW.md`、`DECISIONS.md`。
- 依赖安装：phaser 3.90.0 / vite 7.3.8 / typescript 5.9.3 / vitest 5.1.2 / playwright 1.66.1。
- M0 完成并提交（commit b40244b，tag m0）：
  - `index.html`、`src/main.ts`、`src/ui/theme.ts`、`src/ui/TitleScene.ts`
  - `src/core/types.ts`、`constants.ts`、`rng.ts`
  - `tests/rng.test.ts`（6 项全过）
  - `scripts/vite-run.mjs`（解决 Windows 系统临时目录权限问题：TMP/TEMP 指向工程内 `.tmp`）
  - `vite build` 成功（dist 约 1.2MB，gzip 334KB）

### 环境注意
- Windows 下 esbuild 默认用系统 TEMP（`C:\Users\20616\AppData\Local\Temp`）会报 Access is denied；所有 vite 命令统一走 `node scripts/vite-run.mjs`。

### 下一步（M1 可玩核心）
按 ROADMAP M1 计划推进：角色创建、事件池与事件卡、公示骰结算、修炼/突破、寿元与死亡结算、存档读档、标题→游戏→结算流程、E2E 冒烟。
