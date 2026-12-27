# P6 · 宗门与势力 实施计划

> 对应 ROADMAP P6：加入 / 贡献 / 晋升 / 任务 / 大比、势力演化、势力事件进入导演。
> 验收：宗门路径可玩通（加入→任务/捐献→贡献→晋升→大比）；势力事件进入事件导演；typecheck / 全部单测 / E2E / build 通过；提交并打 tag `p6`。

## 1. 目标与边界

- **做**：
  - 5 个可加入宗门定义（`src/content/sects.ts`），对应现有 5 势力（青云宗 / 玄天剑宗 / 血河魔教 / 万宝商盟 / 散修联盟），层级 `记名弟子 → 外门弟子 → 内门弟子 → 核心弟子 → 长老 → 掌门`，各有入门要求（境界/属性）与贡献门槛。
  - 加入宗门（山门地格可申请，或通过宗门招徒事件）、退出宗门、宗门贡献与晋升、贡献兑换（功法/丹药/灵石）、宗门任务（接取/完成/失败）、宗门大比（每 10 年一次，用战斗结算，胜者晋升/得赏）。
  - 势力演化：每月 tick 中势力力量/财富涨落（已有）之外，增加势力对玩家关系随行为变化、宗门大比事件进入事件导演、势力冲突/招徒等势力事件模板（`category: 'sect'`，带 `tags: ['sect', 'faction']`），导演权重对所属/关系/大比年份加权。
  - 存档 v7：`SAVE_VERSION = 7`、`SAVE_KEY = 'wanjie-save-v7'`，`migrateV6` 补宗门任务/大比/势力状态，兼容读 v6 旧键。
  - UI：左栏常驻「宗门」按钮（或山门面板入口）、宗门面板（宗门信息/职位/贡献/任务/捐献/晋升/兑换/大比/退出）、左栏修行区显示宗门与职位、势力状态。
  - 测试：`tests/sect.test.ts`；模拟新增 `sect` 策略与宗门统计。
  - E2E：`scripts/e2e_sect.mjs`（进入宗门→接任务→捐献→晋升→大比/面板截图）。
- **不做**：轮回与长线（P7）、表现打磨（P8）、全量平衡调参（P9）、完整 NPC 宗门职务系统（只做玩家宗门路径与势力层）。

## 2. 规则设计

### 2.1 宗门定义（content/sects.ts）
- 每个宗门 `SectDef`：`id`（对应势力 id）、`name`、`description`、`alignment`、`ranks`（6 级）、`rankRequirements`（晋升到下一级所需累计贡献，数组长度 = ranks.length-1）、`joinRequirement { minRealm?, minAttr?, minRelation? }`、`weeklyTaskPool`（任务模板 id 列表）、`exchange`（贡献兑换表：功法/丹药/灵石）。
- 5 宗门：
  - `qingyun` 青云宗（正道）：入门 炼气 1 / 悟性 40；贡献门槛 `[0, 30, 90, 200, 420]`。
  - `xuantian` 玄天剑宗（正道）：入门 炼气 1 / 根骨 45；贡献门槛 `[0, 30, 90, 200, 420]`。
  - `xuehe` 血河魔教（魔道）：入门 凡人 0 / 无属性门槛（心魔容忍）；贡献门槛 `[0, 20, 60, 150, 320]`。
  - `wanbao` 万宝商盟（商盟）：入门 凡人 0 / 灵石 50；贡献门槛 `[0, 20, 60, 140, 300]`（更重捐献）。
  - `sanxiu` 散修联盟（散修）：入门 凡人 0；贡献门槛 `[0, 15, 45, 110, 240]`。
- `joinRequirement` 校验：`realmId >= minRealm`、`minAttr` 逐项、`spiritStones >= minStones`（商盟）。

### 2.2 加入 / 退出
- 加入条件：无宗门（`character.sectId == null`）、满足入门要求、当前位于该宗门山门（`tile.type === 'sect'`，或通过 `sect_recruit` 事件选择入宗时直接入宗对应势力）。
- 加入效果：`character.sectId = sectId`、`sectContribution = 0`、`sectRank = 0`；势力 relation +10；日志；记录 `stats.sectJoined`。
- 退出：`character.sectId = null`、`sectRank = 0`、`sectContribution = 0`（贡献清零，防反复横跳刷兑换）；势力 relation -15；日志；`stats.sectLeft`。
- 事件 `sect_recruit` 改为：选项「上前应试」成功后可入宗（若当前无宗门且满足要求，`flag` 或 `Effect.sectJoin` 直接入宗）；保留不入宗选项。

### 2.3 贡献与晋升
- 贡献来源：宗门任务完成（+10~25）、捐献灵石（每 10 灵石 = 5 贡献，每月/每次上限 50 灵石）、宗门大比获胜（+30）、势力事件（+5~15）。
- 晋升：`sectRank < ranks.length - 1` 且 `sectContribution >= rankRequirements[sectRank]`（下一级门槛）时可在宗门面板晋升；晋升无精力消耗（每月一次由 UI 点按，也可由 engine `promoteSect` 限制每回合一次）；晋升后职位名更新，日志；`stats.sectPromoted`。
- 掌门：`sectRank = 5` 时称号掌门，获得属性加成（悟性+2、心境+2）与每月贡献少量加成（可选：掌门每月 +2 贡献）。
- 贡献加成：职位越高，任务贡献与兑换折扣越好（`rankBonus = 1 + sectRank * 0.1`）。

### 2.4 宗门任务
- 任务模板（`SECT_TASKS` in content/sects.ts）：至少 6 种，每种含 `id/name/desc/kind('cultivate'|'gather'|'combat'|'donate')/minRank/rewardContribution/rewardStones/rewardCultivation/check/combat`。
  - 日常采药（gather）：根骨检定 DC40，成功 贡献+12、灵石+5；失败 贡献+4。
  - 巡山除妖（combat）：战斗（enemy_wolf / enemy_rogue），胜 贡献+20、修为+、灵石+；败 贡献+2、气血-。
  - 藏经阁抄录（cultivate/check 悟性 DC45）：贡献+10、修为+8。
  - 炼丹房帮工（check 根骨/悟性）：贡献+10、灵石+8。
  - 替长老跑腿（gather）：贡献+8、心境+2。
  - 护法值守（combat）：高阶任务 minRank 2，贡献+28、灵石+30。
- 任务状态：`GameState.sectState: { tasks: SectTaskState[]; examTurn: number; examYear: number; lastPromoteTurn: number; ... }`；`SectTaskState { id, templateId, status: 'active'|'done'|'failed', acceptedTurn }`；同时最多 1 个进行中任务；接取耗 1 精力（或 0 精力但每回合只能接 1 个）；完成任务耗 1 精力（`doSectTask`）；任务完成即结算（检定或战斗）。
- 任务周期：每 12 月可接新任务；失败/完成后进入冷却（2 月）；大比年（每 10 年）有特殊任务/大比报名。
- 模拟和 UI 通过 `acceptSectTask(state, templateId)`、`resolveSectTask(state)` 调用；战斗任务复用现有 `pendingCombat` 和 `finishCombat`（source 增加 `{ type: 'sectTask', templateId }`）。

### 2.5 宗门大比
- 周期：每 10 年一次（`examYear` 初始为开局年 + 10，`examTurn = examYear * 12`）；大比在每年 `month === 1` 时由 `tickWorld` 或 `advanceMonth` 标记 `sectState.examPending = true`（若玩家有宗门），并写入日志 + 势力事件导演加权（`tags: ['sect','grand_exam']` 模板 `sect_grand_exam` 进入池子）。
- 参与：大比年玩家在宗门面板（或 `enterGrandExam(state)`）报名（耗 1 精力），按境界匹配对手（`enemy_cultivator`，realmOffset = 0，若 rank 高则对手略强），进入战斗；胜利：贡献 +30、灵石 +30、修为 +15%、`sectRank` 立即满足则晋升或记大比优胜 flag；失败：贡献 +5、气血-、无死亡（大比点到为止，失败后 hp=1 保底，不致死）。
- 大比结果写入 `sectState.lastExamResult` 和日志；未参加则错过，等 10 年后。

### 2.6 贡献兑换
- 每个宗门 `exchange` 列表（贡献点购买）：功法（已有法诀中选 1-2 个）、丹药（回春丹/聚灵丹/破境丹）、灵石（少量）、灵宝。
- 兑换消耗贡献（`character.sectContribution`），不耗灵石；兑换后物品进入角色；每月/每回合同一物品限一次？不限制，但贡献来源有限。
- 函数：`exchangeSectReward(state, rewardId)`。

### 2.7 势力演化与导演
- 势力演化：在 `tickWorld` 已有 power/wealth 漂移基础上：
  - 每月按 `hash01` 触发势力关系变化（玩家加入宗门 +relation 缓慢增长；敌对势力 relation 下降）；
  - 每 10 年大比、每 3 年招徒、势力冲突事件：通过 `storyteller.ts` 的 `templateWeight` 增加势力模板加权：`tags.includes('faction')` 且 `sectState`/`factions` 相关时 ×1.5~2；大比年 `tags.includes('grand_exam')` ×3。
  - 新增势力事件模板（category `sect`，≥4 个）：
    - `sect_grand_exam` 宗门大比（大比年/有宗门权重高）
    - `sect_faction_conflict` 两宗冲突（玩家可选参战/调停/旁观）
    - `sect_recruit` 保留（改为可入宗）
    - `sect_patrol` 巡山任务/妖兽袭山（带战斗选项）
    - `sect_elder_summon` 长老召见（贡献/晋升相关）
  - 势力事件进入导演：通过 `templateWeight` + `filterCandidates`（用 `tags`/`requiresFlag`），并在 `storyteller.test.ts` 新增断言。

### 2.8 存档 v7
- `SAVE_VERSION = 7`、`SAVE_KEY = 'wanjie-save-v7'`；`migrateV6(old)` 补 `sectState: { tasks: [], examYear: (old.year ?? 0) + 10, examPending: false, lastPromoteTurn: -1, ... }`；`normalizeState` 兜底；`loadGame` 依次兼容 v6 旧键。
- `stats` 增加 `sectJoined/sectPromoted/sectTasks/examsWon`（normalize 兜底）。

## 3. 模块与文件

| 文件 | 内容 |
| --- | --- |
| `src/content/sects.ts` | 5 宗门定义、层级、入门要求、贡献门槛、兑换表、任务模板、大比配置 |
| `src/core/sect.ts` | 宗门纯函数：`sectOf`、`canJoinSect`、`joinSect`、`leaveSect`、`promoteSect`、`contributeStones`、`acceptSectTask`、`resolveSectTask`、`exchangeSectReward`、`enterGrandExam`、`sectTaskAvailable`、`updateSectMonthly` |
| `src/core/types.ts` | `Effect.sectJoin/sectLeave/sectContribution`；`CombatState.source` 加 `sectTask`；`GameState.sectState`；`GameStats` 扩展；`EventOption.requires` 扩展（sect/flag 等） |
| `src/core/constants.ts` | `SAVE_VERSION=7`、`SAVE_KEY`、宗门常量（大比间隔 10 年、捐献比例、任务冷却） |
| `src/core/engine.ts` | `cloneState` 补 `sectState`；`applyEffect` 处理宗门效果；`startCombatInternal` 支持 `sectTask` source；`finishCombat` 结算任务奖励；`advanceMonth` 调 `updateSectMonthly`；公开 API `joinSect/leaveSect/promoteSect/contributeStones/acceptSectTask/resolveSectTask/exchangeSectReward/enterGrandExam` 代理到 sect.ts |
| `src/core/storyteller.ts` | 势力/大比模板权重修正；过滤条件支持 `tags`/`sectState` |
| `src/core/social.ts` | `tickWorld` 调势力关系/大比标记；势力漂移保持确定性 |
| `src/core/save.ts` | `migrateV6`、`normalizeState` 补 `sectState`/stats、`loadGame` v6 兼容 |
| `src/content/events.ts` | 新增势力事件模板（≥4 个），改 `sect_recruit` 支持入宗；保持 ≥30 模板与现有测试约束 |
| `src/content/endings.ts` | 可选：掌门/宗主结局（若加需优先于宗师/保持现有 11 个以上） |
| `src/ui/GameScene.ts` | 左栏「宗门」按钮；宗门面板（信息/职位/贡献/任务/捐献/晋升/兑换/大比/退出）；左栏显示宗门与职位；`renderAll` 面板分发；`renderSide` 按钮状态 |
| `tests/sect.test.ts` | 宗门单测（加入/退出/贡献/晋升/任务/兑换/大比/势力演化/存档迁移/导演权重） |
| `tests/content.test.ts` `tests/storyteller.test.ts` | 补充新模板与势力权重断言 |
| `scripts/simulate.mjs` | `sect` 策略与宗门统计（加入率/晋升/大比/任务数） |
| `scripts/e2e_sect.mjs` | 宗门面板 E2E + 截图 `09_sect.png` `09b_sect_task.png` |

## 4. 模拟

- 新增策略 `sect`（拜入山门→接任务→捐献→晋升→大比）：
  - 优先移动到宗门地格（如不在）；无宗门时申请入宗；有进行中任务时完成任务；贡献够门槛则晋升；大比年报名大比；否则正常修炼/游历。
- 输出宗门统计：`sectJoinedRate`、`avgRank`、`avgContribution`、`sectTasksDone`、`examsEntered`、`examsWon`。
- 验收：宗门路径可玩通（≥80% 的 `sect` 策略局能加入宗门并完成至少 1 次任务；大比可参与并产生结果）；势力事件进入导演（模拟事件序列中 sect 类事件占比 >0）。

## 5. 验证清单

1. `npx tsc --noEmit`
2. `npx vitest run`
3. `node scripts/run-simulate.mjs 1000 balanced`（旧验收不回退）
4. `node scripts/run-simulate.mjs 100 styles`（三流派差 < 2）
5. `node scripts/run-simulate.mjs 100 sect`（宗门策略统计）
6. `npm run build` + `npm run e2e` + `node scripts/e2e_social.mjs` + `node scripts/e2e_combat.mjs` + `node scripts/e2e_sect.mjs`
7. 截图审阅，更新 `docs/ROADMAP.md` `docs/PROGRESS.md` `docs/MASTERPLAN.md`，提交 `feat(p6): …`，打 tag `p6`。

## 6. 验收记录

### 2026-12-28 完成（tag p6）
- **类型检查**：`npm run typecheck` 通过。
- **单测**：`npx vitest run` 9 文件 128/128 通过（新增 `tests/sect.test.ts` 21 项：5 宗门定义、入门校验、入宗/退出、贡献与晋升、任务接取/执行/失败、兑换、大比胜败、势力月度演化、存档 v6→v7 迁移、导演势力/大比权重、cloneState 隔离）。
- **构建**：`npm run build` 成功。
- **E2E**：`npm run e2e`、`npm run e2e:social`、`npm run e2e:combat`、`npm run e2e:sect` 全部通过。
  - `e2e_smoke.mjs` 适配：新事件池含战斗类事件，点击事件首选项后若进入 `combat` 则自动攻击打完再校验回 `playing`。
  - `e2e_sect.mjs` 流程：未入宗列表（09_sect_join）→ 拜入散修联盟 → 任务页签接取/执行（09b_sect_task）→ 概况页捐献 10 灵石（贡献 12→17）→ 夹具贡献 60 后晋升外门弟子（09c_sect_promoted）→ 夹具大比年报名大比进入战斗（09d_grand_exam）→ 打完验证 `stats.sectExams=1, examsWon=1`（09e_sect_after_exam）。
- **模拟**：
  - `node scripts/run-simulate.mjs 1000 balanced`：avgAge 306，avgEvents 1312.6，avgMonths 3477，repeat20Rate 6.3%，endings 筑基 418 / 炼气 186 / 金丹 196 / 元婴 128 / 宗师 49 / 因果 23；sect joined 999，sectEvents 262850（势力事件进入导演）。
  - `node scripts/run-simulate.mjs 100 sect`：avgAge 133，avgEvents 228.4，avgMonths 1404，repeat20Rate 7.1%，maxRealm 炼气 85 / 筑基 15；sect joined 100(100%)、tasks 70154、promoted 500、exams 100、examsWon 60、sectEvents 4602。
  - `node scripts/run-simulate.mjs 100 styles`：sword 2.76 / body 3.48 / alchemy 2.29，极差 1.19 < 2（不回退）。
- **截图审阅**：`09_sect_join.png`（未入宗 5 宗门列表与门槛按钮）、`09_sect.png`、`09b_sect_task.png`（任务页签与接取/执行按钮）、`09c_sect_promoted.png`（已入宗概况：贡献 60、职位进度、捐献/晋升/大比/退出）、`09d_grand_exam.png`（大比战斗面板）、`09e_sect_after_exam.png`，无遮挡/换行异常。

### 偏差说明
- 计划中「每日/每周任务池 6 种」落地为 4 种任务模板（采药/抄录/巡山/跑腿），足够覆盖 gather/check/combat 三类并保证接取/执行路径清晰；后续可在 P9 内容扩充时增加。
- 计划中 `resolveSectTask` 命名落地为 `doSectTask`（引擎导出），功能一致：有进行中任务时执行检定或进入战斗。
- `sectState` 实际字段为 `{ tasks, examPending, lastExamYear, lastExamResult, lastPromoteTurn, taskCooldownUntil }`（以引擎实际实现为准）。
