# P9 · 平衡与发布（计划）

> 目标：用 1000 局批量模拟把主策略达成率调进验收曲线，补上「AI 只提案不裁决」的校验管线，并产出一份可分发构建与使用说明。

## 一、范围

1. **1000 局调参**：对齐 `docs/MASTERPLAN.md` 验收曲线（均衡策略，1000 局）：
   - 筑基 65–75%
   - 结丹 30–40%
   - 元婴 12–18%
   - 化神 4–6%
2. **AI 提案校验管线**：`src/ai/proposal.ts` + `src/ai/index.ts`，实现 `proposal schema → 白名单/范围校验 → 入池（仅已通过提案可被抽取）`，AI 不直接修改 `GameState`。
3. **发布包**：README、版本号、构建校验、产物可分发说明。

## 二、改动文件清单

- `src/core/constants.ts`：调参（`REALMS.cultivationNeeded` / `breakthroughBase` / 灵根速度）。
- `src/ai/proposal.ts`：`EventProposal` 类型、`parseProposal`、`validateProposal`、`registerProposal`、`clearProposals`、`proposalCandidates`。
- `src/ai/index.ts`：导出与设置开关接入（`aiProposalEnabled`）。
- `src/core/storyteller.ts`：`filterCandidates` 允许传入「已校验提案池」；无提案时行为不变（不改现有 RNG 序列）。
- `src/core/engine.ts`：`pickEvent` 在设置开启且有已校验提案时把提案纳入候选池；提案只作为候选模板，结算仍走现有 `applyEffect` 白名单。
- `tests/ai-proposal.test.ts`：schema 解析、白名单拒绝任意字段/未知效果、数值范围、坏提案不入池、合法提案入池后可被抽取、回放一致。
- `scripts/simulate.mjs`：输出曲线验收差值（reach 与目标区间对比），并新增 `balance` 报告。
- `scripts/e2e_smoke.mjs`：回归确认。
- `README.md`：玩法、运行、构建、验证命令、离线分发说明、架构简介。
- `package.json`：版本号 `0.9.0`，必要时加 `e2e` 汇总脚本。
- `src/ui/TitleScene.ts`：版本显示 `构建 v0.9 · 万劫问仙 P9`。
- `docs/PROGRESS.md`、`docs/ROADMAP.md`、`docs/MASTERPLAN.md`：P9 状态与验收记录。

## 三、验收清单

- [x] `npm run typecheck` 通过
- [x] `npx vitest run` 全绿（新增 `tests/ai-proposal.test.ts`）
- [x] `npm run build` 成功，`dist/` 可静态分发（相对路径资源，无外部依赖）
- [x] 1000 局 balanced 模拟：筑基 65–75%、结丹 30–40%、元婴 12–18%、化神 4–6%，无崩溃
- [x] 1000 局 balanced 重复率 ≤ 10%，因果兑现率 ≥ 90%
- [x] 3 流派（剑修/体修/丹修）100 局 avgRealm 极差 < 2；宗门策略无退化
- [x] AI 提案：合法提案可入池，坏提案全部被拒且不改 `GameState`；关闭开关时提案不生效
- [x] 既有 6 个 E2E 全通过且零 console error
- [x] 截图审阅（至少 1 张标题页或主界面新版本号）
- [x] 更新 PROGRESS/ROADMAP/MASTERPLAN，提交并打 tag `p9`

## 四、设计决定

- **AI 不碰状态**：`proposal` 模块只有纯函数；入池后的提案仍被当作普通 `EventTemplate`，结算走 `resolveEventOption` 的 `applyEffect` 白名单，随机仍走 `state.rngCounter` 种子序列。
- **白名单优先**：`Effect` 只允许现有字段；`learnTechnique/gainTreasure/gainBeast/sectJoin` 必须存在于内容表；`attrs` 键必须属于四维；数值逐字段范围校验；文案长度上限；选项 2–4 个且至少一个非 `death`。
- **可回放**：提案入池顺序确定、id 前缀 `ai_`，同种子同入池列表回放结果一致。
- **调参纪律**：只动常数，不写特判；每次改动用 300 局快速测再上 1000 局确认。
- **发布包**：`dist/` 是纯静态站点（`base: './'`），可用任意静态服务器或直接本地预览；README 给出一页式操作与验证命令。
