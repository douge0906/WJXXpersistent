// 万劫问仙 · 功法与藏经阁（规则层）
// 弟子以宗门贡献在藏经阁修习功法；最多同时运转 MAX_ACTIVE_TECHNIQUES 门。
// 全部为确定性纯函数：不依赖 DOM，不改动 AI；所有校验在改动状态前完成。
import type { GameState } from './types';
import { constitutionDef, deriveMaxHp, deriveMaxMp } from './character';
import { SECT_RANKS, ensureSect, sectDef, sectRankOf } from './sect';

export type TechniqueEffectKind = 'attack' | 'hpMax' | 'mpMax' | 'cultivation' | 'gather';
export type TechniqueSect = 'qingyun' | 'danxia' | 'xuanming' | 'common';
export type TechniqueTier = 'huang' | 'xuan' | 'di';

export interface TechniqueEffect {
  kind: TechniqueEffectKind;
  /** attack / gather 为固定值；hpMax / mpMax / cultivation 为百分比（0.1 = +10%） */
  value: number;
}

export interface TechniqueDef {
  id: string;
  name: string;
  tier: TechniqueTier;
  tierLabel: string;
  /** 所属宗门；common 为天下通用 */
  sect: TechniqueSect;
  sectLabel: string;
  desc: string;
  /** 修习所需宗门贡献 */
  cost: number;
  /** 所需宗门位阶下标（见 core/sect.SECT_RANKS），0 为外门弟子即可 */
  minRank: number;
  effect: TechniqueEffect;
  effectText: string;
  /** public/assets/gen 下的图标 key */
  icon: string;
}

/** 最多同时运转的功法数 */
export const MAX_ACTIVE_TECHNIQUES = 3;

export const TECHNIQUE_TIER_LABEL: Record<TechniqueTier, string> = {
  huang: '黄阶',
  xuan: '玄阶',
  di: '地阶',
};

export const TECHNIQUE_SECT_LABEL: Record<TechniqueSect, string> = {
  qingyun: '青云宗',
  danxia: '丹霞谷',
  xuanming: '玄冥殿',
  common: '通用',
};

export const TECHNIQUES: TechniqueDef[] = [
  // ---------- 通用（任何宗门都可修习） ----------
  {
    id: 'tj_breath',
    name: '周天吐纳',
    tier: 'huang',
    tierLabel: '黄阶',
    sect: 'common',
    sectLabel: '通用',
    desc: '一呼一吸间灵气自行周天，修行之人都可修习的入门法门。',
    cost: 30,
    minRank: 0,
    effect: { kind: 'cultivation', value: 0.05 },
    effectText: '修为获取 +5%',
    icon: 'portrait_hero',
  },
  {
    id: 'tj_calm_heart',
    name: '静心诀',
    tier: 'huang',
    tierLabel: '黄阶',
    sect: 'common',
    sectLabel: '通用',
    desc: '心静则灵台清明，灵力绵长不绝。',
    cost: 30,
    minRank: 0,
    effect: { kind: 'mpMax', value: 0.05 },
    effectText: '灵力上限 +5%',
    icon: 'ui_panel',
  },
  {
    id: 'tj_bone_forge',
    name: '铁骨功',
    tier: 'huang',
    tierLabel: '黄阶',
    sect: 'common',
    sectLabel: '通用',
    desc: '日复一日锤炼筋骨，气血自生。',
    cost: 30,
    minRank: 0,
    effect: { kind: 'hpMax', value: 0.05 },
    effectText: '气血上限 +5%',
    icon: 'beast_tortoise',
  },

  // ---------- 青云宗：剑修 · 炼器 ----------
  {
    id: 'tj_qingyun_sword',
    name: '青云剑诀',
    tier: 'huang',
    tierLabel: '黄阶',
    sect: 'qingyun',
    sectLabel: '青云宗',
    desc: '青云宗入门剑诀，出剑轻灵，锋芒暗藏。',
    cost: 40,
    minRank: 0,
    effect: { kind: 'attack', value: 3 },
    effectText: '攻击 +3',
    icon: 'icon_sword',
  },
  {
    id: 'tj_quench_body',
    name: '淬锋诀',
    tier: 'huang',
    tierLabel: '黄阶',
    sect: 'qingyun',
    sectLabel: '青云宗',
    desc: '以炉火淬炼气血，筋骨如兵，愈炼愈坚。',
    cost: 60,
    minRank: 0,
    effect: { kind: 'hpMax', value: 0.06 },
    effectText: '气血上限 +6%',
    icon: 'rune_array',
  },
  {
    id: 'tj_sword_shadow',
    name: '剑影步',
    tier: 'xuan',
    tierLabel: '玄阶',
    sect: 'qingyun',
    sectLabel: '青云宗',
    desc: '步随身转、剑随步走，一身剑意化作重重残影。',
    cost: 120,
    minRank: 1,
    effect: { kind: 'attack', value: 6 },
    effectText: '攻击 +6',
    icon: 'icon_sword',
  },
  {
    id: 'tj_star_sword',
    name: '星河剑意',
    tier: 'di',
    tierLabel: '地阶',
    sect: 'qingyun',
    sectLabel: '青云宗',
    desc: '剑意如星河长明，于攻伐之间反哺修为。',
    cost: 220,
    minRank: 2,
    effect: { kind: 'cultivation', value: 0.1 },
    effectText: '修为获取 +10%',
    icon: 'portrait_sect_master',
  },

  // ---------- 丹霞谷：炼丹 · 灵植 ----------
  {
    id: 'tj_herb_song',
    name: '百草歌诀',
    tier: 'huang',
    tierLabel: '黄阶',
    sect: 'danxia',
    sectLabel: '丹霞谷',
    desc: '识百草、辨药性，采药时从不空手而归。',
    cost: 40,
    minRank: 0,
    effect: { kind: 'gather', value: 1 },
    effectText: '采集额外 +1 份',
    icon: 'icon_pill',
  },
  {
    id: 'tj_danxin',
    name: '丹心诀',
    tier: 'huang',
    tierLabel: '黄阶',
    sect: 'danxia',
    sectLabel: '丹霞谷',
    desc: '丹火不熄，灵台不浊，灵力如炉中真火生生不息。',
    cost: 60,
    minRank: 0,
    effect: { kind: 'mpMax', value: 0.06 },
    effectText: '灵力上限 +6%',
    icon: 'icon_pill',
  },
  {
    id: 'tj_green_wood',
    name: '青木长生诀',
    tier: 'xuan',
    tierLabel: '玄阶',
    sect: 'danxia',
    sectLabel: '丹霞谷',
    desc: '取青木生生不息之意，气血如春藤蔓延。',
    cost: 120,
    minRank: 1,
    effect: { kind: 'hpMax', value: 0.08 },
    effectText: '气血上限 +8%',
    icon: 'rune_talisman',
  },
  {
    id: 'tj_jade_elixir',
    name: '玉液还丹诀',
    tier: 'di',
    tierLabel: '地阶',
    sect: 'danxia',
    sectLabel: '丹霞谷',
    desc: '玉液还丹、周天自转，修行一日千里。',
    cost: 220,
    minRank: 2,
    effect: { kind: 'cultivation', value: 0.1 },
    effectText: '修为获取 +10%',
    icon: 'icon_pill',
  },

  // ---------- 玄冥殿：符箓 · 阵法 ----------
  {
    id: 'tj_talisman_script',
    name: '玄冥符引',
    tier: 'huang',
    tierLabel: '黄阶',
    sect: 'xuanming',
    sectLabel: '玄冥殿',
    desc: '引符文之力入指尖，一击一画皆有灵性。',
    cost: 40,
    minRank: 0,
    effect: { kind: 'attack', value: 3 },
    effectText: '攻击 +3',
    icon: 'icon_talisman',
  },
  {
    id: 'tj_array_heart',
    name: '九宫阵心',
    tier: 'huang',
    tierLabel: '黄阶',
    sect: 'xuanming',
    sectLabel: '玄冥殿',
    desc: '以身为阵眼，纳八方灵气入丹田。',
    cost: 60,
    minRank: 0,
    effect: { kind: 'mpMax', value: 0.06 },
    effectText: '灵力上限 +6%',
    icon: 'rune_array',
  },
  {
    id: 'tj_nether_step',
    name: '幽冥步法',
    tier: 'xuan',
    tierLabel: '玄阶',
    sect: 'xuanming',
    sectLabel: '玄冥殿',
    desc: '身法飘忽如鬼魅，出手却重若幽冥。',
    cost: 120,
    minRank: 1,
    effect: { kind: 'attack', value: 6 },
    effectText: '攻击 +6',
    icon: 'rune_talisman',
  },
  {
    id: 'tj_nether_canon',
    name: '玄冥真解',
    tier: 'di',
    tierLabel: '地阶',
    sect: 'xuanming',
    sectLabel: '玄冥殿',
    desc: '参透幽冥真解，灵海无涯，取用不竭。',
    cost: 220,
    minRank: 2,
    effect: { kind: 'mpMax', value: 0.1 },
    effectText: '灵力上限 +10%',
    icon: 'rune_array',
  },
];

export interface TechniqueState {
  /** 已习得的功法 id */
  learned: string[];
  /** 正在运转的功法 id（最多 MAX_ACTIVE_TECHNIQUES 门） */
  equipped: string[];
}

export function defaultTechniques(): TechniqueState {
  return { learned: [], equipped: [] };
}

/** 补齐旧存档的功法字段并清理无效 / 重复条目（不改变属性） */
export function ensureTechniques(state: GameState): TechniqueState {
  if (!state.techniques || typeof state.techniques !== 'object') state.techniques = defaultTechniques();
  const tech = state.techniques;
  if (!Array.isArray(tech.learned)) tech.learned = [];
  if (!Array.isArray(tech.equipped)) tech.equipped = [];
  const known = new Set(TECHNIQUES.map((t) => t.id));
  tech.learned = Array.from(new Set(tech.learned.filter((id) => typeof id === 'string' && known.has(id))));
  const learnedSet = new Set(tech.learned);
  tech.equipped = Array.from(new Set(tech.equipped.filter((id) => learnedSet.has(id)))).slice(
    0,
    MAX_ACTIVE_TECHNIQUES,
  );
  return tech;
}

export function techniqueDef(id: string | null | undefined): TechniqueDef | null {
  if (!id) return null;
  return TECHNIQUES.find((t) => t.id === id) ?? null;
}

export interface TechniqueBonuses {
  /** 攻击加成（固定值，叠加到战斗伤害计算） */
  attack: number;
  /** 气血上限加成比例（0.1 = +10%） */
  hpMaxPct: number;
  /** 灵力上限加成比例 */
  mpMaxPct: number;
  /** 修为获取加成比例 */
  cultivationPct: number;
  /** 采集额外份数 */
  gatherBonus: number;
}

/** 汇总当前运转功法的全部加成（只看 equipped，未习得 / 未运转不生效） */
export function techniqueBonuses(state: GameState): TechniqueBonuses {
  const out: TechniqueBonuses = {
    attack: 0,
    hpMaxPct: 0,
    mpMaxPct: 0,
    cultivationPct: 0,
    gatherBonus: 0,
  };
  const equipped = state.techniques?.equipped ?? [];
  for (const id of equipped) {
    const def = techniqueDef(id);
    if (!def) continue;
    switch (def.effect.kind) {
      case 'attack':
        out.attack += def.effect.value;
        break;
      case 'hpMax':
        out.hpMaxPct += def.effect.value;
        break;
      case 'mpMax':
        out.mpMaxPct += def.effect.value;
        break;
      case 'cultivation':
        out.cultivationPct += def.effect.value;
        break;
      case 'gather':
        out.gatherBonus += def.effect.value;
        break;
    }
  }
  out.hpMaxPct = Math.round(out.hpMaxPct * 1000) / 1000;
  out.mpMaxPct = Math.round(out.mpMaxPct * 1000) / 1000;
  out.cultivationPct = Math.round(out.cultivationPct * 1000) / 1000;
  return out;
}

/** 功法提供的攻击加成（叠加到法宝 / 灵兽攻击加成上） */
export function techniqueAttackBonus(state: GameState): number {
  return techniqueBonuses(state).attack;
}

/** 修为获取倍率（1 = 无加成） */
export function techniqueCultivationMult(state: GameState): number {
  return 1 + techniqueBonuses(state).cultivationPct;
}

/** 采集额外份数 */
export function techniqueGatherBonus(state: GameState): number {
  return techniqueBonuses(state).gatherBonus;
}

/** 当前运转的功法定义列表（按运转顺序） */
export function equippedTechniques(state: GameState): TechniqueDef[] {
  const out: TechniqueDef[] = [];
  for (const id of state.techniques?.equipped ?? []) {
    const def = techniqueDef(id);
    if (def) out.push(def);
  }
  return out;
}

/** 当前宗门可修习的功法：本宗秘传在前，天下通用在后 */
export function availableTechniques(state: GameState): TechniqueDef[] {
  const sectId = state.sect?.id ?? null;
  const own = TECHNIQUES.filter((d) => d.sect !== 'common' && d.sect === sectId);
  const common = TECHNIQUES.filter((d) => d.sect === 'common');
  return [...own, ...common];
}

/**
 * 前世传承「不灭真身」的数值倍率。
 * 新一世由 core/reincarnation 的 applyLegacyToState 写入 state.flags.legacyStatMult；
 * 旧存档没有该字段时回退读取 legacyApplied 文案，保证属性不被覆盖丢失。
 */
function legacyStatMult(state: GameState): number {
  const v = state.flags?.legacyStatMult;
  if (typeof v === 'number' && Number.isFinite(v) && v > 0) return v;
  const applied = state.flags?.legacyApplied;
  if (typeof applied === 'string' && applied.includes('不灭真身')) return 1.15;
  return 1;
}

/**
 * 按「基础值 × 前世传承 × 功法加成 × 体质加成」重算气血 / 灵力上限。
 * 上限增加时当前值同步增加差值（满血者保持满血）；上限减少时当前值被压到新上限。
 * 幂等：连续调用不会反复加血。
 */
export function syncTechniqueStats(state: GameState): void {
  const c = state.character;
  const b = techniqueBonuses(state);
  const legacy = legacyStatMult(state);
  const constitution = constitutionDef(c.constitution);
  const newMaxHp = Math.max(
    1,
    Math.round(deriveMaxHp(c.attributes, c.realmIndex) * legacy * (1 + b.hpMaxPct) * (1 + constitution.hpBonus)),
  );
  const newMaxMp = Math.max(
    0,
    Math.round(deriveMaxMp(c.attributes, c.realmIndex) * legacy * (1 + b.mpMaxPct) * (1 + constitution.mpBonus)),
  );
  const oldHp = c.maxHp;
  const oldMp = c.maxMp;
  c.maxHp = newMaxHp;
  c.maxMp = newMaxMp;
  if (newMaxHp > oldHp) c.hp = Math.min(newMaxHp, c.hp + (newMaxHp - oldHp));
  else c.hp = Math.min(c.hp, newMaxHp);
  if (newMaxMp > oldMp) c.mp = Math.min(newMaxMp, c.mp + (newMaxMp - oldMp));
  else c.mp = Math.min(c.mp, newMaxMp);
}

export interface TechniqueResult {
  ok: boolean;
  msg: string;
}

/** 能否修习某功法（只读校验，返回原因提示） */
export function canLearnTechnique(state: GameState, id: string): { ok: boolean; hint: string } {
  const def = techniqueDef(id);
  if (!def) return { ok: false, hint: '并无此功法。' };
  const tech = ensureTechniques(state);
  if (tech.learned.includes(id)) return { ok: false, hint: '已习得此功法。' };
  const sect = ensureSect(state);
  if (def.sect !== 'common' && sect.id !== def.sect) {
    return { ok: false, hint: `需拜入${def.sectLabel}方可修习。` };
  }
  const rank = sectRankOf(sect.contribution);
  if (rank < def.minRank) {
    return {
      ok: false,
      hint: `需宗门位阶「${SECT_RANKS[def.minRank].name}」以上（当前「${SECT_RANKS[rank].name}」）。`,
    };
  }
  if (sect.contribution < def.cost) {
    return { ok: false, hint: `贡献不足：需 ${def.cost}，现有 ${sect.contribution}。` };
  }
  return { ok: true, hint: '可修习' };
}

/** 修习功法：校验 → 扣贡献 → 记入已学 → 运转位未满则自动运转 → 重算属性 */
export function learnTechnique(state: GameState, id: string): TechniqueResult {
  const def = techniqueDef(id);
  if (!def) return { ok: false, msg: '并无此功法。' };
  const check = canLearnTechnique(state, id);
  if (!check.ok) return { ok: false, msg: check.hint };
  const sect = ensureSect(state);
  sect.contribution -= def.cost;
  const tech = ensureTechniques(state);
  tech.learned.push(id);
  let autoEquipped = false;
  if (tech.equipped.length < MAX_ACTIVE_TECHNIQUES) {
    tech.equipped.push(id);
    autoEquipped = true;
  }
  syncTechniqueStats(state);
  return {
    ok: true,
    msg: `习得「${def.name}」：贡献 -${def.cost}${autoEquipped ? '，已开始运转。' : '，运转功法已满，可在藏经阁中择机运转。'}`,
  };
}

/** 开始运转一门已习得功法（最多同时运转 MAX_ACTIVE_TECHNIQUES 门） */
export function equipTechnique(state: GameState, id: string): TechniqueResult {
  const def = techniqueDef(id);
  if (!def) return { ok: false, msg: '并无此功法。' };
  const tech = ensureTechniques(state);
  if (!tech.learned.includes(id)) return { ok: false, msg: `尚未习得「${def.name}」。` };
  if (tech.equipped.includes(id)) return { ok: false, msg: `「${def.name}」已在运转。` };
  if (tech.equipped.length >= MAX_ACTIVE_TECHNIQUES) {
    return { ok: false, msg: `最多同时运转 ${MAX_ACTIVE_TECHNIQUES} 门功法，请先收功一门。` };
  }
  tech.equipped.push(id);
  syncTechniqueStats(state);
  return { ok: true, msg: `开始运转「${def.name}」。` };
}

/** 收功：停止运转一门功法并重算属性 */
export function unequipTechnique(state: GameState, id: string): TechniqueResult {
  const def = techniqueDef(id);
  if (!def) return { ok: false, msg: '并无此功法。' };
  const tech = ensureTechniques(state);
  if (!tech.equipped.includes(id)) return { ok: false, msg: `「${def.name}」并未运转。` };
  tech.equipped = tech.equipped.filter((x) => x !== id);
  syncTechniqueStats(state);
  return { ok: true, msg: `收功：「${def.name}」已停止运转。` };
}

/** 功法所属宗门的展示名（common 为通用） */
export function techniqueSectName(def: TechniqueDef): string {
  if (def.sect === 'common') return '通用';
  return sectDef(def.sect)?.name ?? def.sectLabel;
}
