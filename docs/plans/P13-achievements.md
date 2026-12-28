# P13 · 成就体系与结局线索

## 目标
给轮回长线一个可追的「成就」维度：跨世累计解锁，每个成就奖励传承点；同时在未解锁结局的图鉴页给出达成线索，降低 13 个结局的盲猜成本。

## 设计
- `src/core/achievements.ts`（纯函数、确定性）：
  - `ACHIEVEMENTS: AchievementDef[]`（11 项）：初入红尘 / 筑基有成 / 金丹在腹 / 元婴老祖 / 化神登阶 / 历事百态 / 身经百战 / 宗门弟子 / 情缘牵绊 / 轮回见证 / 因果行者。
  - 条件只读 `GameState` / `MetaProgress`；`evaluateAchievements` 纯函数。
  - `unlockAchievements(meta, ids, state?)` 幂等解锁，返回 `{ meta, unlocked, reward }`，奖励传承点不直接改 `meta.legacyPoints`，由死亡结算统一入账（保持「死亡后 meta.legacyPoints === state.legacyPoints」不变量）。
  - `recordAchievementProgress` 记录数值类成就（历事 / 战斗 / 结局数）历史最大进度；`achievementProgressValue` 供展示。
  - `ENDING_HINTS` 为 13 个结局各给一句达成线索；`endingHintText(id, unlocked)` 未解锁才返回线索。
- 数据：`MetaProgress` 增 `achievements: string[]`、`achievementProgress: Record<string, number>`，加载旧存档时 `normalizeMeta` 兜底清洗（过滤未知 id/重复项、已解锁项进度保底 1）；`mergeMeta` 取并集与逐项最大值。存档版本不变（字段可选、向后兼容）。
- 引擎：`checkDeath` 在 `unlockEnding` 后依次 `recordAchievementProgress` → `evaluateAchievements` → `unlockAchievements`，新解锁奖励加进 `state.legacyPoints` 与 `meta.legacyPoints`，并写死亡日志；`checkDeath` 首行改为 `if (state.phase === 'dead') return;` 修复战斗致死路径不结算的缺陷。
- UI：标题轮回图鉴副标题增加「成就 x/11」，底部展示成就统计；未解锁结局详情显示线索；死亡结算与死亡图鉴同步展示成就统计。

## 验收
- `npm run typecheck`、`npx vitest run` 全绿（新增 `tests/achievements.test.ts` 9 项）。
- `npm run build` 成功；1000 局 balanced `balanceOk=true`。
- `npm run e2e:all` 通过，零 console error；图鉴截图审阅无遮挡。
- 版本 0.13.0；提交并打 tag `p13`。
