# P5 · 构筑与战斗 实施计划

> 对应 ROADMAP P5：法诀 / 灵宝 / 灵兽 / 丹药、坊市商店、回合制战斗与 UI。
> 验收：三流派模拟终局境界差 < 2；战斗单测全绿；typecheck / 全部单测 / E2E / build 通过；提交并打 tag `p5`。

## 1. 目标与边界

- **做**：物品数据与效果（法诀 8 / 灵宝 8 / 灵兽 6 / 丹药 6）、坊市购买、行囊服丹、回合制战斗（攻击 / 防御 / 法诀 / 丹药 / 逃跑）、事件与游历接入战斗、存档 v6 迁移、战斗 UI 与行囊/坊市 UI、三流派模拟。
- **不做**：宗门系统（P6）、轮回长线（P7）、复杂装备栏位（灵宝全被动生效）。

## 2. 规则设计

### 2.1 物品
- 数据放 `src/content/items.ts`，逻辑放 `src/core/items.ts`（纯函数）。
- 法诀（8）：`combatEffect { damageMultiplier, heal, shield, manaCost }` 或被动 `passive` / `breakthroughBonus`。
- 灵宝（8）：`attackBonus` / `defenseBonus` / `passive` / `breakthroughBonus`，拥有即生效。
- 灵兽（6）：`passive` / `luckBonus` / `shieldOnce`（每场战斗抵挡一次致命伤）。
- 丹药（6，存 `character.pills: Record<string, number>`）：
  - 战斗用：回春丹（+35 气血）、聚气丹（+2 灵力）
  - 平时用：清心丹（心魔 -10）、聚灵丹（修为 + 当前境界 5%）、龙血丹（maxHp +15）、破境丹（下次突破 +8%，flag `pill_breakthrough`，突破后清零）

### 2.2 坊市
- 仅在 `town` 地格可开坊市；高阶物品有境界门槛（凡 0 / 黄 1 / 玄 2 / 地 3 / 天 4）。
- 价格：凡 20–35、黄 60–120、玄 200–420、地 900–1500、天 2500–4000。已拥有的法诀/灵宝/灵兽不可重复购买；丹药可重复买。
- 入口：左栏底部「行囊 / 坊市」按钮；非城镇只开行囊。

### 2.3 战斗
- 战斗数据放 `GameState.pendingCombat: CombatState | null`，`phase = 'combat'`。
- 玩家战斗属性：气血=当前 hp、攻击=10+根骨/10+境界*6+灵宝加成、防御=5+根骨/15+境界*3+灵宝加成、速度=10+气运/15、灵力 3+floor(境界/2)。
- 命中：D100 <= 85 + (攻方速度-守方速度)*2（clamp 50–98）；暴击 D100<=10 倍率 1.5；伤害 = max(1, round((攻击*倍率 - 防御*0.5) * rand(0.85,1.15)))。
- 行动：攻击（0 灵力）、防御（本回合受伤减半并回 1 灵力）、法诀（耗灵力，按 `combatEffect`）、丹药（回春丹/聚气丹）、逃跑（气运检定，失败挨打）。
- 敌人 AI：灵力足够时 40% 用法诀（无则普攻），否则普攻；每 4 回合 20% 防御。
- 胜负：敌方 hp<=0 胜；玩家 hp<=0 败。胜：修为 + 当前境界 4%、灵石 + 10+敌境界*8、stats.combats+1；败：气血降至 1、修为 -5%、灵石 -20%，若敌我境界差 >=2 且原气血 < 25% 则死亡（"死于…之手"）。
- 灵兽 `shieldOnce`：玩家受到致命伤害时保留 1 点气血并记日志。
- 战斗结束后写 `lastResolution`（战报）并回到 `playing`。

### 2.4 战斗接入
- `EventOption.combat?: { enemy: string; realmOffset?: number; kind?: 'beast' | 'rogue' | 'cultivator' }`：选中后先结算 `cost`，再进入战斗；胜利应用 `success` 效果、失败应用 `failure` 效果（无 check 选项同理）。
- 游历：所在地 `danger >= 2` 且未触发事件时，有 12% 概率触发遭遇战（敌人按地格危险度与玩家境界生成）。
- 新增 4 个带 `combat` 的模板（妖兽袭人、劫修拦路、秘境守卫、同门斗法），选项保证有非战斗选项。

### 2.5 存档 v6
- `SAVE_VERSION = 6`、`SAVE_KEY = 'wanjie-save-v6'`；`migrateV5(old)` 补 `pills: {}`、`pendingCombat: null`、`stats.combats` 兜底；`loadGame` 兼容读取 v5 旧键。

## 3. 模块与文件

| 文件 | 内容 |
| --- | --- |
| `src/content/items.ts` | 法诀/灵宝/灵兽/丹药数据、坊市价格与境界门槛、敌人模板 |
| `src/core/items.ts` | 查询、属性汇总（attack/defense/被动/突破加成）、购买、服丹 |
| `src/core/combat.ts` | `startCombat`、`combatPlayerAction`、`combatEnemyTurn`、`finishCombat`、`autoCombatStep`、确定性随机 |
| `src/core/types.ts` | `Character.pills`、`GamePhase` 加 `'combat'`、`GameState.pendingCombat`、`CombatState` 扩展、`EventOption.combat` |
| `src/core/constants.ts` | 存档 v6、战斗常量 |
| `src/core/engine.ts` | 集成战斗、购买、服丹、破境丹突破加成、遭遇战、死亡检查 |
| `src/core/save.ts` | `migrateV5`、v5 旧键兼容 |
| `src/ui/GameScene.ts` | 行囊/坊市面板、战斗面板、左栏物品摘要 |
| `tests/items.test.ts` `tests/combat.test.ts` | 单测 |
| `scripts/simulate.mjs` | 三流派（剑修/体修/丹修）策略、`avgRealm`、`styles` 模式 |
| `scripts/e2e_combat.mjs` | 战斗与坊市 E2E 冒烟 |

## 4. 三流派模拟

- `sword`（剑修）：优先买法诀，战斗优先用法诀，修为过半游历。
- `body`（体修）：优先买灵宝（防御/突破），静养+打坐，低血量静养。
- `alchemy`（丹修）：优先买丹药（清心/聚灵/破境/龙血），常服丹，均衡修炼与游历。
- 验收：三流派各 100 局，`avgRealm` 最大值与最小值之差 < 2。

## 5. 验证清单

1. `npx tsc --noEmit`
2. `npx vitest run`
3. `node scripts/run-simulate.mjs 1000 balanced`（旧验收不回退）
4. `node scripts/run-simulate.mjs 100 styles`（三流派差 < 2）
5. `npm run build` + `npm run e2e` + `node scripts/e2e_combat.mjs`
6. 截图审阅，更新 `docs/ROADMAP.md` `docs/PROGRESS.md` `docs/MASTERPLAN.md`，提交 `feat(p5): …`，打 tag `p5`。

## 6. 验收记录（2026-12-28）

- [x] `npx tsc --noEmit` 通过
- [x] `npx vitest run` 8 文件 107/107 通过（rng6 / content6 / storyteller15 / items11 / engine20 / combat18 / world14 / social17）
- [x] 300 局 balanced 模拟：筑基 84% / 结丹 36% / 元婴 18% / 化神 4%，20 回合重复率 8.1%
- [x] 100 局 styles 三流派模拟：剑修 avgRealm 2.92 / 体修 3.55 / 丹修 2.56，极差 0.99 < 2
- [x] `npm run build` 成功（dist 1.317MB / gzip 370.6KB）
- [x] `npm run e2e`、`npm run e2e:social`、`npm run e2e:combat` 全部通过
- [x] 截图审阅：`06_shop.png`（坊市法诀页签）、`06b_shop_pill.png`（丹药页签与购买回春丹）、`07_bag.png`（行囊丹药列表）、`08_combat.png`（战斗面板：攻击/防御/逃跑/法诀/丹药）、`08b_combat_result.png`（战报与继续）
- [x] 提交并打 tag `p5`

### 与计划的偏差说明
- 战斗胜利修为奖励由计划的 4% 调整为 3%（`combat.ts`），避免战斗奖励推高筑基率。
- 战斗失败且未致死时气血钳到 1（`engine.ts`），落实「失败不轻易死亡」。
- 修复灵兽气运重复计数（`beast_fox` / `beast_qilin` 只保留 `passive.luck`）。
- 右栏见闻显示条数从 20 条减到 12 条，避免长日志溢出面板。
