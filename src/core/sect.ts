// 万劫问仙 · 宗门规则层（拜入宗门、宗门任务、贡献晋升、宗门大比）
// 纯函数、确定性：不依赖 DOM，不改动战斗与 AI；所有校验先在规则层完成再改状态。
import type { GameState } from './types';
import type { ItemId } from './arts';
import type { Element } from './constants';
import { realmName } from './constants';
import {
  ITEM_DEFS,
  PILLS,
  addItem,
  itemCount,
  pillKey,
  removeItem,
  weaponAttackBonus,
} from './arts';
import { beastAttackTotal } from './beasts';
import { createRng, hashString } from './rng';

export interface SectDef {
  id: string;
  name: string;
  motto: string;
  desc: string;
  /** 宗门所长 */
  focus: string;
  /** public/assets/gen 下的图标 key */
  icon: string;
  color: string;
  /** 入门赠礼 */
  gift: Array<{ id: ItemId; count: number }>;
}

export const SECTS: SectDef[] = [
  {
    id: 'qingyun',
    name: '青云宗',
    motto: '一剑霜寒十四州',
    desc: '剑修圣地，重根骨与剑意，门人多以剑证道，也精于铸兵炼器。',
    focus: '剑修 · 炼器',
    icon: 'icon_sword',
    color: '#7fb8e6',
    gift: [
      { id: 'ore_iron', count: 2 },
      { id: 'ore_cold', count: 1 },
    ],
  },
  {
    id: 'danxia',
    name: '丹霞谷',
    motto: '丹成九转济苍生',
    desc: '炼丹药宗，灵田连绵，最重悟性与火候，座下弟子多通草木药性。',
    focus: '炼丹 · 灵植',
    icon: 'icon_pill',
    color: '#e6a15a',
    gift: [
      { id: 'herb_dew', count: 2 },
      { id: 'herb_fire', count: 2 },
    ],
  },
  {
    id: 'xuanming',
    name: '玄冥殿',
    motto: '符阵通玄镇幽冥',
    desc: '符箓阵法之宗，擅以阵御敌、以符借力，殿中藏有上古阵图。',
    focus: '符箓 · 阵法',
    icon: 'rune_array',
    color: '#a98ce0',
    gift: [
      { id: 'crystal', count: 1 },
      { id: 'core', count: 1 },
    ],
  },
];

export const SECT_JOIN_STONES = 30;

export interface SectRankDef {
  name: string;
  minContribution: number;
}

export const SECT_RANKS: SectRankDef[] = [
  { name: '外门弟子', minContribution: 0 },
  { name: '内门弟子', minContribution: 80 },
  { name: '真传弟子', minContribution: 220 },
  { name: '执法长老', minContribution: 500 },
  { name: '副宗主', minContribution: 1000 },
];

export interface SectState {
  /** 已拜入的宗门 id；null 表示尚未入宗门 */
  id: string | null;
  /** 宗门贡献，决定位阶 */
  contribution: number;
  /** 累计完成的宗门任务数 */
  questsDone: number;
  /** 累计参加大比次数 */
  tournaments: number;
  /** 大比夺冠次数 */
  tournamentWins: number;
  /** 入门时的游玩时间（毫秒） */
  joinedAt: number;
  /** 已掌控领地 id（阶段 24，旧档缺失经 ensureSectTerritories 补齐） */
  territoriesHeld?: string[];
  /** 三宗声望（-100..100，阶段 26）；缺失经 ensureSectRegard 补齐 */
  regard?: Record<string, number>;
  /** 上次收取领地收益的游玩时间（毫秒） */
  territoryLastCollectAt?: number;
}

export function defaultSect(): SectState {
  return { id: null, contribution: 0, questsDone: 0, tournaments: 0, tournamentWins: 0, joinedAt: 0 };
}

/** 补齐旧存档的宗门字段 */
export function ensureSect(state: GameState): SectState {
  if (!state.sect || typeof state.sect !== 'object') state.sect = defaultSect();
  const s = state.sect;
  if (s.id !== null && !SECTS.some((d) => d.id === s.id)) s.id = null;
  if (typeof s.contribution !== 'number' || !Number.isFinite(s.contribution)) s.contribution = 0;
  if (typeof s.questsDone !== 'number' || !Number.isFinite(s.questsDone)) s.questsDone = 0;
  if (typeof s.tournaments !== 'number' || !Number.isFinite(s.tournaments)) s.tournaments = 0;
  if (typeof s.tournamentWins !== 'number' || !Number.isFinite(s.tournamentWins)) s.tournamentWins = 0;
  if (typeof s.joinedAt !== 'number' || !Number.isFinite(s.joinedAt)) s.joinedAt = 0;
  return s;
}

export function sectDef(id: string | null | undefined): SectDef | null {
  if (!id) return null;
  return SECTS.find((d) => d.id === id) ?? null;
}

export function sectOf(state: GameState): SectDef | null {
  return sectDef(ensureSect(state).id);
}

/** 按五行灵根推荐宗门 */
export function sectForElement(element: Element): SectDef {
  if (element === 'fire' || element === 'wood') return SECTS[1];
  if (element === 'water') return SECTS[2];
  return SECTS[0];
}

/** 贡献对应的位阶下标（0..SECT_RANKS.length-1） */
export function sectRankOf(contribution: number): number {
  let rank = 0;
  for (let i = 0; i < SECT_RANKS.length; i++) {
    if (contribution >= SECT_RANKS[i].minContribution) rank = i;
  }
  return rank;
}

export function sectRankName(state: GameState): string {
  return SECT_RANKS[sectRankOf(ensureSect(state).contribution)].name;
}

export interface SectResult {
  ok: boolean;
  msg: string;
}

// ---------- 拜入宗门 ----------

export function joinSect(state: GameState, sectId: string): SectResult {
  const def = sectDef(sectId);
  if (!def) return { ok: false, msg: '并无此宗门。' };
  const sect = ensureSect(state);
  if (sect.id === sectId) {
    return { ok: false, msg: `你已拜入「${def.name}」，无需重复拜入。` };
  }
  if (sect.id) {
    // 转投他门（阶段 26）：献礼 50 灵石，原宗声望 -20，新宗声望 +30
    if (state.character.spiritStones < SECT_SWITCH_COST) {
      return { ok: false, msg: `转投他门须献礼 ${SECT_SWITCH_COST} 灵石，现有 ${state.character.spiritStones}。` };
    }
    const oldId = sect.id;
    const oldDef = sectDef(oldId);
    const regard = ensureSectRegard(state);
    regard[oldId] = Math.max(-100, Math.min(100, (regard[oldId] ?? 0) - 20));
    state.character.spiritStones -= SECT_SWITCH_COST;
    sect.id = sectId;
    sect.contribution = 10;
    sect.joinedAt = state.playTimeMs;
    regard[sectId] = Math.max(-100, Math.min(100, (regard[sectId] ?? 0) + 30));
    state.character.spiritStones += SECT_JOIN_STONES;
    for (const g of def.gift) addItem(state, g.id, g.count);
    const gifts2 = [`灵石 +${SECT_JOIN_STONES}`, ...def.gift.map((g) => `${ITEM_DEFS[g.id].name} ×${g.count}`)].join('、');
    return { ok: true, msg: `叛出「${oldDef?.name ?? oldId}」转投「${def.name}」，献礼 -${SECT_SWITCH_COST} 灵石，获赠 ${gifts2}，贡献重置为 10。` };
  }
  sect.id = sectId;
  sect.contribution = 10;
  sect.joinedAt = state.playTimeMs;
  const regard0 = ensureSectRegard(state);
  regard0[sectId] = Math.max(regard0[sectId] ?? 0, 50);
  state.character.spiritStones += SECT_JOIN_STONES;
  for (const g of def.gift) addItem(state, g.id, g.count);
  const gifts = [`灵石 +${SECT_JOIN_STONES}`, ...def.gift.map((g) => `${ITEM_DEFS[g.id].name} ×${g.count}`)].join('、');
  return { ok: true, msg: `拜入「${def.name}」，获赠 ${gifts}，贡献 +10。` };
}

// ---------- 宗门任务 ----------

export interface SectQuestDef {
  id: string;
  title: string;
  desc: string;
  minRealm: number;
  minRank: number;
  require?: { kind: 'item'; id: ItemId; count: number } | { kind: 'pill'; count: number };
  contribution: number;
  stones: number;
  cultivation: number;
  cooldownMs: number;
}

export const SECT_QUEST_COOLDOWN_MS = 60000;

export const SECT_QUESTS: SectQuestDef[] = [
  {
    id: 'q_patrol',
    title: '巡山护道',
    desc: '替宗门巡视山门，驱赶窥伺的野修。',
    minRealm: 0,
    minRank: 0,
    contribution: 15,
    stones: 20,
    cultivation: 6,
    cooldownMs: SECT_QUEST_COOLDOWN_MS,
  },
  {
    id: 'q_gather',
    title: '上交灵材',
    desc: '上交凝露草 ×2，用于炼制弟子月例丹药。',
    minRealm: 0,
    minRank: 0,
    require: { kind: 'item', id: 'herb_dew', count: 2 },
    contribution: 25,
    stones: 30,
    cultivation: 8,
    cooldownMs: SECT_QUEST_COOLDOWN_MS,
  },
  {
    id: 'q_alchemy',
    title: '献纳丹药',
    desc: '上交任意丹药 1 枚，供丹房验看火候。',
    minRealm: 1,
    minRank: 0,
    require: { kind: 'pill', count: 1 },
    contribution: 30,
    stones: 36,
    cultivation: 10,
    cooldownMs: SECT_QUEST_COOLDOWN_MS,
  },
  {
    id: 'q_hunt',
    title: '除妖试炼',
    desc: '清剿山门外作乱的妖物，非筑基以上不可轻往。',
    minRealm: 2,
    minRank: 1,
    contribution: 50,
    stones: 60,
    cultivation: 16,
    cooldownMs: SECT_QUEST_COOLDOWN_MS,
  },
];

export function findSectQuest(id: string): SectQuestDef | null {
  return SECT_QUESTS.find((q) => q.id === id) ?? null;
}

const QUALITY_ORDER: Array<'low' | 'mid' | 'high' | 'perfect'> = ['low', 'mid', 'high', 'perfect'];

/** 找到背包里的第一枚丹药（按丹方顺序、品质从低到高） */
export function findPill(state: GameState): string | null {
  const inv = state.inventory ?? {};
  for (const p of PILLS) {
    for (const q of QUALITY_ORDER) {
      const key = pillKey(p.id, q);
      if ((inv[key] ?? 0) > 0) return key;
    }
  }
  return null;
}

export function questCooldownLeft(state: GameState, questId: string): number {
  const def = findSectQuest(questId);
  if (!def) return 0;
  const last = state.flags[`sectQuest:${questId}`];
  if (typeof last !== 'number' || !Number.isFinite(last)) return 0;
  return Math.max(0, def.cooldownMs - (state.playTimeMs - last));
}

export interface SectQuestCheck {
  ok: boolean;
  hint: string;
}

/** 检查某个宗门任务当前能否接取，返回原因提示 */
export function sectQuestCheck(state: GameState, questId: string): SectQuestCheck {
  const def = findSectQuest(questId);
  if (!def) return { ok: false, hint: '并无此任务。' };
  const sect = ensureSect(state);
  if (!sect.id) return { ok: false, hint: '尚未拜入宗门。' };
  const c = state.character;
  if (c.realmIndex < def.minRealm) return { ok: false, hint: `需达到「${realmName(def.minRealm)}」境界。` };
  const rank = sectRankOf(sect.contribution);
  if (rank < def.minRank) return { ok: false, hint: `需为「${SECT_RANKS[def.minRank].name}」以上。` };
  if (def.require) {
    if (def.require.kind === 'item') {
      const have = itemCount(state, def.require.id);
      if (have < def.require.count) {
        return {
          ok: false,
          hint: `尚缺 ${ITEM_DEFS[def.require.id].name} ×${def.require.count - have}（现有 ${have}）。`,
        };
      }
    } else if (!findPill(state)) {
      return { ok: false, hint: `尚缺丹药 ×${def.require.count}。` };
    }
  }
  const left = questCooldownLeft(state, questId);
  if (left > 0) return { ok: false, hint: `尚需再候 ${Math.ceil(left / 1000)} 息方可再接此务。` };
  return { ok: true, hint: '可接取' };
}

/** 接取并完成一个宗门任务：校验 → 扣除所需物品 → 结算贡献 / 灵石 / 修为 */
export function takeSectQuest(state: GameState, questId: string): SectResult {
  const def = findSectQuest(questId);
  if (!def) return { ok: false, msg: '并无此任务。' };
  const check = sectQuestCheck(state, questId);
  if (!check.ok) return { ok: false, msg: check.hint };
  const sect = ensureSect(state);
  if (def.require) {
    if (def.require.kind === 'item') {
      if (!removeItem(state, def.require.id, def.require.count)) {
        return { ok: false, msg: `尚缺 ${ITEM_DEFS[def.require.id].name}。` };
      }
    } else {
      const key = findPill(state);
      if (!key || !removeItem(state, key, 1)) return { ok: false, msg: '尚缺丹药。' };
    }
  }
  const beforeRank = sectRankOf(sect.contribution);
  sect.contribution += def.contribution;
  sect.questsDone += 1;
  if (sect.id) adjustRegard(state, sect.id, 2);
  state.character.spiritStones += def.stones;
  state.character.cultivation += def.cultivation;
  state.flags[`sectQuest:${questId}`] = state.playTimeMs;
  const afterRank = sectRankOf(sect.contribution);
  let msg = `完成「${def.title}」：贡献 +${def.contribution}，灵石 +${def.stones}，修为 +${def.cultivation}。`;
  if (afterRank > beforeRank) {
    msg += ` 贡献卓著，晋升为「${SECT_RANKS[afterRank].name}」！`;
  }
  return { ok: true, msg };
}

// ---------- 宗门大比 ----------

export const TOURNAMENT_ROUNDS = 3;
export const TOURNAMENT_COOLDOWN_MS = 60000;

/** 我方战力：四维 + 境界 + 法宝与灵兽加成 */
export function tournamentPower(state: GameState): number {
  const a = state.character.attributes;
  return Math.round(
    a.physique * 2 +
      a.comprehension * 1.5 +
      a.luck * 1 +
      a.mind * 1.2 +
      state.character.realmIndex * 30 +
      weaponAttackBonus(state) * 2 +
      beastAttackTotal(state) +
      // 治下领地为宗门战力加成（阶段 25）
      (state.sect?.territoriesHeld ?? []).length * 15,
  );
}

/** 第 round 场（0 起）对手战力：随境界与场次提高，带由种子决定的微小浮动 */
export function tournamentOpponentPower(state: GameState, round: number): number {
  const tournaments = ensureSect(state).tournaments;
  const base = 112 + state.character.realmIndex * 30 + round * 26;
  const jitter = ((state.seed + tournaments * 7 + round * 13) % 17) - 8;
  return base + jitter;
}

export function tournamentCooldownLeft(state: GameState): number {
  const last = state.flags.sectTournamentAt;
  if (typeof last !== 'number' || !Number.isFinite(last)) return 0;
  return Math.max(0, TOURNAMENT_COOLDOWN_MS - (state.playTimeMs - last));
}

export interface TournamentResult extends SectResult {
  wins: number;
  rounds: number;
  log: string[];
}

/** 参加宗门大比：连战三场，胜场越多赏赐越丰；落败即止 */
export function holdTournament(state: GameState): TournamentResult {
  const sect = ensureSect(state);
  if (!sect.id) return { ok: false, msg: '尚未拜入宗门。', wins: 0, rounds: 0, log: [] };
  const left = tournamentCooldownLeft(state);
  if (left > 0) {
    return {
      ok: false,
      msg: `大比方歇，尚需再候 ${Math.ceil(left / 1000)} 息。`,
      wins: 0,
      rounds: 0,
      log: [],
    };
  }
  const power = tournamentPower(state);
  const log: string[] = [];
  let wins = 0;
  let rounds = 0;
  for (let round = 0; round < TOURNAMENT_ROUNDS; round++) {
    rounds += 1;
    const opp = tournamentOpponentPower(state, round);
    const win = power >= opp;
    log.push(`第 ${round + 1} 场：我方战力 ${power}，对手 ${opp}，${win ? '胜' : '负'}。`);
    if (win) wins += 1;
    else break;
  }
  const champion = wins === TOURNAMENT_ROUNDS;
  const contribution = wins * 25 + (champion ? 15 : 0);
  const stones = wins * 30 + (champion ? 20 : 0);
  const cultivation = wins * 10 + (champion ? 5 : 0);
  const beforeRank = sectRankOf(sect.contribution);
  sect.contribution += contribution;
  sect.tournaments += 1;
  if (wins > 0) adjustRegard(state, sect.id, wins * 2);
  if (champion) sect.tournamentWins += 1;
  state.character.spiritStones += stones;
  state.character.cultivation += cultivation;
  state.flags.sectTournamentAt = state.playTimeMs;
  const afterRank = sectRankOf(sect.contribution);
  let msg: string;
  if (wins === 0) {
    msg = '宗门大比：首战失利，未得赏赐，且候来日再战。';
  } else {
    msg = `宗门大比：${wins} 胜${champion ? '，力压群雄夺得头名' : ''}！贡献 +${contribution}，灵石 +${stones}，修为 +${cultivation}。`;
  }
  if (afterRank > beforeRank) {
    msg += ` 贡献卓著，晋升为「${SECT_RANKS[afterRank].name}」！`;
  }
  return { ok: wins > 0, msg, wins, rounds, log };
}

// ---------- 领地战（阶段 24） ----------

export interface TerritoryDef {
  id: string;
  name: string;
  defense: number;
  incomePerDay: number;
}

export const TERRITORIES: TerritoryDef[] = [
  { id: 'vein', name: '青石矿脉', defense: 120, incomePerDay: 30 },
  { id: 'herb', name: '凝露谷', defense: 170, incomePerDay: 42 },
  { id: 'market', name: '临渊渡口', defense: 230, incomePerDay: 58 },
  { id: 'den', name: '噬妖窟', defense: 310, incomePerDay: 76 },
  { id: 'ruin', name: '上古遗台', defense: 430, incomePerDay: 102 },
  { id: 'secret', name: '天机秘境', defense: 570, incomePerDay: 140 },
];

export const TERRITORY_COOLDOWN_MS = 45000;
export const TERRITORY_DAY_MS = 600000;
export const TERRITORY_MAX_DAYS = 7;

/** 防务随境界水涨船高 */
export function territoryDefense(state: GameState, territoryId: string): number {
  const def = TERRITORIES.find((t) => t.id === territoryId);
  if (!def) return 0;
  return def.defense + state.character.realmIndex * 15;
}

export function ensureSectTerritories(state: GameState): void {
  const sect = state.sect;
  if (!sect) return;
  const valid = new Set(TERRITORIES.map((t) => t.id));
  const held = Array.isArray(sect.territoriesHeld) ? sect.territoriesHeld.filter((id) => valid.has(id)) : [];
  sect.territoriesHeld = [...new Set(held)];
  if (!Number.isFinite(sect.territoryLastCollectAt)) sect.territoryLastCollectAt = state.playTimeMs;
}

function territoryIncomePerDay(state: GameState): number {
  ensureSectTerritories(state);
  const sect = state.sect;
  if (!sect) return 0;
  const held = new Set(sect.territoriesHeld ?? []);
  return TERRITORIES.filter((t) => held.has(t.id)).reduce((sum, t) => sum + t.incomePerDay, 0);
}

/** 可收取天数（封顶 7 日，溢出部分留待下次收取） */
export function territoryAccruedDays(state: GameState): number {
  ensureSectTerritories(state);
  const sect = state.sect;
  if (!sect) return 0;
  const last = sect.territoryLastCollectAt ?? state.playTimeMs;
  const days = Math.floor((state.playTimeMs - last) / TERRITORY_DAY_MS);
  return Math.max(0, Math.min(TERRITORY_MAX_DAYS, days));
}

export function territoryPending(state: GameState): number {
  return Math.round(territoryAccruedDays(state) * territoryIncomePerDay(state));
}

export interface TerritoryResult {
  ok: boolean;
  msg: string;
  stones?: number;
}

/** 出征无主之地：战力对防务（±15% 虚实），胜则纳入治下 */
export function attackTerritory(state: GameState, territoryId: string): TerritoryResult {
  const sect = state.sect;
  if (!sect?.id) return { ok: false, msg: '尚未拜入宗门，领地须归宗门治下，先拜入师门再论出征。' };
  ensureSectTerritories(state);
  const def = TERRITORIES.find((t) => t.id === territoryId);
  if (!def) return { ok: false, msg: '并无此地。' };
  if ((sect.territoriesHeld ?? []).includes(def.id)) return { ok: false, msg: `「${def.name}」已在宗门治下，无需再战。` };
  const lastAt = state.flags.territoryAt;
  if (typeof lastAt === 'number') {
    const left = Math.max(0, TERRITORY_COOLDOWN_MS - (state.playTimeMs - lastAt));
    if (left > 0) return { ok: false, msg: `出征方歇，还需 ${Math.ceil(left / 1000)} 息再战。` };
  }
  const power = tournamentPower(state);
  const seed = (((state.seed ?? 1) ^ hashString(def.id) ^ Math.floor(state.playTimeMs / 60000) ^ power) >>> 0) || 1;
  const rng = createRng(seed);
  const foe = Math.round(territoryDefense(state, def.id) * (0.85 + rng.next() * 0.3));
  state.flags.territoryAt = state.playTimeMs;
  if (power >= foe) {
    sect.territoriesHeld = [...(sect.territoriesHeld ?? []), def.id];
    return { ok: true, msg: `出征「${def.name}」告捷！敌防 ${foe} 不敌我军战力 ${power}，此地纳入宗门治下，每日产出 ${def.incomePerDay} 灵石。` };
  }
  return { ok: false, msg: `出征「${def.name}」失利：敌防 ${foe} 高于我军战力 ${power}，唯有修为精进后再战。` };
}

/** 收取领地收益（按已过游戏日计，封顶 7 日） */
export function collectTerritory(state: GameState): TerritoryResult {
  ensureSectTerritories(state);
  const sect = state.sect;
  if (!sect) return { ok: false, msg: '尚未掌控任何领地，收取无从谈起。' };
  const held = sect.territoriesHeld ?? [];
  if (held.length === 0) return { ok: false, msg: '尚未掌控任何领地，收取无从谈起。' };
  const days = territoryAccruedDays(state);
  if (days < 1) return { ok: false, msg: '领地收益尚未积满一日，静候明日再收。' };
  const stones = Math.round(days * territoryIncomePerDay(state));
  state.character.spiritStones += stones;
  sect.territoryLastCollectAt = (sect.territoryLastCollectAt ?? state.playTimeMs) + days * TERRITORY_DAY_MS;
  return { ok: true, msg: `收取各领地收益：灵石 +${stones}（${days} 日）`, stones };
}

// ---------- 领地防御战（阶段 25） ----------

export interface TerritoryRaidResult {
  ok: boolean;
  msg: string;
  territoryId?: string;
  repelled?: boolean;
  rewardStones?: number;
}

/**
 * 领地遇袭判定：须拜入宗门且治下非空；冷却一日（游戏日），命中率 30% + 治下数×5%。
 * 守军战力 = 目标防务 + 宗门战力×0.3；守住得三日产出缴获，失守则该地脱离治下。
 * opts.force 跳过冷却与命中判定（调试/E2E 用）。
 */
export function territoryRaidCheck(state: GameState, opts?: { force?: boolean }): TerritoryRaidResult {
  const sect = state.sect;
  if (!sect?.id) return { ok: false, msg: '尚未拜入宗门，无领地可守。' };
  ensureSectTerritories(state);
  const held = sect.territoriesHeld ?? [];
  if (held.length === 0) return { ok: false, msg: '尚未掌控领地，无可守之土。' };
  const last = state.flags.territoryRaidAt;
  if (!opts?.force && typeof last === 'number' && state.playTimeMs - last < TERRITORY_DAY_MS) {
    return { ok: false, msg: '边疆暂宁，敌探未至。' };
  }
  const seed = (((state.seed ?? 1) ^ (state.character.realmIndex * 7919) ^ (Math.floor(state.playTimeMs / TERRITORY_DAY_MS) * 104729) ^ (held.length * 31)) >>> 0) || 1;
  const rng = createRng(seed);
  state.flags.territoryRaidAt = state.playTimeMs;
  if (!opts?.force && rng.next() > 0.3 + held.length * 0.05) {
    state.flags.territoryRaidMsg = '边疆暂宁，无敌来犯。';
    return { ok: false, msg: '边疆暂宁，无敌来犯。' };
  }
  const target = held.reduce((a, b) => (territoryDefense(state, a) <= territoryDefense(state, b) ? a : b));
  const def = TERRITORIES.find((t) => t.id === target);
  if (!def) return { ok: false, msg: '并无此地。' };
  const foe = Math.round(territoryDefense(state, target) * (0.7 + rng.next() * 0.6));
  const guard = Math.round(territoryDefense(state, target) + tournamentPower(state) * 0.3);
  if (guard >= foe) {
    const reward = def.incomePerDay * 3;
    state.character.spiritStones += reward;
    const rv = rivalOf(state);
    const msg = rv ? `「${rv.name}」遣人袭扰「${def.name}」，被守军击退，缴获物资灵石 +${reward}。` : `敌袭「${def.name}」被守军击退，缴获物资灵石 +${reward}。`;
    state.flags.territoryRaidMsg = msg;
    return { ok: true, msg, territoryId: target, repelled: true, rewardStones: reward };
  }
  sect.territoriesHeld = held.filter((id) => id !== target);
  const rv2 = rivalOf(state);
  const msg = rv2 ? `「${rv2.name}」来袭，「${def.name}」失守脱离治下。` : `「${def.name}」遇袭失守，已脱离宗门治下。`;
  state.flags.territoryRaidMsg = msg;
  return { ok: true, msg, territoryId: target, repelled: false };
}


// ---------- 三宗声望与外交（阶段 26） ----------

export const SECT_SWITCH_COST = 50;

/** 归一化三宗声望：缺失时本宗默认 50、他宗默认 0，钳制 -100..100 */
export function ensureSectRegard(state: GameState): Record<string, number> {
  const sect = ensureSect(state);
  if (!sect.regard || typeof sect.regard !== 'object') sect.regard = {};
  for (const d of SECTS) {
    const v = sect.regard[d.id];
    sect.regard[d.id] = typeof v === 'number' && Number.isFinite(v) ? Math.max(-100, Math.min(100, v)) : d.id === sect.id ? 50 : 0;
  }
  return sect.regard;
}

export function sectRegard(state: GameState, sectId: string): number {
  return ensureSectRegard(state)[sectId] ?? 0;
}

export function adjustRegard(state: GameState, sectId: string, delta: number): number {
  const r = ensureSectRegard(state);
  r[sectId] = Math.max(-100, Math.min(100, (r[sectId] ?? 0) + delta));
  return r[sectId];
}

/** 声望最低的他宗（敌对候选）；未拜入任何宗门时为 null */
export function rivalOf(state: GameState): SectDef | null {
  const own = state.sect?.id;
  if (!own) return null;
  const r = ensureSectRegard(state);
  let best: SectDef | null = null;
  for (const d of SECTS) {
    if (d.id === own) continue;
    if (!best || (r[d.id] ?? 0) < (r[best.id] ?? 0)) best = d;
  }
  return best;
}

/** 坊市购价折扣倍率：本宗声望 0..100 → 最高 -20%；未入宗门为 1 */
export function marketDiscountMult(state: GameState): number {
  const own = state.sect?.id;
  if (!own) return 1;
  const v = Math.max(0, Math.min(100, sectRegard(state, own)));
  return 1 - v / 500;
}

// ---------- 声望里程碑：登门挑战与结盟大礼（阶段 27） ----------

export const SECT_CHALLENGE_REGARD = -50;
export const SECT_GIFT_REGARD = 60;
export const SECT_CHALLENGE_COOLDOWN_MS = TERRITORY_DAY_MS;
export const SECT_GIFT_COOLDOWN_MS = TERRITORY_DAY_MS * 3;

export interface SectChallengeResult {
  ok: boolean;
  msg: string;
  won?: boolean;
  rewardStones?: number;
}

/** 敌宗使者战力：随境界与敌意深度上升 */
export function rivalEnvoyPower(state: GameState, rivalId: string): number {
  const regard = sectRegard(state, rivalId);
  return 150 + Math.max(0, -regard) * 3 + state.character.realmIndex * 20;
}

function milestoneSeed(state: GameState, salt: number): number {
  return (((state.seed ?? 1) ^ (salt * 2654435761) ^ Math.floor(state.playTimeMs / TERRITORY_DAY_MS) ^ (state.character.realmIndex * 97)) >>> 0) || 1;
}

/** 敌意深重（声望 <= -50）时敌宗遣使登门挑战：胜得灵石与对方敬服，败则本宗声望 -10 */
export function sectChallenge(state: GameState, opts?: { force?: boolean }): SectChallengeResult {
  const own = state.sect?.id;
  if (!own) return { ok: false, msg: '尚未拜入宗门，无挑战可应。' };
  const rival = rivalOf(state);
  if (!rival) return { ok: false, msg: '并无敌宗。' };
  if (sectRegard(state, rival.id) > SECT_CHALLENGE_REGARD) {
    return { ok: false, msg: `「${rival.name}」尚未与本宗结下深仇（声望 ${sectRegard(state, rival.id)}），无登门挑战。` };
  }
  const last = state.flags.sectChallengeAt;
  if (!opts?.force && typeof last === 'number' && state.playTimeMs - last < SECT_CHALLENGE_COOLDOWN_MS) {
    return { ok: false, msg: `「${rival.name}」使者方才离山，尚需再候。` };
  }
  const rng = createRng(milestoneSeed(state, 7919));
  const envoy = Math.round(rivalEnvoyPower(state, rival.id) * (0.85 + rng.next() * 0.3));
  const power = tournamentPower(state);
  state.flags.sectChallengeAt = state.playTimeMs;
  if (power >= envoy) {
    const reward = 100 + state.character.realmIndex * 10;
    state.character.spiritStones += reward;
    adjustRegard(state, rival.id, 15);
    return { ok: true, won: true, rewardStones: reward, msg: `击退「${rival.name}」门下使者（敌方战力 ${envoy}），对方敬服，声望 +15，灵石 +${reward}。` };
  }
  adjustRegard(state, own, -10);
  return { ok: true, won: false, msg: `不敌「${rival.name}」使者（敌方战力 ${envoy} 高于本宗 ${power}），本宗声望 -10。` };
}

/** 与声望最高他宗交好（>=60）时可收结盟大礼：灵石 80 + 对方入门赠礼首项，冷却三日，好感再 +5 */
export function sectGift(state: GameState, opts?: { force?: boolean }): SectChallengeResult {
  const own = state.sect?.id;
  if (!own) return { ok: false, msg: '尚未拜入宗门，无结盟大礼可收。' };
  const friend = SECTS.filter((d) => d.id !== own).sort((a, b) => sectRegard(state, b.id) - sectRegard(state, a.id))[0];
  if (!friend) return { ok: false, msg: '并无交好之宗。' };
  if (sectRegard(state, friend.id) < SECT_GIFT_REGARD) {
    return { ok: false, msg: `与「${friend.name}」交情未至（声望 ${sectRegard(state, friend.id)}），尚无结盟大礼。` };
  }
  const last = state.flags.sectGiftAt;
  if (!opts?.force && typeof last === 'number' && state.playTimeMs - last < SECT_GIFT_COOLDOWN_MS) {
    return { ok: false, msg: '大礼方才送到，尚未备齐下一份。' };
  }
  state.flags.sectGiftAt = state.playTimeMs;
  const gift = friend.gift[0];
  state.character.spiritStones += 80;
  if (gift) addItem(state, gift.id, gift.count);
  adjustRegard(state, friend.id, 5);
  return {
    ok: true,
    rewardStones: 80,
    msg: `收下「${friend.name}」结盟大礼：灵石 +80${gift ? `、${ITEM_DEFS[gift.id].name} ×${gift.count}` : ''}。`,
  };
}
