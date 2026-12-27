# P4 方案 · 事件导演与内容

> 状态：✅ 完成（tag p4）｜ 2026-12-28
> 上游：`docs/MASTERPLAN.md` 五「事件导演」、六「阶段路线」P4

## 目标
让事件池从「按权重抽」升级为「有节奏、有因果、有分级」的叙事导演：紧张度驱动、冷却与保底、心魔/天劫/宗门/因果事件进入池子，补到 30+ 模板与 10+ 结局，并把公示骰结果在 UI 里展示出来。

## 范围（只做 P4）
1. **导演状态**（`GameState` 新增，存档 v5）：
   - `tension: number`（0–100，每月衰减 5；事件结算按严重度加：calm +0、stir +6、storm +16，夹在 0–100）
   - `lastSeverity: Severity | null`（`'calm' | 'stir' | 'storm'`）
   - `recentEvents: string[]`（最近 8 个模板 id，防重）
   - `calmStreak: number`（连续 calm 次数，硬规则用）
2. **分级映射**：`daily→calm`，`adventure|sect→stir`，`crisis|heart_demon|tribulation→storm`。
3. **权重公式**（`pickEvent`）：
   - 基础 `weight × tileMatch(2.0/0.25) × eventWeightBias`
   - 导演修正：`× (1 + tension/100 * 0.8)`（紧张度越高，storm 权重越高：storm 额外 `× (1 + tension/50)`，calm 在 tension>60 时 `× 0.6`）
   - 心魔匹配：`heart_demon` 类在 `heartDemon ≥ 40` 时 `× 2`；`tribulation` 类在 `canBreakthrough` 时 `× 2`
   - 因果匹配：`state.karma` 中有未兑现且 `dueTurn <= turn` 的条目时，`karma` 类模板（tag `karma`）`× 2.5`
   - 模板可加 `tags?: string[]`（`karma` / `heart_demon` / `sect` / `tribulation`）
4. **硬规则**：
   - 同模板冷却 ≥ 6 月（已有 `EVENT_COOLDOWN`，保留）
   - 连续 2 个 calm 后，下一个至少是 stir（过滤时排除 calm）
   - 不允许连续 2 个 storm：若 `lastSeverity === 'storm'`，下一抽排除 storm
   - 致死事件（任一选项 `success.death` 或 `failure.death`）必须至少有一个无 death 的选项 —— 内容校验测试强制
   - 平静保底：若 `turn - 上次事件 turn ≥ 8`（`state.lastEventTurn`），下一次游历必出事件（wander 概率临时提升为 100%）
5. **模板扩充到 30+**（`src/content/events.ts`）：在现有 12 个基础上新增 ≥18 个：
   - `sect`（3）：宗门招徒、外门杂役、长老考校（stir）
   - `heart_demon`（3）：心魔低语、旧事重演、走火入魔（storm，触发需 heartDemon 或 flag）
   - `tribulation`（3）：炼气小劫、筑基风火劫、金丹雷劫（storm，minRealm 对应）
   - `crisis`（3）：仇家寻仇（karma tag）、妖兽围村、秘境塌陷（storm，均含保命选项）
   - `adventure`（3）：古修洞府、残卷秘法、灵泉洗髓（stir）
   - `daily`（3）：坊市听书、帮人寻物、山雨欲来（calm）
   - 每个选项 `hint` 写清数值与风险；所有模板至少 2 个合法选项。
6. **结局系统**（`src/content/endings.ts` + `src/core/endings.ts`）：
   - 10+ 结局，按 priority 从高到低取第一个 `condition(state)` 为真者：
     - `ascended` 飞升（realmId 9 且成功渡劫，或 realmId≥9 且 age≥lifespan）
     - `immortal` 长生久视（realmId ≥ 7 寿终）
     - `grandmaster` 一代宗师（realmId ≥ 5 寿终）
     - `nascent` 元婴老祖（realmId === 4 寿终）
     - `core` 金丹真人（realmId === 3 寿终）
     - `foundation` 筑基修士（realmId === 2 寿终）
     - `qi` 炼气散修（realmId === 1 寿终）
     - `mortal` 凡尘一梦（realmId === 0 寿终）
     - `demon` 心魔反噬（deathReason 含「心魔」）
     - `karma` 因果缠身（karma 未兑现 ≥ 8 且寿终）
     - `slayer` 杀劫加身（心魔 ≥ 80 且寿终）
   - 死亡结算时写入 `state.endingId`，`renderDeath` 展示结局标题与描述。
7. **公示骰 UI**：在事件面板结算后（`lastResolution` 存在时）于中栏底部或右栏展示最近一次掷骰：`D100=xx + 加值=xx ≥ DCxx 成功/失败`；`renderIdle` 底部显示最近一次结算摘要。
8. **存档 v5**：`SAVE_VERSION=5`、`SAVE_KEY='wanjie-save-v5'`；v4→v5 迁移补 `tension=0, lastSeverity=null, recentEvents=[], calmStreak=0, lastEventTurn=state.turn`；兼容读旧键。
9. **测试与模拟**：
   - `tests/storyteller.test.ts`：导演状态推进、连续 calm 强制 stir、连续 storm 禁止、紧张度衰减、权重偏向（心魔/因果）、结局判定、v4→v5 迁移。
   - `tests/content.test.ts`：30+ 模板、每个模板 ≥2 选项、致死模板含保命选项、所有 `check.attr`/`requires` 合法。
   - `scripts/simulate.mjs`：输出 20 回合重复率（窗口内同模板出现次数占比）与结局分布；验收重复率 <25%。
   - E2E：事件结算后公示骰可见、死亡面板显示结局。
10. **文档**：更新 `ROADMAP.md` P4 状态、`PROGRESS.md`、`MASTERPLAN.md` 阶段表。

## 改动文件
- `src/core/types.ts`（GameState 新字段、`Severity`、`EventTemplate.tags`）
- `src/core/constants.ts`（SAVE_VERSION=5、导演常量）
- `src/core/engine.ts`（pickEvent 导演权重、tension/calmStreak/recentEvents 推进、endings 调用）
- `src/core/storyteller.ts`（新增：severityOf、tension 更新、导演过滤与权重函数）
- `src/core/endings.ts`（新增：结局判定）
- `src/content/events.ts`（30+ 模板）、`src/content/endings.ts`（10+ 结局）
- `src/core/save.ts`（v5 迁移）
- `src/ui/GameScene.ts`（公示骰展示、死亡结局展示）
- `tests/storyteller.test.ts`、`tests/content.test.ts`、`scripts/simulate.mjs`、`scripts/e2e_smoke.mjs`
- `docs/ROADMAP.md`、`docs/PROGRESS.md`、`docs/MASTERPLAN.md`

## 验收
- [x] `npx tsc --noEmit` 通过
- [x] `npm run test` 全绿（含新增 storyteller/content 测试，78/78）
- [x] `npm run build` 成功
- [x] `node scripts/e2e_smoke.mjs` 通过、无 console error、截图审阅（含 `04b_resolution.png` 公示骰）
- [x] `node scripts/simulate.mjs 1000` 无崩溃，20 回合重复率 9.9% <25%，结局分布合理
- [x] 提交并打 tag `p4`

## 验收记录（1000 局 balanced，seed 起点随机）
- 境界到达率：筑基 72% / 结丹 30% / 元婴 16% / 化神 5%（目标 65–75% / 30–40% / 12–18% / 4–6%，全部达标）
- 结局分布：炼气散修 269、筑基修士 416、金丹真人 134、元婴老祖 113、一代宗师 48、因果缠身 20
- 平均寿元 282 岁、平均事件 1217 条；因果兑现率 98%；20 回合重复率 9.9%
- 顺带修复：P3 遗留的赠礼无冷却（`SOCIAL_GIFT_COOLDOWN=6`）、数值失衡（修为需求重标定）

## 不做
战斗、法诀/灵宝/灵兽、宗门系统、传承点消费（P5–P7）。
