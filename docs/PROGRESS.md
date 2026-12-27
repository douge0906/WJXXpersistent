# 进度台账 · 万劫问仙

## 2026-12-28 · 会话 1（新工程）

### 已完成
- 清理旧工程 `D:\workdsh\xiuxian-pixel`（残留空目录已删除/待删，内容已清空）。
- 建立新工程 `D:\workdsh\wanjie-wenxian`：git init、docs/。
- 完成竞品研究（鬼谷八荒、觅长生、人生重开模拟器、Reigns、GitHub 修仙模拟器项目），要点记录在 DECISIONS。
- 编写文档：
  - `docs/CHARTER.md`（定位、支柱、范围、成功标准、里程碑、风险）
  - `docs/DESIGN.md`（世界观、境界、属性、循环、公示骰、事件、战斗、宗门、心魔因果、轮回、UI、视觉、架构、存档）
  - `docs/ROADMAP.md`（M0–M5 任务与验收）
  - `docs/WORKFLOW.md`（四步走节奏、门禁、测试策略、交接）
  - `docs/DECISIONS.md`（技术选型等 ADR）
- 工程脚手架：`package.json`、`vite.config.ts`、`tsconfig.json`，`npm install` 完成（0 vulnerabilities，esbuild 可用 0.28.2）。
- 依赖确认：phaser 3.90.0、vite 7.3.8、typescript 5.9.3、vitest 5.1.2、playwright 1.66.1。

### 验证
- 暂无（代码尚未开始）。

### 下一步（M0 剩余）
- [ ] `index.html`、`src/main.ts` 最小启动
- [ ] `src/core/`：types、constants、rng + 单测
- [ ] `src/ui/`：TitleScene 最小渲染
- [ ] `vite build` / `vitest run` / E2E 冒烟
- [ ] 首次提交并打 tag `m0`
