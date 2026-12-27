# 进度台账 · 万劫问仙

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
