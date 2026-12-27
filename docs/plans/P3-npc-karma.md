# P3 方案 · NPC 与关系账本

> 状态：已完成 ｜ 2026-12-28
> 上游：`docs/MASTERPLAN.md` 四「世界模拟模型」、五「事件导演」

## 目标
让世界不再只有玩家一个人：地图上有会移动、会衰老、会死去的 NPC 与五个势力；玩家与他们的每一次交集都会写进关系账本与因果账本，并在未来某个月兑现。

## 范围（只做 P3，不越界到 P4 事件导演）
1. **势力**（5 个，固定定义 + seed 决定数值）：青云宗、玄天剑宗（正道）、血河魔教（魔道）、万宝商盟（商盟）、散修联盟（散修）。字段 `id, name, alignment, power, wealth, territory[], relationToPlayer`。
2. **NPC 生成**（`src/core/npc.ts`）：每局 40–56 人，字段 `id, name, role, factionId, locationId, realmId, age, lifespan, alive, trust, grudge, gratitude, trait, memories[], lastMetTurn`。名字复用 `SURNAMES/GIVEN_NAMES` 去重；境界 0–5 加权，年龄落在寿元内；初始位置随机地格（宗门势力偏好宗门格）。
3. **月度演化 `tickWorld(state)`**（纯函数、确定性）：在 `advanceMonth` 末尾调用。
   - 每 3 个月：NPC 30% 概率移到相邻格；每 12 个月：20% 概率小境界/大境界提升（上限 5）。
   - 每年（month===1）：`age+1`，超过寿元则 `alive=false` 并写日志。
   - 每月：检查因果账本到期条目（见 4）。
   - 全部用 `hash01(seed, turn, npc.id)` 局部确定性随机，**不消耗** `rngCounter`，保证现有事件随机序列零回归。
4. **因果账本** `KarmaEntry { id, kind: '恩'|'仇'|'债'|'约'|'缘', npcId, text, createdTurn, dueTurn, weight, resolved, failed? }`。
   - 到期后 80% 概率立即兑现，否则顺延；超期 6 个月强制兑现（NPC 已死则标 `failed`）。
   - 兑现效果直接落到角色：恩→灵石/修为/属性；仇→气血/灵石/心魔；债→灵石；约→修为+信任；缘→心境+信任。
   - 每次兑现写一条 `event` 日志「【因果·X】…」。
5. **社交行动**（`src/core/social.ts`，各耗 1 精力）：
   - `talkTo` 交谈：信任 +3~8，心境 +1；信任 ≥30 时产生「约」因果（每 NPC 一次）。
   - `giftNpc` 赠礼：耗 5 灵石，恩情 +12，产生「恩」因果（due 12~36 月）。
   - `askHelp` 求助：恩情+信任 ≥40 时获修为 +8~20 或灵石 +10~20，恩情 −15；否则被拒（信任 −2）。
   - `offerPact` 结约：信任 ≥30 时产生「约」因果（due 12~24 月），信任 +10。
   - `provoke` 挑衅：怨恨 +25，心魔 +2，产生「仇」因果（due 6~18 月）。
6. **UI**（`GameScene`）：
   - 地图地格右下角画 NPC 存在标记（小圆点）。
   - 中栏底部「此地人物」一排 chip（最多 4 个），点击打开社交面板。
   - 社交面板（复用事件面板位置）：NPC 名/身份/境界、信任/怨恨/恩情、最近 3 条记忆、六个按钮（交谈/赠礼/求助/结约/挑衅/离开）。
7. **存档 v4**：`SAVE_VERSION=4`、`SAVE_KEY='wanjie-save-v4'`；v1/v2/v3 → v4 迁移时按 seed 补全 `factions/npcs/karma`；`loadGame` 兼容读 v3 旧键。
8. **模拟**：`simulate.mjs` 均衡策略在城镇遇到 NPC 时 25% 概率随机社交；输出 `karmaCreated / karmaResolved / karmaRate`。

## 改动文件
- 新增 `src/core/npc.ts`、`src/core/social.ts`、`tests/social.test.ts`
- 修改 `src/core/types.ts`（Npc/Faction/KarmaEntry/GameState 新字段）、`src/core/constants.ts`（SAVE_VERSION=4）、`src/core/engine.ts`（startGame 生成 NPC、advanceMonth 调 tickWorld、导出 cloneState/addLog/autoAdvanceIfExhausted）、`src/core/save.ts`（v3→v4 迁移与旧键兼容）、`src/ui/GameScene.ts`（NPC 标记、人物栏、社交面板）、`scripts/simulate.mjs`、`docs/ROADMAP.md`、`docs/PROGRESS.md`。

## 验收
- [x] `tests/social.test.ts`：NPC 生成、tick 确定性、因果到期兑现、社交行动、存档 v4 往返与 v3 迁移
- [x] `npm run typecheck` / `test` / `build` / `e2e` 全绿
- [x] `npm run simulate 100` 无崩溃，因果兑现率 99%（200 局同样 99%）
- [x] 截图审阅：人物栏不遮挡地图与按钮；社交面板文字不溢出（06–09 截图）
- [x] 提交并打 tag `p3`

## 不做
事件导演权重体系、心魔/天劫/宗门事件、战斗、宗门系统、轮回传承消费（P4–P7 再做）。
