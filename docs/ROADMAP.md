# 路线图 · 万劫问仙

> 版本 v2.0 ｜ 2026-12-28 ｜ 与 `MASTERPLAN.md` 的 P0–P13 对齐
> 规则：每阶段开工前先在本文件写「目标 / 改动文件 / 验收」，完成后更新 `PROGRESS.md` 并打 tag。

## 阶段总览

```
P0 基线+可玩核心 → P1 时间与行动力 → P2 世界地图与地点 → P3 NPC与关系账本
→ P4 事件导演与内容 → P5 构筑与战斗 → P6 宗门与势力 → P7 轮回与长线
→ P8 表现打磨 → P9 平衡与发布 → P10 长线深化 → P11 情缘与传承 → P12 事件链 → P13 成就与结局线索 → P14 回放一致性与命令账本
```

---

## P0 · 基线与可玩核心 ✅（tag m1）

**交付**：工程脚手架、规则内核（types/constants/rng/character/engine/save）、12 事件模板、公示骰、突破、死亡结算、存档、标题→角色→游戏→结算流程、E2E 冒烟。

**验收**：单测 20 项全绿；`vite build` 成功；E2E 通过；模拟 200 局无崩溃。

---

## P1 · 时间与行动力 ✅（tag p1）

**目标**：把「1 年 1 回合」改成「1 月 1 回合 + 每月 3 精力 + 闭关快进」，并补齐像素字体、存档 v2 迁移、日志中文换行。

**改动文件**：`src/core/{types,constants,engine,save,character}.ts`、`src/ui/{GameScene,CharacterScene,TitleScene,theme,widgets}.ts`、`src/main.ts`、`scripts/{e2e_smoke,simulate}.mjs`、`tests/engine.test.ts`。

**验收**：
- [x] `npm run typecheck` 通过
- [x] `npm run test` 26/26 通过（含月历/精力/闭关/存档迁移）
- [x] `npm run build` 成功
- [x] `npm run e2e` 通过（月历/精力/事件/闭关断言 + 截图）
- [x] `npm run simulate` 200 局无崩溃
- [x] 中文换行修复（`widgets.ts` `cjkWordWrap` 回调 + `wrapStyle`），截图审阅通过
- [x] 字体就绪后再启动 Phaser（`main.ts` `document.fonts.ready`）
- [x] 提交并打 tag `p1`

---

## P2 · 世界地图与地点 ✅（tag p2）

**目标**：24 格程序化像素地图（地格类型/灵气/危险度）、玩家移动（1 精力/格）、地点加权事件池。

**交付**：`src/core/world.ts`（6×4 地格生成/查询/邻接/灵气倍率/事件权重偏向）、`moveTo`、`cultivationRate` 灵气加成、12 个事件模板全部挂 `tileTypes`、存档 v3 迁移、`GameScene` 地图面板（Graphics 程序化绘制、点击邻格移动、点脚下格游历）、E2E 地图断言、`tests/world.test.ts`。

**验收**：单测 40/40；typecheck/build/e2e 全绿；模拟 200 局无崩溃；截图 `03b_game_map.png` 审阅通过。

---

## P3 · NPC 与关系账本 ✅（tag p3）

**目标**：NPC 生成与月度演化、关系/记忆账本、社交行动、因果兑现。

**验收**：1000 局模拟因果兑现率 ≥70%；存档往返一致。

## P4 · 事件导演与内容 ✅（tag p4）

**目标**：事件导演（权重/冷却/保底）、30+ 模板、心魔/天劫/宗门/因果事件、10+ 结局。

**交付**：`src/core/storyteller.ts`（严重度/紧张度/硬规则/权重）、`src/content/endings.ts`（11 结局）、`src/content/events.ts` 扩到 30 模板、存档 v5 迁移、`GameScene` 公示骰与结局展示、`tests/{storyteller,content}.test.ts`、`scripts/simulate.mjs` 重复率与结局统计；顺带修复赠礼冷却与修为数值标定。

**验收**：单局 20 回合内重复率 9.9% <25%；全部模板有合法选项；1000 局到达率 筑基 72%/结丹 30%/元婴 16%/化神 5%。

## P5 · 构筑与战斗 ✅（tag p5）

**目标**：法诀/灵宝/灵兽/丹药、坊市商店、回合制战斗与 UI。

**交付**：`src/content/items.ts`（法诀 8 / 灵宝 8 / 灵兽 6 / 丹药 6 / 敌人模板）、`src/core/items.ts`（属性汇总/购买/服丹）、`src/core/combat.ts`（回合制战斗：攻击/防御/法诀/丹药/逃跑、灵兽护主、奖励与惩罚）、事件与游历接入战斗、`GameScene` 行囊/坊市/战斗面板、存档 v6 迁移、`tests/{items,combat}.test.ts`、`scripts/e2e_combat.mjs`、三流派模拟。

**验收**：
- [x] `npm run typecheck` 通过
- [x] `npm run test` 107/107 通过
- [x] `npm run simulate 300 balanced` 不回退（筑基 84% / 结丹 36% / 元婴 18% / 化神 4%，重复率 8.1%）
- [x] `npm run simulate 100 styles` 三流派 avgRealm 极差 0.99 < 2
- [x] `npm run build` 成功
- [x] `npm run e2e`、`npm run e2e:social`、`npm run e2e:combat` 全部通过
- [x] 截图审阅：`06_shop.png`、`06b_shop_pill.png`、`07_bag.png`、`08_combat.png`、`08b_combat_result.png`
- [x] 提交并打 tag `p5`

## P6 · 宗门与势力 ✅（tag p6）

**目标**：加入/贡献/晋升/任务/大比、势力演化、势力事件进入导演。

**交付**：`src/content/sects.ts`（5 宗门定义/层级/入门要求/贡献门槛/兑换表/4 任务模板）、`src/core/sect.ts`（宗门纯函数与月度演化：入宗/退出/晋升/捐献/任务/大比/兑换/势力漂移）、`GameScene` 宗门面板（未入宗列表/概况/任务/兑换三页签）与左栏常驻「宗门」按钮、存档 v7 迁移、`src/content/events.ts` 新增 7 个宗门/势力事件模板、导演权重对入宗/势力关系/大比年加权、`tests/sect.test.ts`、`scripts/e2e_sect.mjs`、模拟 `sect` 策略与宗门统计。

**验收**：
- [x] `npm run typecheck` 通过
- [x] `npm run test` 128/128 通过（9 个测试文件）
- [x] `node scripts/run-simulate.mjs 1000 balanced` 不回退（重复率 6.3% < 25%；宗门事件进入导演，sect 类事件 26 万+）
- [x] `node scripts/run-simulate.mjs 100 styles` 三流派 avgRealm 2.76 / 3.48 / 2.29，极差 1.19 < 2
- [x] `node scripts/run-simulate.mjs 100 sect` 宗门路径可玩通：入宗 100%、任务 70154 次、晋升 500 次、大比 100 次胜 60
- [x] `npm run build` 成功
- [x] `npm run e2e`、`e2e:social`、`e2e:combat`、`e2e:sect` 全部通过
- [x] 截图审阅：`09_sect_join.png`、`09_sect.png`、`09b_sect_task.png`、`09c_sect_promoted.png`、`09d_grand_exam.png`、`09e_sect_after_exam.png`
- [x] 提交并打 tag `p6`

## P7 · 轮回与长线（已完成）

**目标**：传承点消费、天赋、前世回响、结局图鉴。

**计划**：见 `docs/plans/P7-reincarnation.md`。交付 `src/core/talents.ts`、`src/core/meta.ts`、存档 v8（`wanjie-save-v8` + `wanjie-meta-v1`）、角色创建/标题/死亡界面轮回与图鉴入口、`past_life_echo` 回响事件、`tests/meta.test.ts`、`scripts/e2e_reincarnation.mjs`、模拟 `reincarnation` 十世链。

**验收**：第十世不碾压（境界差 ≤+2）；图鉴持久化。

**验收清单（2026-12-28）**
- [x] `npm run typecheck` 通过
- [x] `npx vitest run` 160/160 通过（新增 `tests/meta.test.ts` 32 项）
- [x] `npm run build` 成功
- [x] `node scripts/e2e_smoke.mjs`、`e2e_social.mjs`、`e2e_combat.mjs`、`e2e_sect.mjs`、`e2e_reincarnation.mjs` 全部通过
- [x] 模拟：200 局 balanced 重复率 6.3%；10 条十世链 avgGap -0.1、maxGap 3、within2 90%、图鉴解锁 5 种结局
- [x] 截图审阅：`docs/screenshots/10_title_meta.png`、`11_reincarnate.png`、`12_death_gallery.png`
- [x] 提交并打 tag `p7`

## P8 · 表现打磨 ✅（tag p8）

**目标**：动效、音效、引导、设置、移动端适配。

**计划**：见 `docs/plans/P8-polish.md`。

**交付**：`src/core/save.ts` `sanitizeSettings` + `src/ui/theme.ts` 字号档位；`src/ui/SettingsModal.ts`（标题/游戏共用设置面板：音效、正文字号小/中/大、AI 提案、种子显示）；`src/ui/sfx.ts`（Web Audio 合成音效与手势解锁）；`src/ui/motion.ts`（淡入/闪动/飘字/粒子，尊重 reduced-motion）；`src/ui/widgets.ts` 按钮音效与按压缩放；`src/ui/guide.ts` 新手引导提示；`GameScene` 接入设置/音效/动效/飘字/顶栏数值闪动/种子显示/引导；`TitleScene` 设置入口与版本；`index.html` 触控与竖屏提示；`src/main.ts` 多点触控；`tests/settings.test.ts`；`scripts/e2e_polish.mjs`。

**验收清单（2026-12-28）**
- [x] `npm run typecheck` 通过
- [x] `npx vitest run` 168/168 通过（新增 `tests/settings.test.ts` 8 项）
- [x] `npm run build` 成功
- [x] `node scripts/e2e_smoke.mjs`、`e2e_social.mjs`、`e2e_combat.mjs`、`e2e_sect.mjs`、`e2e_reincarnation.mjs`、`e2e_polish.mjs` 全部通过且零运行时错误
- [x] 截图审阅：`docs/screenshots/13_settings.png`、`14_guide.png`、`15_mobile_portrait.png`、`16_settings_in_game.png`
- [x] 提交并打 tag `p8`

## P9 · 平衡与发布 ✅（tag p9）

**目标**：1000 局调参、AI 提案校验管线、发布包。

**计划**：见 `docs/plans/P9-balance-release.md`。

**交付**：`src/core/constants.ts` 筑基突破基础概率 0.55 → 0.58；`src/ai/proposal.ts`（提案校验与提案池：白名单字段/数值范围/选项结构/`ai_` 前缀/`findProposal`）、`src/ai/index.ts`（2 个内置示例提案 + 启动装载）、`src/content/events.ts` `getTemplate` 回退查提案、`src/core/engine.ts` `pickEvent` 开关接入、`scripts/simulate.mjs` 平衡差值报告 `balance`、`README.md`、`package.json` v0.9.0 + `e2e:all`、`TitleScene` v0.9 版本文本、`tests/ai-proposal.test.ts`。

**验收清单（2026-12-28）**
- [x] `npm run typecheck` 通过
- [x] `npx vitest run` 179/179 通过（新增 `tests/ai-proposal.test.ts` 11 项）
- [x] `npm run build` 成功，`dist/` 可静态分发
- [x] 1000 局 balanced：筑基 73% / 结丹 34% / 元婴 14% / 化神 4%（`balanceOk=true`），重复率 6.3%，因果兑现率 98%
- [x] 三流派 100 局 avgRealm 2.44 / 3.53 / 2.26，极差 1.27 < 2；宗门策略 100 局（入宗 100%、大比 100 胜 70）无退化
- [x] AI 提案：合法入池、坏提案全拒且不改状态、关闭开关不生效、同种子回放一致
- [x] 6 个 E2E 逐个通过且零 console error
- [x] 截图审阅：`docs/screenshots/01_title.png` 显示「构建 v0.9 · 万劫问仙 P9」
- [x] 提交并打 tag `p9`

## P10 · 长线深化 ✅（tag p10）

**目标**：扩充高境界与宗门深度事件、轮回长线回顾 UI、E2E 串行稳定性。

**计划**：见 `docs/plans/P10-deepening.md`。

**交付**：`src/content/events.ts` 新增 14 个模板（10 个 `minRealm >= 4` 高境界事件 + 4 个宗门深度剧情，总数 42 → 56，奖励收敛）；`tests/content.test.ts` 新增 P10 覆盖断言；`src/ui/TitleScene.ts` 图鉴副标题（历史最高境界/已解锁结局/累计历事）与底部前世回响提示；`src/ui/GameScene.ts` 死亡结算与死亡图鉴的累计历事、前世回响行；`scripts/e2e_polish.mjs` 关闭浏览器修复；`scripts/e2e_social.mjs` 端口 5198 → 5194；版本 0.10.0 与 `构建 v0.10 · 万劫问仙 P10`。

**验收清单（2026-12-28）**
- [x] `npm run typecheck` 通过
- [x] `npx vitest run` 180/180 通过（新增 P10 内容覆盖断言）
- [x] `npm run build` 成功
- [x] 1000 局 balanced：筑基 73% / 结丹 32% / 元婴 14% / 化神 5%（`balanceOk=true`），重复率 6.1%
- [x] `npm run e2e:all` 串行一次通过，零 console error
- [x] 截图审阅：`docs/screenshots/10_title_meta.png`、`12_death_gallery.png`
- [x] 提交并打 tag `p10`



## P11 · 情缘与传承 ✅（tag p11）

**目标**：NPC 关系账本深化——师徒/道侣/结义/世仇四类情缘，影响修炼效率、月度维护、传承点与结局。

**计划**：见 `docs/plans/P11-bonds.md`。

**交付**：新建 `src/core/bonds.ts`（四类情缘、门槛、`tickBonds` 月度联动、修炼倍率、死亡传承点、结局钩子）；`src/content/endings.ts` 新增《道侣同归》《师恩如海》（结局 11 → 13）；`src/core/engine.ts` 接入修炼倍率、checkDeath 传承点与 `makeBond`/`currentBonds`；`src/ui/GameScene.ts` 社交面板情缘行与 4 个情缘按钮、侧栏【情缘】清单；新增 `tests/bonds.test.ts`（9 项）。

**验收清单**
- [x] `npm run typecheck` 通过
- [x] `npx vitest run` 189/189 通过（新增 bonds 9 项）
- [x] `npm run build` 成功
- [x] 1000 局 balanced：筑基 75% / 结丹 35% / 元婴 15% / 化神 6%（`balanceOk=true`）
- [x] `npm run e2e:all` 串行通过，`07_social_panel.png` 审阅无遮挡
- [x] 提交并打 tag `p11`

## P12 · 事件链（连续剧情）✅（tag p12）

**目标**：关键抉择在多回合间延续——事件选项推进/结束剧情链，后续章节受前置章节与进度门控；导演优先推进进行中的链，链条状态可回放、可持久化。

**计划**：见 `docs/plans/P12-event-chains.md`。

**交付**：新建 `src/core/chains.ts`（`ChainDefinition`/`ChainChapter`/`CHAINS`，`chainProgressKey`/`chainDoneKey`/`chainOfTemplate`/`activeChainTemplateIds`/`templateChainAllowed`/`advanceChainOnResolved`/`isChainDone`/`chainProgress`）；`src/content/events.ts` 新增 9 个链模板（`chain_tomb_1..3` 古墓疑云、`chain_caravan_1..3` 商队疑云、`chain_heart_1..3` 心魔三问）；`src/core/storyteller.ts` 接入 `templateChainAllowed` 门控与 `activeChainTemplateIds` 加权 ×2.5；`src/core/engine.ts` 在 `resolveEventOption`/`finishCombat` 结算后调用 `advanceChainOnResolved`；新增 `tests/chains.test.ts`（10 项）；`tests/content.test.ts` 同步断言。

**验收清单**
- [x] `npm run typecheck` 通过
- [x] `npx vitest run` 199/199 通过（14 文件，新增 chains 10 项）
- [x] `npm run build` 成功
- [x] 1000 局 balanced：筑基 75% / 结丹 35% / 元婴 15% / 化神 6%（`balanceOk=true`）
- [x] `npm run e2e:all` 串行通过，零 console error
- [x] 提交并打 tag `p12`

## P13 · 成就体系与结局线索 ✅（tag p13）

**目标**：给轮回长线一个可追的跨世成就维度（11 项成就，解锁奖励传承点），并为未解锁结局提供达成线索。

**计划**：见 `docs/plans/P13-achievements.md`。

**交付**：`src/core/achievements.ts`（`ACHIEVEMENTS` 11 项、`ENDING_HINTS` 13 条、`evaluateAchievements`、`unlockAchievements`、`recordAchievementProgress`、`pendingAchievements`、`achievementSummary`、`endingHintText`）；`src/core/types.ts` `MetaProgress` 增 `achievements`/`achievementProgress`；`src/core/meta.ts` 清洗与合并；`src/core/engine.ts` 死亡结算接入成就并修复 `checkDeath` 战斗致死早退；`src/ui/TitleScene.ts`、`src/ui/GameScene.ts` 图鉴展示成就统计与结局线索；`tests/achievements.test.ts`（9 项）；`scripts/e2e_reincarnation.mjs` 增加成就持久化断言；版本 0.13.0。

**验收清单**
- [ ] `npm run typecheck` 通过
- [ ] `npx vitest run` 全绿
- [ ] `npm run build` 成功
- [ ] 1000 局 balanced `balanceOk=true`
- [ ] `npm run e2e:all` 串行通过，零 console error
- [ ] 截图审阅 `10_title_meta.png`、`12_death_gallery.png`
- [ ] 提交并打 tag `p13`

## P14 · 回放一致性与命令账本 ✅（tag p14）

**目标**：把「账本可回放」从约束变成可验证功能。每局记录开局参数（seed/counter/draft/metaStart）与全部玩家命令（带执行前状态指纹），可一键重放并逐条校验，任一偏差即报出第几条命令不一致。

**计划**：见 `docs/plans/P14-replay.md`。

**交付**：新建 `src/core/replay.ts`（`canonicalJson` / `contentHash` / `stateFingerprint`、`ReplayLedger`、23 类白名单命令、`createLedger` / `appendCommand` / `createLedgerFromState` / `checkpointLedger` / `normalizeLedger` / `applyReplayCommand` / `rebuildStartState` / `replayLedger` / `createReplayOrigin`）；`src/core/engine.ts` 新增 `ReplaySessionOpts` 与 `startReplaySession`（默认关闭 AI 提案池）；`src/core/types.ts` `GameState` 增 `replayOrigin` / `replay`；`src/core/save.ts` 存档 v9 解析与 v8 迁移保留账本字段；`src/ui/CharacterScene.ts` 开局创建账本；`src/ui/GameScene.ts` 新增统一提交口 `commit()` 替换全部 25+ 处直接状态赋值（登记命令与前后指纹）；`src/ui/SettingsModal.ts` 右上角新增「验证回放」按钮与结果显示；新增 `tests/replay.test.ts`（13 项）与 `scripts/e2e_replay.mjs`（端到端验证记账、存档账本与面板校验）。

**验收清单**
- [x] `npm run typecheck` 通过
- [x] `npx vitest run` 221/221 通过（16 文件，新增 replay 13 项）
- [x] `npm run build` 成功
- [x] 1000 局 balanced 达标（筑基 73% / 结丹 35% / 元婴 16% / 化神 6%，`balanceOk=true`）
- [x] `npm run e2e`、`npm run e2e:polish`、`npm run e2e:replay` 通过，零 console error
- [x] 截图审阅：`docs/screenshots/14_settings_replay.png` 显示「回放通过：2 步全部一致」
- [x] `npm run e2e:all` 串行全量 7 个脚本一次通过，零 console error
- [x] 提交并打 tag `p14`

## P15 · AI 驱动世界模拟层 ✅（tag p15）

**目标**：让世界自己运转——地格资源与灵气潮汐、世界大事件、势力运行态、NPC 自主代理（需求/目标/记忆/关系边）、编年史与众口传闻，全部走确定性内核且不消耗 `rngCounter`。

**计划**：见 `docs/plans/P15-ai-world-sim.md`。

**交付**：新建 `src/core/world-sim.ts`、`src/core/factions.ts`、`src/core/agent.ts`、`src/content/world-events.ts`（8 模板）、`src/ui/CodexModal.ts`（年鉴/市井/人物三页签）；`src/core/engine.ts` 接入 `initWorldState`/`initFactionStates` 与 `effectiveTileQi`；`src/core/social.ts` `tickWorld` 调 `tickWorldSim`；`src/core/save.ts` 存档升至 v10 并含 v9→v10 迁移；`src/core/replay.ts` 指纹纳入世界模拟字段；`src/ui/GameScene.ts` 新增世界志按钮、灵气潮汐描边、NPC 行走 tween 动画与异象摘要；新增 `tests/world-sim.test.ts`（28 项）。

**验收清单**
- [x] `npm run typecheck` 通过
- [x] `npx vitest run` 243/243 通过（17 文件）
- [x] `npm run build` 成功
- [x] 1000 局 balanced：筑基 75% / 结丹 35% / 元婴 15% / 化神 6%（`balanceOk=true`）
- [x] 世界模拟验收：120 月有涨潮与大事件、编年史 ≥ 10、5 势力均有首领、同种子确定性
- [x] `npm run e2e`、`e2e:polish`、`e2e:replay` 与新增 `e2e:world` 通过，零 console error
- [x] 截图审阅：`15_codex_chronicle.png`、`15_codex_rumor.png`、`15_codex_people.png`、`15_world_map.png`
- [x] 提交并打 tag `p15`

## P16 · 像素美术全面接入与界面视觉升级 ✅（tag p16）

**目标**：摆脱「纯文字游戏」观感——把 CC0 开源像素素材真正用进标题、角色、地图、坊市、行囊、战斗与全局面板，同时保持 1:1 硬边像素风。

**交付**：新建 `src/ui/BootScene.ts`、`src/ui/assets.ts`（20 张素材注册、图集切帧、16×16 图块拼 96×96 派生地格底纹、NEAREST 过滤）；`TitleScene` 夜景像素背景 + 主角肖像；`GameScene` 地图四拼底纹/像素地标/主角 sprite/NPC 像素小人行走 tween/地名暗条；坊市与行囊物品图标、战斗双方立绘；`widgets.ts` `drawPanel` 双线古风边框与四角装饰；`docs/ASSETS.md` 署名；`e2e_reincarnation.mjs` 存档版本断言修正；版本 0.16.0。

**验收清单**
- [x] `npm run typecheck` 通过
- [x] `npx vitest run` 243/243 通过（17 文件）
- [x] `npm run build` 成功
- [x] `npm run e2e`、`e2e:social`、`e2e:combat`、`e2e:sect`、`e2e:reincarnation`、`e2e:polish`、`e2e:replay`、`e2e:world` 全部通过
- [x] 截图审阅：`01_title.png`、`03_game_idle.png`、`06_shop.png`、`08_combat.png`、`15_world_map.png`
- [x] 提交并打 tag `p16`

---

## P17 · 导演与叙事层（伏笔闭环 + 离线确定性文本 + AI 旁白回退）✅（tag p17）

**目标**：世界模拟之上的「事件导演」——按紧张度节拍安排喘息/风起，主动埋设伏笔并在到期回合以高权重兑现，形成跨回合叙事闭环；同时把事件卡片的标题/正文/选项包装为结构化叙事节拍（`NarrativeBeat`），离线渲染确定性可复现，在线 AI 旁白可提案但只写展示态、失败自动回退。

**计划**：见 `docs/plans/P15-ai-world-sim.md` P16 章节（工程内阶段编号顺延为 P17）。

**改动文件**：
- 新建 `src/core/director.ts`（`DirectorContext` / `ForeshadowThread` / `DirectorBeat`，`initDirectorState` / `buildDirectorContext` / `planBeat` / `openForeshadow` / `settleForeshadow` / `tickForeshadow` / `directorPickCandidates`）
- 新建 `src/content/foreshadow-hints.ts`（链/事件伏笔暗示 ≥3 句 + `PAYOFF_TARGETS`）
- 新建 `src/content/narrative-variants.ts`（旁白/对话/标题多变体）
- 新建 `src/core/narrative.ts`（`NarrativeBeat`、`buildBeatFromEvent`、`renderBeatOffline`）
- 新建 `src/ai/narrator.ts`（`renderBeatOnline`、`renderDialogue`、`renderDialogueOnline`、长度与字符白名单校验、失败回退离线）
- 改 `src/core/storyteller.ts`（伏笔加权 + `FENCE_CONSTANTS`）、`src/core/chains.ts`（`chainSummaryForDirector`）、`src/core/engine.ts`（导演接入 + 伏笔结算写编年史）、`src/core/types.ts`（`foreshadows`/`directorState`）、`src/core/save.ts`、`src/core/replay.ts`、`src/ui/GameScene.ts`（事件卡用叙事节拍）、`src/ui/CodexModal.ts`（新增「伏笔」页签）
- 新增 `tests/director.test.ts`、`tests/narrative.test.ts`、`scripts/verify_p16.mjs`

**验收**：
- [x] `npm run typecheck` 通过
- [x] `npx vitest run` 19 文件 / 269 项全绿
- [x] 120 月模拟：链章节/伏笔兑现占比 15.4% ≥ 15%，平均编年史 108.1 条/局 ≥ 30
- [x] 离线渲染同 seed 同文本；在线旁白异常自动回退不抛错
- [x] `npm run build` 成功
- [x] `e2e:world` 四页签（年鉴/市井/人物/伏笔）通过
- [x] 1000 局 balanced `balanceOk=true`（筑基 72% / 结丹 34% / 元婴 16% / 化神 5%）
- [x] `npm run e2e:all` 串行通过
- [x] 截图审阅 `15_codex_foreshadow.png`
- [x] 提交并打 tag `p17`

---

## P18 · 玩家涟漪与 NPC 反馈 ✅（tag p18，版本 0.18.0）

**目标**：玩家的行为（赠礼/交谈/挑衅/求助/结约/突破/战斗/入宗离宗）不再是单向的数值变化，而是会在 NPC 之间口耳相传的「涟漪」：被挑衅者的亲友可能立誓复仇或冷眼记恨；同宗同格 NPC 会在数月内得知并写入记忆；社交面板与人物志会显示 NPC 对你的看法与最近涉玩家记忆。规则层保持确定性，AI 只提案，涟漪是结构化事件队列。

**改动文件**：
- 新建 `src/core/player-agency.ts`：`evaluatePlayer`（affinity/respect/fear 计算与 `opinionOfPlayer` 写入）、`opinionLabel`、`npcReactsToPlayer`、`recordRipple`、`tickRipples`（最多 2 跳、每跳概率 ×0.5、6 个月过期、同宗/同格至少 40% 得知）、`spreadProvokeToKin`（亲友 60% 复仇目标/冷眼记恨）、`latestPlayerMemory`、`askHelpBonus`、`talkTrustScale`、`activeRipples`
- 改 `src/core/types.ts`：新增 `Ripple`、`RippleKind`、`PlayerOpinion` 关联字段、`AgentGoalKind` 加 `repaid`、`stats.ripplesRecorded/rippleHeard`
- 改 `src/core/social.ts`：评价更新与反应修正（askHelp / talk / gift / provoke），同月内 `tickRipples` 接入 `tickWorld`
- 改 `src/core/agent.ts`：NPC 目标读取对玩家看法（高亲密可报答 `repaid`、极低好感/畏惧可行复仇 `avenge`），执行 social/fight 面向玩家
- 改 `src/core/engine.ts`：突破、战斗胜负、入宗、离宗写入涟漪队列
- 改 `src/core/save.ts`：老存档兜底 `playerOpinions` / `rippleQueue`
- 改 `src/core/replay.ts`：状态指纹纳入 `rippleQueue`
- 改 `src/ui/GameScene.ts`：社交面板显示「对你：亲近/平常/冷淡/敌视」+「对你的印象」记忆行
- 改 `src/ui/CodexModal.ts`：世界志「人物」页签显示对你看法与涉玩家最近记忆
- 新增 `tests/player-agency.test.ts`（8 项）；`scripts/simulate.mjs` 增加 `ripples.perGame/heardPerGame` 统计；`scripts/e2e_social.mjs` 增加评价写入断言

**验收**：
- [x] `npx tsc --noEmit` 通过
- [x] `npx vitest run` 20 文件 / 277 项全绿
- [x] `npm run build` 成功
- [x] 赠礼三连后 affinity ≥ 30 且 `opinionLabel=亲近`、askHelp 成功率提升
- [x] 挑衅后亲友 6 月内以 ≥ 60% 概率产生复仇目标或冷眼记恨
- [x] joinSect 涟漪 ≤ 3 月内被同门派 NPC 写入记忆
- [x] 涟漪最多扩散 2 跳并衰减，过期移除；1000 局 balanced `balanceOk=true`
- [x] `e2e_social` 通过，截图 `07_social_panel.png` 审阅无遮挡
- [x] 提交并打 tag `p18`


---

## P19 · AI 驱动世界模拟运行时（在线提案 + 确定性双轨） ✅（tag p19，版本 0.19.0）

**目标**：把 AI 从「离线示例提案」升级为可切换的在线/离线双轨世界模拟驱动层——规则层保持确定性内核与可回放账本，AI 只输出提案（事件/NPC 计划/世界异变），一切提案经白名单校验后才可落地；提供预算闸门、调用记录、提案池持久化与「天机推演」角标展示。

**改动文件**：
- 新建 `src/ai/budget.ts`（每回合/每日调用上限与统计，存储 key `wanjie-ai-budget-v1`）、`src/ai/prompts.ts`（事件/NPC计划/世界异变/旁白四类提示词）、`src/ai/providers.ts`（rule/openai/ollama/dsh 四种 provider，超时与异常返回 null）、`src/ai/validator.ts`（信封解包 + 四类提案严格校验，非法引用/越界效果/超境界拒绝）、`src/ai/runtime.ts`（`proposeEvent`/`proposeNpcPlan`/`proposeWorld`/`applyNpcPlan`/`aiPulse`/`aiPulseApply`）
- 改 `src/ai/proposal.ts`：提案池持久化 `PROPOSAL_STORAGE_KEY`、`saveProposalsToStorage`/`loadProposalsFromStorage`/`hydrateProposals`/`pruneProposals`、来源 meta（source/createdTurn）
- 改 `src/core/agent.ts`：`applyNpcGoal`（AI 目标写入，步骤由规则层 `planNextSteps` 生成）
- 改 `src/core/replay.ts`：命令白名单新增 `applyNpcPlan`、`applyWorldProposal`（25 项），重放可校验越界与非法引用
- 改 `src/core/types.ts` / `src/core/save.ts` / `src/core/world-sim.ts`：`aiMode/aiEndpoint/aiModel/aiBudgetPerTurn/aiDailyCallCap` 设置与 `applyWorldProposal`
- 改 `src/ui/SettingsModal.ts`：新增「推演配置」子页（模式循环/端点与模型预设/每回合与每日预算/状态摘要），保留既有按钮坐标
- 改 `src/ui/GameScene.ts`：事件卡「天机推演」角标与 AI 来源说明；`maybeAiPulse` 异步推演在提交后触发
- 改 `src/main.ts`：启动时载入内置示例提案并恢复上次持久化提案池
- 新增测试：`tests/ai-provider.test.ts`、`tests/ai-validator.test.ts`、`tests/ai-plan.test.ts`、`tests/ai-world.test.ts`

**验收**：
- [x] `npm run typecheck` 通过
- [x] `npx vitest run` 24 文件 / 309 项全绿
- [x] `npm run build` 成功
- [x] 不存在 NPC/地点/超境界目标的提案被拒并回落规则层
- [x] 世界异变 `endsTurn < startedTurn` 或效果越界被拒
- [x] 50 回合 mock 在线运行：单回合调用 ≤1、不改原状态、采纳率达标
- [x] 同 seed + 持久化提案池重放一致（含 autoCombat 记账）
- [x] 预算闸门：0 预算不发请求，超回合/每日上限拒绝调用
- [x] 事件卡「天机推演」角标可识别
- [x] 提交并打 tag `p19`

---

## P20 · 世界志五页签与长线体验深化（进行中）

**目标**：世界志（Codex）从四页签扩为五页签（年鉴/市井/人物/伏笔/传承与结局），支持筛选与跳转；补全 1000 世确定性模拟指标（AI 推演命中、涟漪传播、伏笔兑现、结局图鉴覆盖率），并解决 `e2e:all` 串行稳定性。

**验收（P20）**：
- [x] `npm run typecheck` 通过；`npx vitest run` 25 文件 / 313 项全绿；`npm run build` 成功
- [x] 世界志五页签（年鉴/市井/人物/伏笔/传承）切换正常，传承页签双栏无溢出（截图 `15_codex_legacy.png`）
- [x] 年鉴 6 类筛选、市井 6 类筛选、人物 3 种排序均有单测覆盖且为纯函数（不入指纹）
- [x] `scripts/simulate.mjs` 增加 foreshadows / legacy 指标并可运行
- [x] `e2e:all` 串行 8/8 通过且不再挂起（新执行器 `scripts/e2e_all.mjs`）
- [x] 1000 局 balanced 平衡回归 `balanceOk=true`
- [x] 提交并打 tag `p20`

---

## P21 · 内容深化与像素美术增强（已完成）

**目标**：扩充事件链与宗门剧情深度、补齐轮回后的长线内容与结局图鉴补全，继续提升像素风视觉表现（地图、角色、立绘、动效），并把伏笔兑现与结局覆盖纳入 1000 世确定性模拟。

**已于本轮完成的改动**：
- 内容：新增两条三章事件链「宗门暗流」（`chain_sect_1..3`）与「星陨遗迹」（`chain_star_1..3`，习得太虚剑典、获得星陨剑）；结局扩至 15 个（新增「剑道问鼎」「坐镇宗门」）；伏笔提示补全。
- 数值：把新链修为奖励校准到与旧链持平（18/8、32/15、36/25、22/20、40/28、55 等），避免 1000 局模拟高境界比例漂移。
- 视觉：标题场景加入 14 个飘动流萤；事件卡加入主题配色/像素图标/底纹；战斗面板加入血条、暗红底板、洞窟底纹、敌我立绘框；角色创建页加入像素立绘与水晶图标。
- 测试：`tests/chains.test.ts` 新增宗门暗流链、星陨链第二章习得、第三章获得星陨剑 3 项断言（按种子搜索保证一次成功路径）。
- 文档：`docs/ROADMAP.md`、`docs/PROGRESS.md` 记录本轮改动。

**验收（P21）**：
- [x] 新增 2 条事件链各 3 章、15 结局均通过内容/链/结局测试
- [x] 300 局 balanced 确定性模拟 `balanceOk=true`（筑基 73% / 结丹 36% / 元婴 17% / 化神 6%）
- [x] `npm run typecheck`、`npx vitest run`（25 文件 / 316 项全绿）、`npm run build`、`e2e:all`（8/8）全绿
- [x] 提交并打 tag `p21`

---

## P22 · AI 全面融入：批量 NPC 计划、在线叙事与世界异象缘由（已完成）

**目标**：让 NPC、事件、世界三端更深度融入 AI：单次调用批量规划 1–3 位 NPC 目标；事件卡与社交对话接入在线叙事（只展示、校验失败回落）；世界异象带 AI 缘由进入世界志与编年史；保持账本可回放。

**验收（P22）**：
- [x] `validateNpcPlanBatch` / `proposeNpcPlanBatch` / `applyNpcPlanBatch` 单次 1–3 位活跃 NPC、去重/越界/非候选/未知字段均拒绝，任一非法整批放弃
- [x] `aiPulseApply` 返回 `applyNpcPlanBatch` 命令，账本重放与直接应用状态指纹一致
- [x] `generateDialogueLine` / `generateWorldNarrative` 只展示不改状态，数字/英文/标记/超长被拒并回落 null
- [x] `GameScene` 事件卡在线旁白、社交面板在线台词、世界编年史润色接入（过期回包丢弃）
- [x] `WorldEventState.reason` 与 `AgentGoal.rationale` 入 Codex 展示
- [x] `npx vitest run` 26 文件 / 330 项全绿；`npm run build` 成功；`e2e:all` 8/8；平衡模拟 `balanceOk=true`
- [x] 提交并打 tag `p22`


---

## P23 · 宣纸长卷视觉重构与云海浮岛地图（已完成）

**目标**：摆脱通用暗紫渐变 + 玻璃卡片的观感，把整套 UI 改成「暖金宣纸长卷 + 朱砂金线」的仙侠画面；地图重做成云海浮岛，背景并入原创山水长卷；战斗/事件/商店/行囊/宗门面板统一为宣纸风格；玩法数值与交互坐标不变。

**验收（P23）**：
- [x] 新美术资源 `bg_world_scroll.jpg`（1280×720 山水长卷）与 `bg_world_map*.jpg`，全部走 `assets.ts` 预加载
- [x] `TitleScene` 金色月夜主视觉；`CharacterScene` 宣纸底 + 长卷背景；主面板 `drawSilk` 宣纸卷轴质感
- [x] `GameScene` 顶栏/左右栏/事件卡/战斗面板/商店/行囊/宗门统一宣纸金线主题（`theme.ts` 新色板）
- [x] `renderMap` 重写为云海浮岛：椭圆云台 + 金线描边 + 当前格光晕 + 相邻可达虚线 + 地标精灵微动效 + 气/危点 + 小人行走
- [x] 事件卡主题色条 + 插画框 + 选项语义色条保留；战斗面板敌我立绘相对而立 + 血条
- [x] `npx vitest run` 26 文件 / 330 项全绿；`npm run build` 成功；`e2e:combat` 断言通过并刷新截图
- [x] 提交并打 tag `p23`


---

## P24 · 新事件链「忘川夜渡」与视觉细节收口（已完成）

**目标**：在宣纸长卷视觉基础上继续补内容——新增一条三章事件链「忘川夜渡」（忘川·夜渡 → 忘川·旧影 → 忘川·渡口），复用现有链框架、前尘提示与事件卡插画主题，不改动任何交互坐标；同时收口卷轴地图阶段的溢出与对比度问题（世界志标题遮挡、筛选 chip 配色、轮回图鉴挤压）。

**验收（P24）**：
- [x] `src/content/events.ts` 新增三章链模板 `chain_ferry_1/2/3`（minRealm 2/3/4，adventure/chain 分类，修为/灵石/悟性/心境/心魔收益，气运与悟性 DC 检定）
- [x] `src/core/chains.ts` 注册 `forgotten_ferry` 链（第三章 finish）；`foreshadow-hints.ts` 补齐源→链映射、三章提示与兑现目标
- [x] `eventVisuals.ts` 为 `chain_ferry*` 指定 adventure 主题与 `xx_ev_spirit_spring` 插画
- [x] `tests/chains.test.ts` 新增「chains · P24 新增链忘川夜渡」3 项用例（定义/模板/初始可抽、三章推进收尾、终章饮汤取灵石）
- [x] 世界志标题左对齐不再被页签遮挡、新增 `第 N 世 · 因果回响` 副标；筛选 chip 改纸色/朱砂配色
- [x] 轮回图鉴列表行高压缩（y=196+idx*20, h=19）、详情面板高度与底部文案位置重排，不再与按钮重叠
- [x] `npx tsc --noEmit` 通过；`npx vitest run` 26 文件 / 333 项全绿；`node scripts/vite-run.mjs build` 成功
- [x] `node scripts/e2e_all.mjs` 串行 8/8 通过并刷新截图
- [x] 1000 局 balanced 平衡模拟 `balanceOk=true`
- [x] package.json 0.24.0、标题构建标记 v0.24/P24，提交并打 tag `p24`


---

## P25 · 链间因果关联与终章链「星门·问天」（已完成）

**目标**：让事件链之间产生先后因果——新增链级前置 `requiresChains`，前置链未全部完结时整条链（含第一章）不进入抽取池；以此为基础新增需「星陨遗迹」与「忘川夜渡」双双完结才会现身的终章链「星门·问天」（星门·遗钥 → 星门·问心 → 星门·开阖），境界门槛设在高阶（化神/炼虚），避免影响低境界平衡曲线。

**验收（P25）**：
- [x] `ChainDefinition.requiresChains` + `chainRequiresMet(chainId, flags)`；`activeChainTemplateIds` 与 `templateChainAllowed` 对未起步链执行前置判定，已起步章节不受前置回退影响
- [x] 导演 `chainChapterActive` 统一复用 `templateChainAllowed`，杜绝两处判定不一致
- [x] 新增链 `celestial_gate`（星门·问天，requiresChains: star_ruin + forgotten_ferry）与三章模板 `chain_gate_1/2/3`（minRealm 5/5/6，气运/悟性检定 DC66/68/72，失败只伤心魔与气血）
- [x] `foreshadow-hints.ts` 新增 `celestial_gate` 链暗示、`gate` 源映射、`chain_gate_1→2→3` 兑现目标/兑现提示/章节名；`eventVisuals.ts` 为 `chain_gate*` 指定 adventure 主题与星陨插画
- [x] `tests/chains.test.ts` 更新初始激活断言并新增 4 项 P25 用例（定义与前置、锁定→双前置解锁、导演候选过滤、三章推进与前置回退不影响已起步链）
- [x] `npx tsc --noEmit` 通过；`npx vitest run` 26 文件 / 337 项全绿；`node scripts/vite-run.mjs build` 成功
- [x] `node scripts/e2e_all.mjs` 串行 8/8 通过并刷新截图
- [x] 1000 局 balanced 平衡模拟 `balanceOk=true`
- [x] package.json 0.25.0、标题构建标记 v0.25/P25，提交并打 tag `p25`


---

## P26 · 链间因果旁支与世界志「因缘」页签（已完成）

**目标**：让前一条链的完结标记成为后一条链的可选分支条件（旁支），并把「已完结链 → 解锁链」及旁支条件在世界志中可视化。

**验收（P26）**：
- [x] `ChainChapter.branch?: { requiresChains: string[]; templateId: string }`；`chainsAllDone`、`chapterActiveTemplateId`、`resolveActiveChainTemplate`；`chainOfTemplate`、`CHAIN_TEMPLATE_IDS` 均覆盖旁支模板；`activeChainTemplateIds` / `templateChainAllowed` 只允许当前呈现的模板
- [x] 商队疑云第 3 章旁支「黑水沉棺」（需古墓疑云完结）、宗门暗流第 3 章旁支「宗门·问心殿」（需心魔三问完结），两个旁支模板均含检定/保底选项、无致死
- [x] 导演 `openForeshadow` 通过 `resolveActiveChainTemplate` 解析伏笔目标，旁支生效时伏笔指向旁支模板；`foreshadow-hints.ts` 补旁支兑现提示、章节名并支持 `_alt` 后缀的来源链推断
- [x] `src/core/codex.ts` 新增只读 `chainCodexRows(state)`；世界志新增「因缘」页签，显示已圆满链、进行中链与下一章、锁定链的前置条件、旁支条件与生效状态、已解锁关系
- [x] 测试：`tests/chains.test.ts` 新增 4 项 P26 用例（旁支定义、默认/旁支激活切换、旁支结算与 `resolveActiveChainTemplate`、伏笔目标随旁支解析）；`tests/codex.test.ts` 新增 3 项因缘数据用例（初始锁定/待启、进度与旁支生效、双前置解锁且不修改 GameState）
- [x] `npx tsc --noEmit` 通过；`npx vitest run` 26 文件 / 344 项全绿；`node scripts/vite-run.mjs build` 成功；`node scripts/e2e_all.mjs` 串行 8/8 通过（新增 `15_codex_chains.png` 截图）
- [x] 1000 局 balanced 平衡模拟 `balanceOk=true`：筑基 72% / 结丹 32% / 元婴 16% / 化神 6%，20 回合重复率 5.7%，平均终龄 292 / 事件 1245.7，因果 perGame 11.5 / 耳闻 45.8，前尘 perGame 10.7 / 已了 27%
- [x] package.json 0.26.0、标题构建标记 v0.26/P26，提交并打 tag `p26`


---

## P28 · 全面转向 2.5D 开放世界 + AI 实时生成（阶段 0–4 初版已完成并推送）

**终极目标**：按用户 m33402 / m33467 / m33581 / m33582 指令完全重构《万劫问仙》为 2.5D 半立体开放世界 AI 修仙沙盒 RPG（Three.js 低多边形立体渲染，非像素贴图游戏；角色建模可捏脸、改身高体型；敌人、灵兽、建筑物多姿多彩；计划持久化防中断）：玩家在大地图自主探索、自由选择去向与因果；事件、对话、NPC、因果、剧情由大模型运行时实时生成（统一接口层、可配置模型与密钥、无兜底）；**战斗为即时动作战斗——WASD 移动、鼠标/数字键释放技能、走位/闪避/冷却全部即时，非回合制非战棋**；剑修、术法、特效、炼丹、炼器、符箓、阵法、御兽、探索、地图各有独立玩法循环；美术素材可由 API 生成；每完成一点提交一次 GitHub；测试与模拟同步改造；旧事件卡与事件链代码删除。完整方案见 `docs/plans/P28-open-world-2.5d-ai.md`，章程更新为 v3.0。

**验收（P28）**：
- [x] 整体方案文档 + CHARTER v3.0 + 清理旧 P27 草稿 + 提交推送
- [x] 阶段 1 · AI 统一接口层（types/config/providers/runtime/schemas/prompts/director；无兜底错误弹窗；5 个测试文件 44 项；真实 API 冒烟 HTTP 200 deepseek-v4.1-flash）
- [x] 阶段 2 · 2.5D 半立体世界与探索（Three.js 半立体渲染 80×80、7 种生境、约 29 处地标建筑、捏脸/改身高体型、WASD 移动、Q/R 旋转视角、滚轮缩放、空格/Shift 闪避、小地图与世界地图）
- [x] 阶段 3 · AI 世界导演初版（遭遇、结算、地标介绍、NPC、实时对话、战斗开端全部由大模型实时生成，失败弹「天机受阻」不兜底）
- [x] 阶段 4 · 即时动作战斗初版（WASD 走位、左键普攻、1–4 技能：五行术法/流光飞剑/镇邪符/回气丹、空格闪避、冷却、敌人 AI、伤害浮字、战斗胜负结算）
- [x] 阶段 4b/5 · 百艺系统（`src/core/arts.ts` + `src/ui/arts.ts` 百艺工坊）：采集（灵田/矿脉/妖穴 2 分钟冷却掉落灵草、灵矿、兽骨、妖丹）→ 炼丹（丹方 + 火候时机条定品质 → 聚气/回春/凝神/破境丹）→ 炼器（图谱 + 三次落锤时机 → 玄铁剑/寒霜剑/灵晶法印，提供法宝攻击加成）→ 符箓（三道笔序小游戏 → 离火符增伤、护身符减伤、遁地符脱战）→ 阵法（聚灵阵修为 +25%、护身阵减伤 25%、聚财阵灵石 +25%，同一时间只生效一座）→ 御兽（妖穴/妖王掉落妖丹，驯服候选最高 4 个，灵兽随行出战、喂食升亲密度，攻击随亲密度提高）→ 背包服丹；HUD 新增「百艺」按钮、`G` 采集、`B` 打开百艺工坊
- [x] 阶段 4b/4c · 剑修与五行术法（`src/core/sword.ts` + 战斗内核扩展）：剑意条（普攻/剑诀命中累积，满 100 可放「剑意·破军」重击）与境界解锁「飞剑·流光」；五行术法各具状态（火灼烧、水冻结、木汲取、金破甲、土眩晕）；五行相克 ×1.5 / 被克 ×0.75；不同五行 4 秒内连放触发五种组合技（水火既济/木火通明/金水相涵/土木相生/火炼真金）并带爆裂/回复/全场减速/全场眩晕
- [x] 阶段 4c · 战斗特效与环境光影（`src/render/fx.ts` + `WorldRender.spawnFx/setWeather/setTimeOfDay`）：刀光弧、命中爆散粒子、术法光柱、符阵符环、组合技符阵+冲击波、治疗/升级上升粒子、闪避尘、天气粒子（雪原落雪/沼泽落雨/林间花瓣）与昼夜光照雾色过渡；普攻/剑诀/飞剑/术法/符箓/治疗按技能触发对应特效
- [x] 阶段 4d · 剑修专属表现深化（剑光拖尾、飞剑实体飞行）与战斗动作镜头（`src/render/fx.ts` 新增 `createSwordTrail` 锥形光带 + 柔光晕边 + 剑气碎光、`createFlyingSword` → 实体灵剑（剑刃/剑格/剑柄/光晕）从施法者飞向目标并旋斩拖尾、命中爆散；`WorldRender.spawnFx` 支持 `target` 并挂在施法者地面高度；`WorldRender.punchCamera(power)` 战斗动作镜头（命中/施放/受击/闪避时轻微推近 + 震动），`RenderDebug.camera` 暴露 `shake/zoom`；`app.ts` 剑气斩/剑意·破军/飞剑·流光/术法/符箓/治疗/普攻/受击分别触发对应镜头与特效）
- [x] 阶段 6 · 美术素材 API 生成管线与美术工坊（`assets/prompts.json` 25 项提示词目录 + `scripts/gen_assets.mjs` 可配置图像 API 生成/占位落盘 + `public/assets/gen/manifest.json`；`src/ui/assets.ts` 美术工坊在标题页与 HUD 入口展示素材网格与占位状态）
- [x] 阶段 6b · 美术素材接入（本地程序化出图替代占位：`scripts/procgen.mjs` + `scripts/procgen-sprites.mjs` 绘制 25 项天空/地表/水面法线/立绘/灵兽/图标/符纹/UI，`scripts/gen_assets.mjs` 在未配置图像服务时自动走程序化出图并写入 `source: procedural`，修正清单重读时混入 `updatedAt/style` 的缺陷；`world-render.ts` 接入天空昼夜贴图（dawn/noon/dusk/night 随 `setTimeOfDay` 切换）、按生境地表贴图（plains/forest/mountain/snow/desert/swamp）、水面法线动画；标题页背景、HUD 头像、对话立绘、敌人血条图标、炼丹/炼器/符箓/阵法/御兽卡片图标、美术工坊「程序化 · 本地绘制」状态）
- [ ] 阶段 6c · 真实图像 API 出图验收（配置 `VITE_IMAGE_API_*` 后执行 `node scripts/gen_assets.mjs --source api` 用模型生成图替换程序化素材）
- [x] 阶段 7 · 系统整合（境界突破、轮回传承、图鉴、存档多档、设置/字号/音效、因果记忆与世界状态持久化）：`src/core/breakthrough.ts`（境界突破状态、天劫波数与伤害、守御/硬抗、渡尽破境/失败散修）、`src/core/codex.ts`（9 类 52 项跨轮回图鉴）、`src/core/reincarnation.ts`（6 项传承天赋、前世记录、传承点结算、开局应用）、多档存档 `src/core/save.ts`（三卷、旧档迁移、`exploredMask` 世界状态持久化）、`src/core/game.ts`（`forceBreakthrough`/`advanceAge`/`isLifeEnded`）、`src/world/world.ts`（`encodeExplored`/`decodeExplored`）、UI 新弹窗 `src/ui/{breakthrough,codex,reincarnation,guide}.ts` 与标题页三卷存档、HUD 破境/图鉴/轮回按钮、Web Audio 音效接入、因果记忆继续注入提示词；`T` 破境、`C` 图鉴、首次进入指引；`tests/phase7.test.ts` 新增 19 项；E2E 新增指引、设置字号、图鉴、破境、天劫、死亡与轮回转世步骤（19 步全过）；脚本截图 `docs/screenshots/28_{guide,codex,breakthrough,breakthrough_tribulation,tribulation_result,death,reincarnation}.png`
- [x] 阶段 8 · 测试/模拟/E2E 全面改造与平衡验证：`src/ai/providers/scripted.ts`（`ScriptedAiProvider` 确定性离线应答 + `ReplayAiProvider` 按请求指纹回放，指纹不符/记录耗尽给出明确错误）；`src/sim/simulate.ts`（批量模拟器：每世走真实规则层，依次经历世界生成、创角、探索发现、采集、AI 遭遇/因果结算、AI 对话/战斗开场、即时战斗、炼丹/炼器/符箓/阵法/御兽、自动破境、天劫、寿元、转世传承与图鉴，输出结局分布、终局境界分布、累计行为与可复现哈希）；`scripts/simulate.mjs`（命令行：`--games --seed --years-per-step --max-steps --json --replay-out --replay-in`）；`tests/phase8.test.ts` 14 项（脚本化/回放 Provider、模拟确定性与回放一致、多玩法覆盖、平衡断言、战斗胜败场景）；E2E 新增多档存档独立续玩步骤（20 步全过）；标题位置提示移入角色面板避免与右上按钮重叠；`package.json` 新增 `npm run simulate`，版本 0.32.0。百局基准：100 局全部寿元耗尽坐化，平均境界 6.66（5–8），平均寿元 2296 岁，战斗 7869/7869 胜，天劫 366/366 成，图鉴 47/52，哈希 3588463839
- [x] 阶段 9 · 坊市系统：`src/core/market.ts`（坊市商品目录与固定价格：灵材/丹药/符箓/法宝 4 类；`buyGood` 校验境界与灵石、法宝以中品装备替换并提示；`sellPriceFor` 半价回收；`sellItem` 与 `sellableItems` 列出持有可售物品）；`src/ui/market.ts`（`createMarketModal`：灵石栏、购买/出售页签、商品卡与图标、不可购买置灰、交易消息与全量刷新）；`src/app.ts`（坊市地标 `poi.kind === 'market'` 新增「逛坊市」按钮 `#btn-poi-market`，调试接口 `openMarket()`，`destroyWorld` 重置）；`src/ui/styles.css` 坊市样式；`src/sim/simulate.ts` 模拟器接入 `tryMarket` 与 `trades` 统计；`tests/phase9.test.ts` 15 项（目录、灵石不足不扣费、购买各类商品、法宝装备替换、境界门槛、回收价、出售各分支、净亏一半、不影响其它物品）；E2E 第 13 步「坊市」（买凝露草 -8 / 卖凝露草 +4 / 买玄铁剑 -90 并装备，存档同步）；17 个测试文件 146 项全绿，E2E 20 步全过；百局模拟：100 局全寿元耗尽，化神 6%/炼虚 49%/合体 30%/大乘 15%，平均境界 6.54（5–8），平均寿元 2194 岁，平均步数 726，坊市交易 9342 笔，图鉴 48/52，哈希 3088917833
- [x] 阶段 10 · 宗门系统：`src/core/sect.ts`（三大宗门青云宗/丹霞谷/玄冥殿与入门赠礼、`SECT_JOIN_STONES = 30`、5 阶位阶 `SECT_RANKS` 外门弟子 0 / 内门弟子 80 / 真传弟子 220 / 执法长老 500 / 副宗主 1000、4 项宗门任务 `SECT_QUESTS`（巡山护道 / 上交灵材 / 献纳丹药 / 除妖试炼，各自境界、位阶、物品与 60 秒冷却校验）、`joinSect` / `sectQuestCheck` / `takeSectQuest` / `holdTournament`（三场大比，战力由四维、境界、法宝、灵兽决定，每胜贡献 +25 灵石 +30 修为 +10，夺魁另加贡献 +15 灵石 +20 修为 +5））；`src/ui/sect.ts`（`createSectModal`：择师门、宗门名与位阶进度条、宗门任务列表、大比战报与结果）；`src/app.ts`（宗门地标弹窗新增「拜入宗门 / 宗门事务」按钮 `#btn-poi-sect`，`N` 快捷键，调试接口 `openSect()`）；`src/core/{types,game,save}.ts` 增加 `sect` 字段与旧档补齐；`src/sim/simulate.ts` 模拟器每世按五行灵根入宗、定期完成宗门任务与参加大比（`LifeResult.sectId/sectQuests/tournaments/tournamentWins` 参与哈希）；`tests/phase10.test.ts` 14 项（宗门目录、位阶阈值、旧档补全、拜入与赠礼、任务拦截与冷却、材料/丹药任务、晋升提示、大比夺魁/部分胜场/首战失利、模拟器集成）；E2E 第 14 步「宗门」（宗门地标 → 拜入青云宗 +30 灵石 → 巡山护道贡献 +15 → 大比三连胜夺魁灵石 +110，状态即时落盘）；18 个测试文件 160 项全绿，E2E 21 步全过；百局模拟：寿元耗尽 60 / 飞升 40，合体 53% / 大乘 7% / 渡劫 40%，平均境界 7.87（7–9），平均寿元 3162.4 岁 / 1048.8 步，宗门任务 26243、大比 2565（夺魁 2565），图鉴 49/52，哈希 962984983
- [x] 阶段 11 · 藏经阁与功法系统：`src/core/techniques.ts`（三阶功法共 15 本：黄阶/玄阶/地阶；通用 3 本 + 青云宗/丹霞谷/玄冥殿各 4 本；最多同时运转 3 门 `MAX_ACTIVE_TECHNIQUES`；效果类型 `attack / hpMax / mpMax / cultivation / gather`；`canLearnTechnique` 校验宗门、位阶、贡献并给出明确提示；`learnTechnique` / `equipTechnique` / `unequipTechnique`；`techniqueBonuses` / `techniqueAttackBonus` / `techniqueCultivationMult` / `techniqueGatherBonus`；`syncTechniqueStats` 幂等重算气血/灵力上限并保留前世「不灭真身」×1.15、上限提升时同步回血回蓝）；`src/core/{types,game,save,arts,reincarnation}.ts` 接入（`GameState.techniques`、旧档 `ensureTechniques`、修为效果与炼丹修为倍率、百草歌诀采集 +1、`legacyStatMult`）；`src/ui/sect.ts` 宗门弹窗新增「宗门事务 / 藏经阁」页签（`#tech-summary`、`.tech-card`、修习 / 运转 / 收功按钮与锁定提示）；`src/ui/styles.css` 藏经阁样式；`src/app.ts` 普攻与技能叠加功法攻击加成、`setRealm` 调试同步、`startWorld` 补齐功法状态；`src/sim/simulate.ts` 模拟器接入 `tryTechniques` 与 `techniquesLearned` 统计并纳入哈希；`tests/phase11.test.ts` 9 项（目录、可选功法、修习校验、修习/运转/收功、属性同步含前世倍率、旧档补全、修为倍率、采集加成、模拟器集成）；`tests/phase8.test.ts` 平均境界上界调整为 8.5；E2E 第 15 步「藏经阁」（修习青云剑诀/铁骨功/静心诀、贡献 115 → 15、气血上限 264 → 277、灵力上限 183 → 192、3 门运转且存档同步）；19 个测试文件 169 项全绿，E2E 22 步全过；百局模拟：寿元耗尽 57 / 飞升 43，合体 4% / 大乘 53% / 渡劫 43%，平均境界 8.39（7–9），平均寿元 3810.19 岁 / 1264.73 步，功法修习 546，图鉴 49/52，哈希 2790794197
- [x] 阶段 12 · 战斗难度与敌人多样性：`src/core/difficulty.ts`（四档难度 `easy 轻松 / normal 标准 / hard 艰难 / nightmare 炼狱`，各自敌人气血、伤害、精英概率、奖励倍率；`ELITE_HP_MULT = 1.8`、`ELITE_DAMAGE_MULT = 1.4`、`ELITE_REWARD_MULT = 1.6`；`normalizeDifficulty` 旧档/非法值回退标准）；`src/core/combat.ts`（`EnemyKind` 扩至 9 种：新增 `ghost 鬼修`、`puppet 傀儡`、`demonLord 魔将`；`ENEMY_BASE` / `ENEMY_REWARDS`；`EnemyState.elite` 与「精英·」前缀；`createEnemy(..., opts)` / `spawnEnemies(..., opts)` 支持难度倍率与精英概率；`combatReward(enemies, difficulty)` 结算灵石与修为；`enemyKindsForPoi(kind, rng, realmIndex)` 高境界在妖巢/灵脉/遗迹/秘境出现新敌人，低境界保持原组合）；`src/core/sword.ts`（新敌人五行：鬼修水 / 傀儡土 / 魔将火）；`src/render/models.ts`（鬼修 / 傀儡 / 魔将外观与模型）；`src/ui/create.ts`（创角新增难度选择与说明）；`src/ui/hud.ts`（角色栏显示当前难度）；`src/app.ts`（创角传递难度、战斗按难度与精英生成、胜利结算战利品并在结算弹窗单独成行展示「战利品：灵石 / 修为」、`debugApi.setDifficulty`）；`src/core/{types,game,save}.ts`（`GameState.difficulty`、旧档归一化）；`src/sim/simulate.ts` 与 `scripts/simulate.mjs`（`--difficulty` 参数、难度写入摘要与哈希、`losses` 战败统计与战利品累加）；`tests/phase12.test.ts` 12 项（难度目录与归一化、9 种敌人、倍率与精英、精英概率、奖励结算、低高境界敌人组合、图鉴 55 项、新局默认与指定难度、存档保留与非法值归一化、easy 胜 / nightmare 败、模拟器难度摘要与哈希）；E2E 第 12 步新增难度选择校验，第 16 步「战斗难度与敌人多样性」（标准 → 炼狱 → 艰难切换并同步存档，击败精英·鬼修，战利品灵石 +14 / 修为 +6，图鉴收录鬼修）；20 个测试文件 181 项全绿，E2E 23 步全过；百局模拟（标准）：寿元耗尽 48 / 飞升 52，合体 1% / 大乘 47% / 渡劫 52%，平均境界 8.51（7–9），平均寿元 3809.41 岁 / 1264.47 步，战斗 13095（胜 13095 败 0），天劫 551（成 551），图鉴 52/55，哈希 3992501865；其余难度 100 局：轻松 平均 8.49（飞升 51，0 败，hash 1436352868）、艰难 平均 8.62（飞升 62，0 败，hash 1157734826）、炼狱 平均 8.71（飞升 71，胜 12304 败 669，天劫 573 成 571，hash 378359263）
- [x] 阶段 13 · 传送阵互联：`src/core/teleport.ts`（传送阵之间按距离耗灵石传送；`TELEPORT_BASE_COST = 10`、`TELEPORT_COST_PER_TILE = 0.5`；`isTeleportActivated` 以 `visitedPoiIds` 判定亲身到访即激活；`teleportCost` / `teleportNodes` / `teleportCheck`（非传送阵、自身、未激活、灵石不足等明确提示）/ `teleportTo`（扣灵石、移动至目标阵、写入见闻记录））；`src/ui/teleport.ts`（`createTeleportModal`：灵石栏、每座传送阵的状态/距离/路费/锁定原因与传送按钮、初始与结果消息）；`src/app.ts`（传送阵地标 `poi.kind === 'teleport'` 新增「启动传送阵」按钮 `#btn-poi-teleport`、`openTeleport(fromPoiId, force)`、传送后同步镜头与存档、调试接口 `openTeleport(poiId)`、`destroyWorld` 重置）；`src/ui/map.ts`（世界地图上为传送阵绘制激活状态光环并在图例标注「（到访激活）」）；`src/ui/guide.ts`（新手指引新增传送阵说明）；`src/ui/styles.css` 传送阵弹窗样式；`src/sim/simulate.ts` 与 `scripts/simulate.mjs`（模拟器在传送阵处自动传送到已激活传送阵，新增 `teleports` 统计并纳入哈希，报告打印「传送 N」）；`tests/phase13.test.ts` 9 项（世界传送阵数量与定义、激活判定、路费计算、节点列表、校验失败/成功分支、传送扣费/移动/见闻、双向互通多次扣费、存档保留激活状态、模拟器接入与哈希复现）；E2E 第 17 步「传送阵互联」（到访激活 → 未激活禁用 → 到访第二座激活 → 传送回第一座 → 灵石扣除、位置与存档同步）；21 个测试文件 190 项全绿，E2E 24 步全过；百局模拟（标准）：寿元耗尽 44 / 飞升 56，大乘 44% / 渡劫 56%，平均境界 8.56（8–9），平均寿元 3830.62 岁 / 1271.54 步，战斗 13168（胜 13168 败 0），天劫 556（成 556），传送 1727 次，图鉴 52/55，哈希 896492199；其余难度 100 局：轻松 平均 8.48（飞升 49，0 败，hash 653521226）、艰难 平均 8.58（飞升 58，0 败，hash 1682905362）、炼狱 平均 8.74（飞升 74，胜 12246 败 738，天劫 575 成 574，hash 2311064763）

- [x] 阶段 14 · 御兽系统（灵兽技能、进化、兽栏、AI 命名与传说）：`src/core/beasts.ts`（`BEAST_DEFS` 定义苍狼 / 赤瞳灵虎 / 青鳞蟒三系灵兽的兽技与进化：兽技含名称、冷却、伤害倍率与 `stun / burn / freeze / armorBreak` 效果及描述；进化形态「霜月狼王 / 赤瞳虎王 / 玄水蛟」需亲密度满 5 并消耗指定灵材与灵石，提供额外攻击与更强兽技；`beastSkillOf` / `beastAttackTotal` / `beastStable` / `switchBeast` / `beastEvolutionCheck` / `evolveBeast` / `beastSkillText` / `applyBeastSkillEffect`）；`src/core/arts.ts` 扩展 `BeastState`（`evolved` / `legend`）与 `ArtsState.stable` 兽栏（最多 3 只，旧档 `ensureArts` 自动补齐并把出战灵兽同步入栏）；`src/core/{game,save}.ts` 同步字段与旧档补齐；AI 层新增 `beast` 任务类型（`src/ai/types.ts`、`src/ai/schemas.ts` 的 `validateBeastLegend`、`src/ai/prompts.ts` 的 `buildBeastLegendMessages`、`src/ai/director.ts` 的 `generateBeastLegend`、`src/ai/providers/scripted.ts` 确定性应答），AI 只为灵兽赐名与写传说，数值全部由规则层决定；`src/app.ts` 战斗主循环中灵兽普攻改用 `beastAttackTotal` 并自动按冷却施展兽技（伤害、状态、浮字、击倒结算与战斗共用流程），百艺工坊提供「请高人赐名」回调，AI 失败时走统一无兜底错误弹窗；`src/core/sect.ts` 宗门大比战力改用御兽总攻击；`src/ui/arts.ts` 御兽页展示亲密度、兽技、传说、喂食、进化材料与按钮、兽栏切换和赐名按钮；`src/ui/styles.css` 新增御兽传说样式；`src/sim/simulate.ts` 与 `scripts/simulate.mjs`（模拟器接入兽栏补充、喂食、进化与兽技施展，新增 `beastSkills` 统计并纳入哈希，报告打印「兽技 N」）；`tests/phase14.test.ts` 10 项（灵兽目录与兽技校验、兽技随进化切换、攻击加成计算、驯服入栏与兽栏切换、亲密度与进化条件提示、进化消耗与日志、进化失败不消耗、兽技状态写入、AI 赐名校验与脚本化应答、模拟器集成与哈希复现）；E2E 第 18 步「御兽系统」（喂食亲密度 1→2，AI 赐名「霜月」并写入传说与存档，进化「霜月狼王」消耗 60 灵石 + 寒铁×2 + 妖丹×1，兽栏切换赤瞳灵虎再切回）；22 个测试文件 200 项全绿，E2E 25 步全过；百局模拟（标准）：寿元耗尽 43 / 飞升 57，合体 1% / 大乘 42% / 渡劫 57%，平均境界 8.56（7–9），平均寿元 3802.75 岁 / 1262.25 步，战斗 13078（胜 13078 败 0），天劫 556（成 556），兽技 4474 次，图鉴 52/55，哈希 615651962；其余难度 100 局：轻松 平均 8.53（飞升 55，0 败，hash 1109754421）、艰难 平均 8.60（飞升 60，0 败，hash 2041496454）、炼狱 平均 8.73（飞升 73，胜 12796 败 138，天劫 573 成 573，hash 1706864133）
- [x] 阶段 16 · 大世界重构与随机金手指：世界 80→160 格（`WORLD_SIZE=160`、双层远山剪影环/雾色裙边/流云、FOV 55、远雾 300、自由视角：右键拖拽旋转俯仰与滚轮 8–120 格缩放、默认距离 36/俯角 0.8）、程序化像素地表纹理（128px 画布 NearestFilter）、地标建筑群（中央广场+主建筑放大+环路民居+石灯笼，聚落广场半径 3.4–5.2）、双层树冠与草丛植被；开局随机金手指六路线（`src/core/golden.ts`：戒指老爷爷修为×1.15 与 45 秒冷却请教、签到系统按游戏日连签递增且第七日额外聚气丹、小绿瓶采集+1 与确定性催熟、随身空间三畦灵田播种消耗一株收获×3、系统面板采集/探索/赚灵石三线任务链、扮猪吃虎藏锋伤害×1.3；`GOLDEN_FINGERS` 与 `goldenFingerDef` 在 `src/core/constants.ts`，`rollCharacter` 随机抽取、`createCharacter` 缺失时按名号哈希确定性补发、旧档 `startWorld` 自动补发）；创角金手指卡片（#chips-finger/#finger-card/#btn-reroll-finger 可重开天机）、HUD「金手指」按钮（#btn-golden-finger）与境界行藏锋标记、`src/ui/golden.ts` 金手指面板、伤害/采集/探索三处结算钩子；模拟器 `goldenUses` 统计纳入哈希；`tests/phase16.test.ts` 15 项；E2E 第 19 步（老爷爷请教、藏锋生效、远景截图），26 步全过；23 个测试文件 215 项全绿；百局模拟（标准）：平均境界 8.81（8–9），飞升 81/寿元 19，战斗 10969 全胜，天劫 581 成 581，金手指使用 51998，图鉴 53/55，哈希 3773472358；其余难度 100 局：轻松 8.78（飞升 78，hash 1055809588）、艰难 8.84（飞升 84，hash 970412869）、炼狱 8.92（飞升 92，胜 10614 败 106，hash 2660742320）。
- [x] 阶段 17 · 修炼系统（闭关/心魔/灵根/体质）：新建 `src/core/cultivation.ts` 与 `src/ui/seclusion.ts`——HUD「闭关」四档（静坐调息 1/12 年、闭关一年、长闭关·五载、死关·二十年）快进 `playTimeMs` 与年龄（`advanceAge`），修为按 `cultivationNeeded×0.055×年数×灵根倍率×体质加成×功法倍率×金手指倍率` 结算并回气血（10%/年）回满灵力；灵根淬炼（2.5/年×境界系数，伪→真→玄→地→天）、体质淬炼（2/年，凡体→灵体→玉体→道体，写入 `constitution` 并经 `syncTechniqueStats` 生效）；心魔随闭关岁月与境界累积（心境与体质抗性减免），采集 −1、首访地标 −2、战斗胜利 −3，≥90 阻碍自动破境，触顶死关走火入魔（气血 −35% 上限、修为回噬 −25%、心魔回落 65）；存档保留 `innerDemon/rootProgress/constitutionProgress`（旧档 `ensureCultivation` 归一化）；模拟器每 50 步闭关纳入 `seclusions/devilBacklash` 统计与哈希；`tests/phase17.test.ts` 14 项；E2E 第 20 步（长闭关涨修为积心魔、死关走火入魔），27 步全过；24 个测试文件 229 项全绿；百局模拟（标准）：平均境界 9，飞升 100/寿元 0，战斗 8596 全胜，天劫 600 成 600，闭关 1722（走火入魔 38），图鉴 53/55，哈希 937245010；其余难度 100 局：轻松 9（飞升 100，hash 2838524352）、艰难 9（飞升 100，hash 2814340023）、炼狱 9（飞升 100，胜 8490 败 37，hash 2501968682）。
- [x] 阶段 18 · 五行反应：新建 `src/core/reactions.ts`（元素光环残留 4 秒、相克「五行爆裂」追加 70%、相生「五行连锁」追加 50%、反应后光环转为命中元素可连锁）；`src/core/combat.ts` 抽出并导出 `damageEnemy`（相克倍率/破甲/光环反应/击杀结算统一），`dealDamage` 与 `castSkill` 命中带 `reaction` 字段，`EnemyState` 增 `aura`；app 灵兽普攻与兽技改走 `damageEnemy` 并携带兽元素，术法/兽技命中浮字显示反应名；模拟器 `reactions` 统计纳入哈希；`tests/phase18.test.ts` 10 项；E2E 第 21 步（木术法 × 金灵兽触发五行爆裂），28 步全过；25 个测试文件 239 项全绿；百局模拟（标准）：平均境界 9，飞升 100，战斗 8571 全胜，天劫 600 成 600，五行反应 109，闭关 1708（入魔 48），图鉴 53/55，哈希 442162822；其余难度 100 局：轻松 9（飞升 100，hash 426197974）、艰难 9（飞升 100，hash 1470620220）、炼狱 9（飞升 100，胜 8480 败 50，hash 1775062886）。
- [x] 阶段 19 · 自创术法：新建 `src/core/customSpells.ts`（五行×三形态悟创：裂空 ×1.6 单体高伤、灵爆 ×1.1 自身为心范围、连珠 ×0.75 低耗快冷；耗灵石 100 + 对应元素灵材×2，上限 2 门，技能槽 7/8，伤害=(元素术法基础+悟性×0.35+境界×8)×形态倍率，与原生术法同享五行连携、元素状态效果与五行反应；留空自动命名「五行前缀+形态诀」，可忘却重排）；`ArtsState.customSpells` 存档（旧档 `ensureArts` 补齐）；`playerSkills(c, arts)` 恒追加 `custom1/custom2` 两槽（未创为占位「未创术法」，施放被占位守卫拦截）；百艺「自创」分页（`#arts-tab-custom` 选五行/形态/命名悟创，HUD 槽位名随悟创刷新，键位 7/8）；模拟器主动悟创并施放（`customCreated` 统计纳入哈希）；`tests/phase19.test.ts` 12 项；E2E 第 22 步（悟创「E2E裂空诀」耗灵石 100 + 凝露草×2、槽位显示、按 7 施放命中），29 步全过；26 个测试文件 251 项全绿；百局模拟（标准）：自创术法 200（每局满 2 门），五行反应 1471，金手指 40468，闭关 1710（走火入魔 50），图鉴 53/55，哈希 2440994166；炼狱百局：败 5，反应 18023，hash 1447536176。
- [x] 阶段 20 · 魔君讨伐：新建 `src/core/boss.ts`（Boss 气血×6/伤害×1.6、6s 范围技半径 3.5 伤害×1.2、半血召唤鬼修+傀儡、秘境 realm≥4 概率 0.3 降临 demonLord/realm≥2 概率 0.12 降临 ghost、遗迹 realm≥3 概率 0.18 降临 demonLord、讨伐奖励灵石 60+境界×10/修为 25+境界×5/妖丹×2/破境丹×1）；`combat.ts` EnemyState.boss/skillTimer/summoned 与 tickCombat 范围技/召唤事件；app 开战判定与结算、HUD 专属血条 `#boss-bar`、`debug.spawnBoss`；模拟器魔君 25% 降临与 `bossKills` 统计入哈希；`tests/phase20.test.ts` 11 项；E2E 第 23 步（spawnBoss 降临、血条显示「魔君·罗睺」、讨伐结算含破境丹），30 步全过；27 个测试文件 262 项全绿；百局模拟（标准）：魔君讨伐 191，闭关 1698（走火入魔 53），图鉴 53/55，哈希 3072570425；轻松/艰难/炼狱哈希 2534887189/4036950048/1575793588。
- [x] 阶段 21 · 魔君狂暴：魔君二阶段——气血 ≤30% 进入「狂暴」改名并增速×1.4、伤害×1.5、范围技冷却 6→4s/半径 3.5→4.5；≤10% 进入「嗜血」再增速×1.3、伤害×1.8、冷却 3s/半径 5；阶段只触发一次并产生 `enrages` 事件（浮字「魔君狂暴/嗜血！」+发光血条 `.enraged` 脉动）；狂暴讨伐奖励 ×1.5 并结算告示；模拟器 `bossEnrages` 统计入哈希；`tests/phase21.test.ts` 10 项；E2E 第 24 步（压血至 25% 触发狂暴、血条变色改名、狂暴讨伐结算），31 步全过；28 个测试文件 272 项全绿；百局模拟（标准）：魔君讨伐 202（狂暴 157），哈希 889494774；轻松/艰难/炼狱哈希 1354010497/4261430649/260728328。
- [x] 阶段 22 · 洞府经营：新建 `src/core/cave.ts`（四阶洞府：简陋草庐→清修洞府 150 灵石+凝露草×2→灵秀福地 400+灵晶×2+火灵花×2→紫府仙宫 900+灵晶×5+阳炎草×3+妖丹×1；灵田 1→2→3→4 畦、聚灵阵修为 ×1/1.06/1.12/1.2、丹房炼丹提品 8%/15%/22%；灵田播种灵草、120 秒成熟、收获 ×2（紫府 ×3））；`applyEffects` 修为乘洞府聚合倍率、`alchemyAttempt` 品质概率提品；HUD「洞府」按钮与 `src/ui/cave.ts` 面板（`#btn-cave-upgrade`/`#btn-cave-plant-<畦>-<灵草>`/`#btn-cave-harvest-<畦>`）、`debug.openCave/setCaveLevel`；模拟器经营洞府（`caveUpgrades`/`caveHarvests` 入哈希）；`tests/phase22.test.ts` 11 项；E2E 第 25 步（晋升清修洞府开二畦、播种凝露草、未熟禁采、成熟收获），32 步全过；29 个测试文件 283 项全绿；百局模拟（标准）：洞府晋升 5、灵田收获 4077、图鉴 54/55、哈希 3585905694；轻松/艰难/炼狱哈希 1863158772/518414196/2641399813。
- [x] 阶段 23 · 魔君专属掉落：讨伐魔君按种类掉落专属宝材——罗睺→魔君残魂（狂暴 ×2）、幽姬→镇魂玉 ×2（狂暴 ×3）、无相→傀儡芯核（结算行明示）；新物品登记 `ITEM_DEFS` 并入图鉴与坊市定价（残魂 120/镇魂玉 80/芯核 90）；百艺锻台新增噬魂剑（寒铁×2+残魂+妖丹，攻击 +22）与玄冥傀儡臂（玄铁矿×2+芯核，攻击 +18）两件顶级法宝（坊市价 360/300）；模拟器讨伐胜利发放掉落并 `bossDrops` 统计入哈希；`tests/phase23.test.ts` 5 项；E2E 第 26 步（讨伐罗睺得残魂、锻台铸成噬魂剑），33 步全过；30 个测试文件 288 项全绿；百局模拟（标准）：Boss掉落 311 件、魔君讨伐 213（狂暴 159）、图鉴 55/60、哈希 2344883003；轻松/艰难/炼狱哈希 2285452569/3142703879/199483884。
- [x] **阶段 24** · 宗门领地战：`src/core/sect.ts` 新增 `TERRITORIES` 六块无主之地（青石矿脉/凝露谷/临渊渡口/噬妖窟/上古遗台/天机秘境，防务 120–570 随境界 +15/境），`attackTerritory` 以宗门战力（`tournamentPower`）对敌方防务（±15% 虚实）出征，胜则纳入 `territoriesHeld`；`collectTerritory` 按日产出收取灵石（封顶积压七日），出征冷却 45 息。`src/ui/sect.ts` 主页签新增「领地争夺」区（`#btn-territory-attack-<id>`/`#btn-territory-collect`），模拟器 `tryTerritory` 每 15 步出征/收取并入哈希；`tests/phase24.test.ts` 9 项，E2E 第 27 步覆盖夺地与收取。
- [x] **阶段 25** · 领地防御战：`territoryRaidCheck` 每日冷却判定敌袭（命中率 30%+治下×5%，种子确定性），守军战力=目标防务+宗门战力×0.3，守住缴获三日产出灵石、失守则最弱治下脱离；宗门战力每块治下 +15。宗门面板「领地争夺」区显示战报（`#sect-raid-msg`），调试接口 `raidTerritory()`。模拟器 `tryTerritory` 内置遇袭结算（`territoryRaids/Repels/Lost` 入哈希）；`tests/phase25.test.ts` 7 项，E2E 第 28 步覆盖击退缴获。
- [x] **阶段 26** · 三宗声望与外交：`SectState.regard` 三宗声望（-100..100，本宗入宗 50，任务 +2、大比按胜场 +2/胜），`marketDiscountMult` 按本宗声望折扣坊市购价（最高 -20%）；`joinSect` 开放转投他门（献礼 50 灵石、原宗声望 -20、新宗 +30、贡献重置 10），敌袭战报点名声望最低的敌宗；宗门面板「三宗声望」区（`#sect-regard-<id>`）与常驻三宗卡片（本宗按钮禁用）；模拟器 `tryDiplomacy` 偶发转投（`sectSwitches` 入哈希）；`tests/phase26.test.ts` 11 项，E2E 第 29 步覆盖折扣与转投。
- [x] **阶段 27** · 声望里程碑：敌意至极（声望 ≤ -50）可迎战敌宗使者（`sectChallenge`，战力 `150 + 最大(0,-声望)*3 + 境界*20`，胜得 `100 + 境界*10` 灵石、敌宗声望 +15，败本宗声望 -10，冷却 1 日）；交情至深（最友好 ≥ 60）可收结盟大礼（`sectGift`，灵石 80 + 对方赠礼入囊、对方声望 +5，冷却 3 日）；宗门面板按钮 `#btn-sect-challenge`/`#btn-sect-gift`、调试 `challengeSect()`；模拟器里程碑计数入哈希（挑战罕见、大礼 952）；`tests/phase27.test.ts` 10 项，E2E 第 30 步覆盖收礼 +80 与迎战 +190。
- [x] **阶段 28** · 轮回商铺：六件跨轮回货品逐级购买（前世积蓄/宿世根骨/宿世慧根/旧日同门/幼年灵宠/护道残符，价格随级递增），`applyLegacyToState` 开局生效，`MetaState.reincarnationShop` 持久化，面板 `#btn-shop-<id>` 并落盘；模拟 `shopBuys` 入哈希（百局购入 14 次）；`tests/phase28.test.ts` 9 项，E2E 第 31 步覆盖购入耗 2 点并落盘。
- [x] **阶段 29** · 渡劫护法：天劫前自选护法（无人/灵兽 -15%/护身符 -25% 耗符/洞府阵 -20% 需清修洞府），`chooseGuardian` 选定并登记 `pendingGuardian`，引雷时消费并写入渡劫日志；突破弹窗 `#btn-guard-<id>`；模拟 `tribulationGuards` 入哈希（百局 423）；`tests/phase29.test.ts` 9 项，E2E 第 32 步覆盖选符引雷。
- [x] **阶段 34** · 天象与昼夜氛围：新建 `src/render/sky-utils.ts`（太阳弧线、入夜因子、日月方向、月光接力光源、`skyState`）；天幕加入 340 颗恒星、太阳/月亮光晕精灵（随相机布置、夜间显现）；`setTimeOfDay` 改用 sRGB 调色并联动雾色/水面/尘埃/云层/远山剪影；修复天气覆盖昼夜环境光的问题（天气仅按比例修正当刻环境光）；debug `setHour(hour)`；`tests/phase34.test.ts` 9 项；E2E 40 步全过；截图 `29_sky_noon/dusk/night.png`。
- [x] **阶段 33** · 敌人造型差异化：人形敌人专属剪影（山匪头巾额带与兽皮肩披、散修斗笠与系带、魔修双角血色灵气环、鬼修半透明幽体幽光核心并离地漂浮、傀儡金属球形关节与胸口符核面甲、魔将双角肩甲披风与大灵气环）；`metalMat` 金属材质与 `decorateEnemyModel` 装饰网格；`tests/phase33.test.ts` 7 项；E2E 40 步全过。
- [x] **阶段 32** · 地标建筑造型深化：全部 11 类地标升级（民居石台基/出檐压边/宝顶/十字窗棂；城镇三层飞檐楼阁；坊市条纹棚布与挂灯；宗门重檐翘角山门、金框匾额、火盆石狮；遗迹与秘境自转古阵符环、悬浮灵核；灵脉/传送阵悬浮灵晶；妖穴妖瞳与石笋；灵田稻草人；古碑香炉）；`WorldRender` 采集群组内 `userData.spin/bob` 部件逐帧驱动符环自转与灵晶浮动，并为秘境/传送阵/灵脉/古碑加柔光晕；精英与魔君模型体型放大；`tests/phase32.test.ts` 7 项；E2E 40 步全过。
- [x] **阶段 31** · 美术全面升级与本地 AI 同源代理：世界渲染启用 ACES 色调映射、SRGB 输出与冷色补光；太阳弧线昼夜光照重写（日出日落光影、补光与水面/尘埃随昼夜变化）；灯笼暖光晕精灵（`makeGlowSprite`）、150 粒飘浮尘埃粒子（`buildAmbientDust`）；植被多样化（松柏双锥 + 阔叶球冠双树形，平原偶见粉色花树）；界面氛围（`.world-screen::after` 暖调晕影、弹窗入场/标题灵光/按钮金晕动效、`prefers-reduced-motion` 适配）；AI 客户端 `effectiveChatEndpoint` 在本地预览默认走 `/ai-proxy`（`vite.config.ts` 开发与预览服务端代理）避免浏览器跨域拦截；`tests/phase31.test.ts` 6 项；E2E 40 步全过；百局标准模拟哈希不变（609150962）。
- [x] **阶段 30** · 区域事件链：新建 `src/core/regionEvents.ts`（四条连锁：灵脉→坊市灵脉外溢购价 8 折持续 2 日、妖穴→灵田妖窟清剿采集 +1、遗迹→秘境古阵共鸣修为 +40、坊市→宗门名声远播本宗声望 +5 或灵石 +30），到访窗口 20 分钟、同一连锁冷却 10 分钟；坊市购价/采集/地标故事与指引接入，模拟 `regionChains` 入哈希（百局 8106）；`tests/phase30.test.ts` 10 项，E2E 第 33 步覆盖灵脉后访坊市按折购买；
