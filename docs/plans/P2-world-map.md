# P2 方案 · 世界地图与地点

> 状态：已规划，待实现 ｜ 2026-12-28

## 目标
把「云海静坐」的空白中栏换成一张可走动的 24 格程序化像素地图，让「在哪里」成为修炼与事件的一等变量。

## 范围（只做 P2，不越界到 P3 NPC）
1. **地格数据**：6×4 = 24 格；类型 `town(城镇)/sect(宗门)/spirit(灵脉)/herb(药谷)/secret(秘境)/wild(荒山)/river(河)/village(村)`；每格 `qi(灵气 0-3)`、`danger(危险 0-3)`、`name`。
2. **生成**：`src/core/world.ts` `generateWorld(seed, rng)` 纯函数，由 `state.seed` 决定，可回放；保证至少 1 灵脉、1 城镇、1 秘境、1 宗门，玩家出生在最近的城镇或村。
3. **移动**：`moveTo(state, tileId)`，仅允许四邻相邻格，耗 1 精力；精力耗尽自动过月。
4. **地点影响**：
   - 修炼效率：`cultivationRate` 乘以 `1 + tile.qi * 0.15`（灵脉 +45%，荒山 0）。
   - 游历事件：`wander` 时按地点类型过滤/加权事件模板（新增 `EventTemplate.tileTypes?: TileType[]`）。
   - 危险：`danger >= 2` 的格子在游历时额外提高危机事件权重（权重 ×2）。
5. **UI**：中栏在地图视图与事件视图之间切换；地图用 Graphics 程序化绘制（山形/水纹/建筑/树），玩家位置金色标记；顶部/左栏显示当前地点名与灵气；点击相邻格移动，点击自己所在格 = 探索此地（等价游历）。
6. **存档**：`SAVE_VERSION` 升到 3；v2 → v3 迁移时按 seed 重新生成 world 并把玩家放在出生格。

## 改动文件
- 新增 `src/core/world.ts`、`tests/world.test.ts`
- 修改 `src/core/types.ts`（`TileType`、`WorldTile`、`GameState.world`、`EventTemplate.tileTypes`）、`constants.ts`（`SAVE_VERSION=3`）、`engine.ts`（moveTo / cultivationRate / wander 权重 / cloneState / startGame / reincarnate）、`save.ts`（v2→v3 迁移）、`src/ui/GameScene.ts`（地图渲染与点击）、`src/content/events.ts`（给事件加 tileTypes 可选字段）、`scripts/e2e_smoke.mjs`（地图断言）、`docs/ROADMAP.md`、`docs/PROGRESS.md`。

## 验收
- [x] `world.ts` 单测：24 格、四邻移动合法/非法、灵气加成、存档 v2→v3 迁移往返一致
- [x] `npm run typecheck` / `test` / `build` / `e2e` 全绿
- [x] 截图审阅：地图在 700×556 中栏内完整显示、不遮挡按钮、文字不溢出
- [x] `simulate` 200 局无崩溃
- [x] 提交并打 tag `p2`

## 不做
NPC、宗门、战斗、事件导演权重体系（P3/P4/P5/P6 再做）。
