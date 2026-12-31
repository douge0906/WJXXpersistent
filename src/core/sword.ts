// 万劫问仙 · 剑修与术法规则内核（纯逻辑，确定性）
// 剑修：剑意条随出剑/命中累积，满 100 可放「剑意技」；境界越高解锁更多剑诀。
// 术法：五行术法各具范围与附加效果，对克制属性敌人伤害 ×1.5、被克制 ×0.75；五行连携产生组合技。
import { ELEMENT_ORDER, ELEMENTS, type Element } from './constants';
import type { Character } from './types';

// ---------- 五行生克 ----------
export function elementBeats(attacker: Element, defender: Element): number {
  if (attacker === defender) return 1;
  if (ELEMENTS[attacker].beats === defender) return 1.5;
  if (ELEMENTS[defender].beats === attacker) return 0.75;
  return 1;
}

export function elementRelationText(attacker: Element, defender: Element): string {
  const m = elementBeats(attacker, defender);
  if (m > 1) return '克制';
  if (m < 1) return '被克';
  return '平';
}

/** 敌人五行：按敌人种类与其名字倾向给一个固定五行 */
export type EnumElementMap = Record<string, Element>;
export const ENEMY_ELEMENT: EnumElementMap = {
  bandit: 'earth',
  demonCultivator: 'fire',
  rogue: 'metal',
  wolf: 'wood',
  tiger: 'metal',
  serpent: 'water',
  ghost: 'water',
  puppet: 'earth',
  demonLord: 'fire',
};

// ---------- 剑修 ----------
export interface SwordDef {
  id: 'sword_qi' | 'sword_intent' | 'sword_fly';
  name: string;
  desc: string;
  /** 境界门槛（realmIndex） */
  minRealm: number;
  mpCost: number;
  damage: number;
  range: number;
  cooldown: number;
  /** 命中时回复剑意 */
  swordGain: number;
}

export const SWORD_TECHNIQUES: SwordDef[] = [
  {
    id: 'sword_qi',
    name: '剑气斩',
    desc: '凝气成刃，横扫身前扇形。',
    minRealm: 0,
    mpCost: 5,
    damage: 14,
    range: 2.3,
    cooldown: 1.2,
    swordGain: 18,
  },
  {
    id: 'sword_intent',
    name: '剑意·破军',
    desc: '消耗满格剑意，一往无前，重创前方敌人。',
    minRealm: 0,
    mpCost: 12,
    damage: 40,
    range: 3.0,
    cooldown: 2.2,
    swordGain: 0,
  },
  {
    id: 'sword_fly',
    name: '飞剑·流光',
    desc: '化剑为虹，穿云裂石（筑基解锁）。',
    minRealm: 2,
    mpCost: 16,
    damage: 34,
    range: 5.5,
    cooldown: 2.6,
    swordGain: 12,
  },
];

export const SWORD_INTENT_MAX = 100;

export interface SwordState {
  intent: number;
}

export function createSwordState(): SwordState {
  return { intent: 0 };
}

export function addSwordIntent(sword: SwordState, gain: number): void {
  sword.intent = Math.max(0, Math.min(SWORD_INTENT_MAX, sword.intent + gain));
}

export function canUseSwordTech(sword: SwordState, def: SwordDef, character: Character): { ok: boolean; reason?: string } {
  if (character.realmIndex < def.minRealm) return { ok: false, reason: `需${def.minRealm === 2 ? '筑基' : '凡人'}以上境界` };
  if (character.mp < def.mpCost) return { ok: false, reason: '灵力不足' };
  if (def.id === 'sword_intent' && sword.intent < SWORD_INTENT_MAX) return { ok: false, reason: '剑意未满' };
  return { ok: true };
}

/** 剑诀伤害（受根骨与境界加成） */
export function swordDamage(character: Character, def: SwordDef): number {
  const a = character.attributes;
  const r = character.realmIndex;
  const base = def.damage + a.physique * 0.3 + r * 6;
  return Math.round(base);
}

// ---------- 五行术法 ----------
export interface SpellDef {
  element: Element;
  name: string;
  desc: string;
  mpCost: number;
  damage: number;
  /** 作用半径 */
  range: number;
  cooldown: number;
  /** 附加效果：火灼烧、水冻结、木回血、金破甲、土眩晕 */
  effect: 'burn' | 'freeze' | 'leech' | 'armorBreak' | 'stun';
  effectDesc: string;
}

export const ELEMENT_SPELLS: Record<Element, SpellDef> = {
  fire: {
    element: 'fire',
    name: '离火焚天',
    desc: '烈焰焚身，命中后灼烧持续掉血。',
    mpCost: 10,
    damage: 18,
    range: 3.2,
    cooldown: 2.2,
    effect: 'burn',
    effectDesc: '灼烧 6 秒',
  },
  water: {
    element: 'water',
    name: '玄水寒掌',
    desc: '寒潮拍击，命中后冻结减速。',
    mpCost: 9,
    damage: 15,
    range: 3.0,
    cooldown: 2.0,
    effect: 'freeze',
    effectDesc: '冻结 2 秒',
  },
  wood: {
    element: 'wood',
    name: '青木缠藤',
    desc: '灵藤缚敌，命中后汲取生机回复自身。',
    mpCost: 9,
    damage: 14,
    range: 3.4,
    cooldown: 2.0,
    effect: 'leech',
    effectDesc: '汲取 30% 伤害为气血',
  },
  metal: {
    element: 'metal',
    name: '庚金剑气',
    desc: '锐金破甲，命中后降低敌人防御。',
    mpCost: 10,
    damage: 17,
    range: 3.6,
    cooldown: 2.2,
    effect: 'armorBreak',
    effectDesc: '破甲 6 秒（受伤 +25%）',
  },
  earth: {
    element: 'earth',
    name: '厚土震',
    desc: '大地震颤，命中后震晕敌人。',
    mpCost: 10,
    damage: 16,
    range: 2.8,
    cooldown: 2.6,
    effect: 'stun',
    effectDesc: '震晕 1.2 秒',
  },
};

export type SpellStatus = 'burn' | 'freeze' | 'armorBreak' | 'stun' | null;

/** 术法连携：连续施展两种不同五行术法（间隔 4 秒内）触发组合技 */
export interface ComboDef {
  pair: [Element, Element];
  name: string;
  desc: string;
  multiplier: number;
  /** 组合附加效果 */
  bonus: 'explode' | 'heal' | 'slowAll' | 'stunAll';
}

export const COMBOS: ComboDef[] = [
  { pair: ['fire', 'water'], name: '水火既济', desc: '蒸腾爆裂，额外范围伤害。', multiplier: 1.45, bonus: 'explode' },
  { pair: ['wood', 'fire'], name: '木火通明', desc: '生生不息，燃烧伤害并回复气血。', multiplier: 1.35, bonus: 'heal' },
  { pair: ['metal', 'water'], name: '金水相涵', desc: '寒锋凌厉，冻结全场敌人。', multiplier: 1.35, bonus: 'slowAll' },
  { pair: ['earth', 'wood'], name: '土木相生', desc: '厚德载物，震晕全场敌人。', multiplier: 1.3, bonus: 'stunAll' },
  { pair: ['fire', 'metal'], name: '火炼真金', desc: '烈焰熔金，额外爆裂伤害。', multiplier: 1.5, bonus: 'explode' },
];

export function findCombo(a: Element, b: Element): ComboDef | null {
  return (
    COMBOS.find(
      (c) => (c.pair[0] === a && c.pair[1] === b) || (c.pair[0] === b && c.pair[1] === a),
    ) ?? null
  );
}

export interface ElementCastState {
  lastElement: Element | null;
  lastAt: number;
}

export function createElementCastState(): ElementCastState {
  return { lastElement: null, lastAt: -999 };
}

/** 记录一次术法施放，返回触发的组合（若有）。now 为战斗内经过秒数。 */
export function recordElementCast(state: ElementCastState, element: Element, now: number): ComboDef | null {
  const combo = state.lastElement && state.lastElement !== element && now - state.lastAt <= 4
    ? findCombo(state.lastElement, element)
    : null;
  state.lastElement = element;
  state.lastAt = now;
  return combo;
}

/** 法术伤害（受悟性、境界与五行生克影响） */
export function spellDamage(character: Character, spell: SpellDef, defenderElement: Element): { damage: number; mult: number } {
  const a = character.attributes;
  const mult = elementBeats(spell.element, defenderElement);
  const base = spell.damage + a.comprehension * 0.35 + character.realmIndex * 8;
  return { damage: Math.round(base * mult), mult };
}

/** 五行相生顺序（用于展示） */
export function elementGenerationOrder(): Element[] {
  return [...ELEMENT_ORDER];
}
