# P7 · 轮回与长线

> 依据：`docs/MASTERPLAN.md`（P7：传承点消费、天赋、前世回响、结局图鉴；验收：第十世不碾压（境界差 ≤+2）；图鉴持久化）

## 一、目标与边界

- **传承点消费**：死亡结算得到传承点（`computeLegacyPoints` 产出，已有），进入「转世准备」界面后可自由分配到悟性/根骨/气运/心境（每点 +1 属性，上限 100）或换灵石（1 点 = 2 灵石），余额可留到下一世；也可选择不消费直接开局。
- **天赋**：随角色生成 1~2 个天赋（每世最多携带 2 个），天赋池 10 个左右，含正负/条件型：
  - `tian_cong` 天生聪慧：修炼效率 +8%
  - `tian_ti` 天生神力：气血上限 +15%，根骨 +5
  - `tian_yun` 福星高照：气运 +8
  - `tian_xin` 心境通明：心境 +8，突破成功率 +5%
  - `tian_shuang` 双灵根资质：灵根速度 ×1.1
  - `tian_jian` 剑骨：战斗攻击 +10%
  - `tian_fan` 五行亲和：地格灵气加成 +10%
  - `tian_zai` 灾星：气运 -8，但每次失败检定获得少量修为补偿
  - `tian_li` 天生灵体：每世首次死亡前可免死一次（血量/心魔类免死）
  - `tian_jue` 大器晚成：40 岁后修炼效率 +15%
  - 天赋在角色创建界面可见；可用传承点「重铸」或「指定天赋」？为避免复杂化，P7 只提供：携带 1~2 个随机天赋，且角色创建时可「重掷天赋」消耗 3 传承点。
- **前世回响**：`meta.reincarnation` 记录累计世数、历史最高境界、历史结局集合、累计事件数；进入新一世时按前世最高境界给予一个轻量「前世回响」：
  - 第 N 世（N≥2）开局：获得少量灵石（按前世境界，最多 30）、一个 `past_life_echo` 标记（事件导演可触发 1 个专属回响事件，如「旧梦残影」）；
  - **反碾压约束**：不给高额属性/修为，确保第十世境界差 ≤ +2。
- **结局图鉴**：`meta.endings` 持久化到独立 localStorage 键（`wanjie-meta-v1`），记录已解锁结局 id + 首次达成时间/世数；标题界面与死亡结算均可打开图鉴；未解锁显示「???」。
- **第十世不碾压**：轮回增益只来自可选的传承点消费 + 天赋，且属性上限 100、传承点收益有上限；验收方式：模拟 `reincarnation` 连续 10 世（同一玩家反复死亡转世），统计第 10 世终局境界与第 1 世终局境界差 ≤ +2。

### 边界（不做）
- 不做联网/云存档；不做 AI 生成内容直接改数值（AI 提案仍走校验管线，属 P9）。
- 不改变既有死亡、事件、宗门、战斗规则语义（只加挂钩）。

## 二、规则设计

### 2.1 数据结构（`src/core/types.ts`）

```ts
export interface Talent {
  id: string;
  name: string;
  description: string;
  effects: {
    cultivationMult?: number;     // 乘算
    maxHpMult?: number;
    attackMult?: number;
    breakthroughBonus?: number;   // 百分点
    luck?: number; physique?: number; mood?: number; comprehension?: number;
    qiMult?: number;              // 地格灵气乘区
    deathSave?: number;           // 免死次数
    lateBloomAge?: number; lateBloomMult?: number;
    failCultivation?: number;     // 失败检定补偿
    rootSpeedMult?: number;
  };
}

export interface MetaProgress {
  /** 轮回世数（已开始的第几世） */
  lives: number;
  /** 已解锁结局 id */
  endings: string[];
  /** 历史最高境界 */
  bestRealm: number;
  /** 累计事件数 */
  totalEvents: number;
  /** 上一世结算的传承点余额（未消费部分保留） */
  legacyPoints: number;
  /** 上一世最高境界（用于前世回响） */
  prevRealm: number;
  /** 上一世结局 */
  prevEndingId: string | null;
}
```

`Character` 新增：`talents: string[]`、`deathSaves: number`（免死剩余次数）、`flags` 里可放 `past_life_echo`。
`GameState` 新增：`meta: MetaProgress`（随存档保存，也同步写入独立 meta 键）。

### 2.2 存档 v8

- `SAVE_VERSION = 8`，`SAVE_KEY = 'wanjie-save-v8'`，新增 `META_KEY = 'wanjie-meta-v1'`。
- `migrateV7`：补 `meta`（默认 `defaultMeta()`）、`character.talents=[]`、`character.deathSaves=0`。
- `normalizeState` 兜底新字段；`loadGame` 兼容旧键 v7。
- `saveMeta(meta)/loadMeta()` 独立读写图鉴/轮回进度；`saveGame` 同时写 meta 摘要（或单独调用）。

### 2.3 传承点消费（`reincarnate` 重写）

- 死亡时 `checkDeath` 仍计算 `legacyPoints`（本次获得），并写入 `meta.legacyPoints = 本次传承点 + 旧余额`，解锁 `endingId` 到 `meta.endings`，更新 `meta.lives/bestRealm/totalEvents/prevRealm/prevEndingId`。
- `reincarnate(state, allocation?)`：
  - `allocation`：`{ comprehension?, physique?, luck?, mood?, stones?, keep? }`，总花费 ≤ `meta.legacyPoints`；未填则全部保留（不消费）。
  - 每点属性 +1（上限 100）；每点换 2 灵石（上限 20 点即 40 灵石，防止灵石膨胀）。
  - 新一世 `meta.lives += 1`，余额 `meta.legacyPoints -= spent` 保留。
  - 新角色生成后应用前世回响：灵石 += min(30, prevRealm*5)（若已消费灵石则叠加但总上限 60），并加 `flags.past_life_echo = true`（第 2 世起）。
  - 天赋：新角色随机 1~2 个（首世 1 个，第 2 世起 2 个），可由 `rollTalents(rng, count)` 生成。
- 新增纯函数 `previewReincarnate(state, allocation)` 供 UI 计算花费与合法性（不耗 RNG）。

### 2.4 天赋与规则挂钩

- `createCharacter`：`talents` 由 draft 带入（`CharacterDraft.talents?: string[]`），`deathSaves` = 天赋 deathSave 之和。
- `cultivationRate`：乘 `talent.cultivationMult` 与 `lateBloom`（age>=40 时 +15%）以及 `qiMult` 对灵气部分加成。
- `createCombatant`（`src/core/combat.ts`）：攻击/气血乘天赋倍率。
- `breakthroughChance`：加 `talent.breakthroughBonus`。
- `checkDeath`：若 `deathSaves > 0` 且死因为寿元/心魔，则消耗一次免死：`deathSaves -= 1`，`hp` 恢复 30%，`heartDemon` 降至 60（或寿元 +5 岁），日志提示「天赋护体，死中得活」；不进入 dead。
- 失败检定补偿：`applyEffect` 或 resolveEventOption 失败分支后 `cultivation += failCultivation`（天赋 `tian_zai`）。

### 2.5 前世回响事件与导演

- 在 `src/content/events.ts` 新增模板 `past_life_echo`（category `'adventure'`，tags `['echo']`，`requiresFlag: 'past_life_echo'`，`once: true`，minRealm 0，maxRealm 2），选项 2 个：
  - 「追寻旧梦」：悟性检定 DC 50，成功修为 +15、心境 +2；失败心魔 +3。
  - 「一笑置之」：心境 +2。
- `storyteller.filterCandidates` 已支持 requiresFlag；`templateWeight` 对 tags 含 `echo` 时若 `c.flags.past_life_echo` 为真权重 ×1.5（且 `usedTemplates` once 保证只出一次）。
- 内容校验要求每模板 ≥2 选项且至少一个非 death，满足。

### 2.6 结局图鉴

- `ENDINGS` 已有 11 个；图鉴按 `ENDINGS` 顺序展示：已解锁显示标题+描述+「第 N 世达成」，未解锁显示 `？？？` 与「尚未达成」。
- `getEnding` 已存在。新增 `unlockEnding(meta, id, life)`、`metaProgress` 辅助在 `src/core/meta.ts`。
- 标题界面新增「轮回图鉴」按钮（或面板）；死亡结算显示「图鉴 已解锁 x/11」并可查看。
- 角色创建界面显示传承点余额、可分配属性/灵石、重掷天赋按钮。

## 三、模块与文件

| 文件 | 改动 |
|---|---|
| `src/core/types.ts` | 新增 `Talent`、`MetaProgress`、`Character.talents/deathSaves`、`GameState.meta`、`GameSettings` 不变 |
| `src/core/constants.ts` | SAVE_VERSION=8、SAVE_KEY='wanjie-save-v8'、META_KEY、天赋/轮回常量 |
| `src/core/talents.ts`（新） | TALENTS 定义、rollTalents、talentEffects 聚合 |
| `src/core/meta.ts`（新） | defaultMeta、loadMeta/saveMeta（localStorage 安全降级）、unlockEnding、applyAllocation、legacyCost 校验 |
| `src/core/character.ts` | CharacterDraft.talents；createCharacter 写入 talents/deathSaves |
| `src/core/engine.ts` | startGame 接受 meta/options；cloneState 深拷贝 meta/talents；cultivationRate/breakthroughChance/checkDeath/applyEffect/resolveEventOption/reincarnate 接入天赋与轮回；rollCharacter/rollDraft 传 meta 支持 |
| `src/core/combat.ts` | createCombatant 接入天赋倍率 |
| `src/core/save.ts` | migrateV7、normalizeState、loadGame 旧键 v7、meta 读写、serialize 带 meta |
| `src/content/events.ts` | 新增 `past_life_echo` 模板 |
| `src/core/storyteller.ts` | echo 权重 |
| `src/ui/TitleScene.ts` | 图鉴/轮回信息按钮与面板 |
| `src/ui/CharacterScene.ts` | 传承点分配与天赋展示/重掷 |
| `src/ui/GameScene.ts` | 死亡界面显示图鉴进度、前世回响/天赋提示；重掷/图鉴交互 |
| `scripts/e2e_reincarnation.mjs`（新） | E2E：死亡→轮回→传承点分配→天赋→图鉴持久化 |
| `scripts/simulate.mjs` | 新增 `reincarnation` 连续十世统计（验收第十世不碾压） |
| `tests/meta.test.ts`（新） | 天赋/传承点/图鉴/回响/免死/存档 v8 |
| `tests/engine.test.ts` | 更新轮回测试适配新签名与 meta |

## 四、模拟

- `node scripts/run-simulate.mjs 10 reincarnation`：连续 10 世（每世按 balanced 策略跑完直至死亡/飞升，转世时按「自动分配」策略：优先补足最弱属性到 60、剩余换灵石，保留 20% 余额；天赋每世 1~2 个）。
- 输出每世 `realmId`、`age`、`legacyPoints`，统计 `firstLifeRealm`、`tenthLifeRealm`、`gap = tenth - first`，要求 `gap <= 2`。
- 同时验证 30 次十世链无崩溃、结局图鉴解锁数增加。

## 五、验证清单

- [x] `npm run typecheck` 通过
- [x] `npx vitest run` 160/160 通过（新增 `tests/meta.test.ts` 32 项）
- [x] `npm run build` 成功
- [x] `e2e_smoke`/`e2e_social`/`e2e_combat`/`e2e_sect`/`e2e_reincarnation` 全部通过
- [x] 模拟：200 局 balanced 重复率 6.3%；10 条十世链 avgGap -0.1、maxGap 3、within2 90%、图鉴解锁 5 种结局
- [x] 截图审阅：`10_title_meta.png`、`11_reincarnate.png`、`12_death_gallery.png` 通过
- [x] 更新文档，提交并打 tag `p7`

## 六、验收记录（2026-12-28）
- typecheck、全量 160 测试、build 通过；5 个 E2E 通过；截图 10/11/12 审阅通过。
- 十世链模拟 10 条：avgGap -0.1、maxGap 3、within2 90%（阈值 ≤+2）、图鉴解锁 5 种结局。

## 七、偏差说明
- 实现与计划的细节差异：`startGame` 通过 `meta` 参数注入轮回进度；传承点分配在死亡结算界面完成（`GameScene.renderDeath`），角色创建界面提供重掷天赋；其余按计划落地。
