# 工程流程 · 万劫问仙

> 版本 v1.0 ｜ 2026-12-28

## 一、开发节奏（铁律）

用户明确要求：**不要随意直接开工，要有思考、有准备，积极利用资源、技术、网络。**

因此每个阶段严格执行「四步走」：

1. **想清楚**：明确本轮要解决什么问题、验收标准是什么、涉及哪些文件。
2. **查资料**：能查文档/竞品/资料就先查，不凭记忆瞎写。
3. **写计划**：在 `docs/ROADMAP.md` 或任务清单里落条目，列出改动点。
4. **动手 + 验证**：小步实现，跑类型检查、单测、构建、E2E，确认后再提交。

> 允许在同一里程碑内连续推进小任务，但每个里程碑开始前必须先给出计划摘要与验收标准；里程碑之间的切换必须先汇报、等确认（或用户明确授权继续）。

## 二、目录与文档

```
wanjie-wenxian/
  docs/
    CHARTER.md    项目章程（定位、支柱、范围、成功标准）
    DESIGN.md     设计文档（世界观、系统、UI、架构）
    ROADMAP.md    路线图（里程碑与任务）
    WORKFLOW.md   本文件
    DECISIONS.md  决策记录（ADR 简版）
    PROGRESS.md   进度台账（每次会话更新）
  src/
    core/         纯规则内核
    content/      事件与文案数据
    ui/           Phaser 场景与组件
    ai/           AI 提案与校验
  tests/          单元测试
  scripts/        模拟与冒烟脚本
```

## 三、分支与提交

- 主分支 `main`，小步提交，提交信息用中文，格式：`type: 描述`（feat/fix/docs/test/chore/refactor/balance）。
- 每个里程碑结束时打 tag：`m0`, `m1`…
- 不提交 `node_modules/`、`dist/`、临时文件。
- 未经用户明确要求，不执行 `git push`；本地 commit 照常。

## 四、质量门禁（每次提交前）

1. `npx tsc --noEmit` 无错误
2. `npm run test`（vitest）全绿
3. `npm run build` 成功
4. 涉及 UI 时：`node scripts/e2e_smoke.mjs` 通过且无 console error
5. 涉及数值时：`node scripts/simulate.mjs` 输出关键分布，无回归

## 五、测试策略

- **规则内核**：纯函数单测（RNG 确定性、境界表、突破公式、事件抽取、战斗结算、存档往返）。
- **内容校验**：测试遍历所有事件模板，确保选项有结果、引用存在、数值在范围。
- **模拟**：无头跑 N 局（不同策略），输出境界分布、平均寿元、死因分布，用于平衡调优。
- **E2E**：Playwright 启动 dev server，点过标题页 → 开局 → 若干事件 → 存档/读档，截图并断言无错误。

## 六、决策记录（ADR）

重大决策写入 `docs/DECISIONS.md`，格式：日期 / 决策 / 理由 / 备选方案 / 影响。

## 七、会话交接

每次会话结束前更新 `docs/PROGRESS.md`：完成了什么、验证结果、下一步、遗留问题。新会话开始先读 CHARTER/DESIGN/ROADMAP/WORKFLOW/PROGRESS 再动手。

## 八、资源利用

- 依赖版本以 npm registry 实际查询为准，不凭记忆。
- 设计参考公开资料（竞品分析、修仙小说设定蒸馏），在文档中注明来源。
- 优先使用成熟库（Phaser、Vitest、Playwright），不自造轮子。
