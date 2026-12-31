// 万劫问仙 · 御兽系统规则层（灵兽技能、进化、兽栏与传说）
// 全部为确定性纯逻辑：技能倍率、状态与进化门槛都在本模块决定；
// AI 只负责为灵兽赐名与撰写传说文案，不参与任何数值结算。
import type { GameState } from './types';
import type { Element } from './constants';
import {
  BEAST_MAX_INTIMACY,
  ITEM_DEFS,
  beastAttackBonus,
  ensureArts,
  itemCount,
  removeItem,
  type BeastKind,
  type BeastState,
  type ItemId,
} from './arts';
import { addJournal } from './game';

export type BeastSkillEffect = 'stun' | 'burn' | 'freeze' | 'armorBreak';

export interface BeastSkillDef {
  id: string;
  name: string;
  desc: string;
  /** 冷却（秒） */
  cooldown: number;
  /** 伤害倍率：实际伤害 = 灵兽攻击 × damageMult（至少 1） */
  damageMult: number;
  /** 附加状态 */
  effect: BeastSkillEffect;
  /** 状态持续时间（秒）：眩晕 / 灼烧 / 冻结 / 破甲 */
  effectSeconds: number;
  /** 灼烧每秒伤害（effect === 'burn' 时有效） */
  burnDps?: number;
  effectText: string;
}

export interface BeastEvolutionDef {
  name: string;
  title: string;
  desc: string;
  materials: Array<{ id: ItemId; count: number }>;
  stones: number;
  attackBonus: number;
  skill: BeastSkillDef;
}

export interface BeastDef {
  kind: BeastKind;
  name: string;
  element: Element;
  desc: string;
  skill: BeastSkillDef;
  evolution: BeastEvolutionDef;
}

export interface BeastResult {
  ok: boolean;
  msg: string;
}

export const BEAST_KINDS: BeastKind[] = ['wolf', 'tiger', 'serpent'];

export const BEAST_DEFS: Record<BeastKind, BeastDef> = {
  wolf: {
    kind: 'wolf',
    name: '苍狼',
    element: 'wood',
    desc: '迅捷机警的苍狼，撕咬凶狠，擅长扑袭。',
    skill: {
      id: 'skill_wolf_pounce',
      name: '裂风扑袭',
      desc: '苍狼借风势猛扑撕咬，令敌短暂眩晕。',
      cooldown: 6,
      damageMult: 1.8,
      effect: 'stun',
      effectSeconds: 0.6,
      effectText: '眩晕 0.6 秒',
    },
    evolution: {
      name: '霜月狼王',
      title: '月下霜狼之王',
      desc: '亲历风雪与杀伐之后，苍狼额生霜纹，仰天长啸可凝月华为霜。',
      materials: [
        { id: 'ore_cold', count: 2 },
        { id: 'core', count: 1 },
      ],
      stones: 60,
      attackBonus: 6,
      skill: {
        id: 'skill_wolf_frost',
        name: '霜月啸月',
        desc: '狼王对月长啸，寒霜席卷，冻结敌人。',
        cooldown: 5,
        damageMult: 2.2,
        effect: 'freeze',
        effectSeconds: 2,
        effectText: '冻结 2 秒（减速）',
      },
    },
  },
  tiger: {
    kind: 'tiger',
    name: '赤瞳灵虎',
    element: 'metal',
    desc: '威风凛凛的赤瞳灵虎，力大势沉，一扑之威足以裂石。',
    skill: {
      id: 'skill_tiger_pounce',
      name: '裂地虎扑',
      desc: '灵虎前爪劈落，震裂敌人护体灵气。',
      cooldown: 7,
      damageMult: 2.1,
      effect: 'armorBreak',
      effectSeconds: 4,
      effectText: '破甲 4 秒',
    },
    evolution: {
      name: '赤瞳虎王',
      title: '赤瞳焚岳虎王',
      desc: '赤瞳灵虎历尽血战后化生虎王，双目赤焰流转，一啸可焚山岳。',
      materials: [
        { id: 'herb_fire', count: 2 },
        { id: 'crystal', count: 1 },
      ],
      stones: 80,
      attackBonus: 8,
      skill: {
        id: 'skill_tiger_blaze',
        name: '烈焰虎啸',
        desc: '虎王怒啸，烈焰缠身，灼烧敌人。',
        cooldown: 6,
        damageMult: 2.5,
        effect: 'burn',
        effectSeconds: 4,
        burnDps: 8,
        effectText: '灼烧 4 秒（每秒 8 点）',
      },
    },
  },
  serpent: {
    kind: 'serpent',
    name: '青鳞蟒',
    element: 'water',
    desc: '鳞甲森寒的青鳞蟒，缠斗见长，蛇信吞吐间寒气逼人。',
    skill: {
      id: 'skill_serpent_coil',
      name: '青鳞缠绕',
      desc: '青鳞蟒游身缠上敌人，令其动弹不得。',
      cooldown: 6,
      damageMult: 1.6,
      effect: 'stun',
      effectSeconds: 0.8,
      effectText: '眩晕 0.8 秒',
    },
    evolution: {
      name: '玄水蛟',
      title: '玄水兴云蛟',
      desc: '青鳞蟒脱去旧鳞，化蟒为蛟，能引玄水寒潮，兴云布雾。',
      materials: [
        { id: 'herb_ice', count: 2 },
        { id: 'core', count: 1 },
      ],
      stones: 60,
      attackBonus: 7,
      skill: {
        id: 'skill_serpent_tide',
        name: '玄水蛟缠',
        desc: '玄水蛟搅动寒潮，将敌人冻在原地。',
        cooldown: 5,
        damageMult: 2.0,
        effect: 'freeze',
        effectSeconds: 2.5,
        effectText: '冻结 2.5 秒（减速）',
      },
    },
  },
};

export function beastDef(kind: BeastKind): BeastDef {
  return BEAST_DEFS[kind];
}

/** 当前形态的兽技（未进化用基础兽技，已进化用进化兽技） */
export function beastSkillOf(beast: BeastState | null | undefined): BeastSkillDef | null {
  if (!beast) return null;
  const def = BEAST_DEFS[beast.kind];
  return beast.evolved ? def.evolution.skill : def.skill;
}

/** 灵兽五行属性（用于界面展示与文案） */
export function beastElement(kind: BeastKind): Element {
  return BEAST_DEFS[kind].element;
}

/** 灵兽出战时的总攻击加成（基础 + 亲密度 + 进化额外加成） */
export function beastAttackTotal(state: GameState): number {
  const b = state.arts?.beast;
  if (!b) return 0;
  return beastAttackBonus(state) + (b.evolved ? BEAST_DEFS[b.kind].evolution.attackBonus : 0);
}

/** 兽栏：所有已驯服的灵兽（含当前出战，按驯服顺序） */
export function beastStable(state: GameState): BeastState[] {
  const arts = ensureArts(state);
  if (!Array.isArray(arts.stable)) arts.stable = [];
  if (arts.beast && !arts.stable.some((b) => b.kind === arts.beast!.kind)) {
    arts.stable.push(arts.beast);
  }
  return arts.stable;
}

/** 在兽栏中切换出战灵兽 */
export function switchBeast(state: GameState, kind: BeastKind): BeastResult {
  const arts = ensureArts(state);
  const stable = beastStable(state);
  const target = stable.find((b) => b.kind === kind);
  if (!target) return { ok: false, msg: '兽栏中并无此灵兽。' };
  if (arts.beast?.kind === kind) return { ok: false, msg: `「${target.name}」已在身边。` };
  arts.beast = target;
  return { ok: true, msg: `换出「${target.name}」，它将随你同行。` };
}

function missingMaterials(state: GameState, def: BeastDef): string[] {
  const out: string[] = [];
  for (const m of def.evolution.materials) {
    const have = itemCount(state, m.id);
    if (have < m.count) out.push(`${ITEM_DEFS[m.id].name}×${m.count}（现有 ${have}）`);
  }
  return out;
}

/** 进化条件检查：亲密度满、材料齐、灵石足 */
export function beastEvolutionCheck(state: GameState): { ok: boolean; hint: string } {
  const beast = ensureArts(state).beast;
  if (!beast) return { ok: false, hint: '身边并无灵兽' };
  const def = BEAST_DEFS[beast.kind];
  if (beast.evolved) return { ok: false, hint: '已进化至最终形态' };
  if (beast.intimacy < BEAST_MAX_INTIMACY) {
    return { ok: false, hint: `亲密度需达到 ${BEAST_MAX_INTIMACY}（当前 ${beast.intimacy}）` };
  }
  const missing = missingMaterials(state, def);
  if (missing.length > 0) return { ok: false, hint: `缺少：${missing.join('、')}` };
  const stones = state.character.spiritStones;
  if (stones < def.evolution.stones) {
    return { ok: false, hint: `灵石不足：需 ${def.evolution.stones}，现有 ${stones}。` };
  }
  return { ok: true, hint: `可进化为「${def.evolution.name}」` };
}

/** 进化：消耗材料与灵石，提升攻击并习得更强兽技；进化后旧传说作废，可重新求取 */
export function evolveBeast(state: GameState): BeastResult {
  const arts = ensureArts(state);
  const beast = arts.beast;
  const check = beastEvolutionCheck(state);
  if (!beast) return { ok: false, msg: check.hint };
  if (!check.ok) return { ok: false, msg: check.hint };
  const def = BEAST_DEFS[beast.kind];
  const evo = def.evolution;
  const oldName = beast.name;
  for (const m of evo.materials) removeItem(state, m.id, m.count);
  state.character.spiritStones -= evo.stones;
  beast.evolved = true;
  beast.name = evo.name;
  beast.legend = undefined;
  if (arts.stable) {
    const idx = arts.stable.findIndex((x) => x.kind === beast.kind);
    if (idx >= 0) arts.stable[idx] = beast;
    else arts.stable.push(beast);
  }
  const msg = `「${oldName}」褪去凡胎，进化为「${evo.name}」！攻击 +${evo.attackBonus}，兽技化为「${evo.skill.name}」。`;
  addJournal(state, '灵兽进化', msg, 'story');
  return { ok: true, msg };
}

/** 兽技完整说明（界面展示用） */
export function beastSkillText(beast: BeastState | null | undefined): string {
  const skill = beastSkillOf(beast);
  if (!skill) return '';
  return `${skill.name}：${skill.desc}（冷却 ${skill.cooldown} 秒，${skill.effectText}）`;
}

/** 兽技可作用的目标（结构与 combat.EnemyState 的状态字段一致，避免循环依赖） */
export interface BeastSkillTarget {
  status: 'burn' | 'freeze' | 'armorBreak' | 'stun' | null;
  statusTimer: number;
  armorBreak: number;
  stun: number;
  freeze: number;
  burnDps: number;
}

/** 将兽技的附加状态写到目标身上（数值由 core/beasts 固定，纯确定性） */
export function applyBeastSkillEffect(target: BeastSkillTarget, skill: BeastSkillDef): void {
  switch (skill.effect) {
    case 'stun':
      target.stun = Math.max(target.stun, skill.effectSeconds);
      target.statusTimer = Math.max(target.statusTimer, skill.effectSeconds);
      break;
    case 'freeze':
      target.freeze = Math.max(target.freeze, skill.effectSeconds);
      target.statusTimer = Math.max(target.statusTimer, skill.effectSeconds);
      break;
    case 'armorBreak':
      target.armorBreak = Math.max(target.armorBreak, skill.effectSeconds);
      target.statusTimer = Math.max(target.statusTimer, skill.effectSeconds);
      break;
    case 'burn':
      target.burnDps = Math.max(target.burnDps, skill.burnDps ?? 0);
      target.status = 'burn';
      target.statusTimer = Math.max(target.statusTimer, skill.effectSeconds);
      break;
  }
}
