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
  if (sect.id) {
    const cur = sectDef(sect.id);
    return { ok: false, msg: `你已拜入「${cur?.name ?? sect.id}」，不可另投他门。` };
  }
  sect.id = sectId;
  sect.contribution = 10;
  sect.joinedAt = state.playTimeMs;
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
      beastAttackTotal(state),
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
