// 万劫问仙 · 构筑物品数据（法诀 / 灵宝 / 灵兽 / 丹药 / 坊市 / 敌人模板）
import type { SpiritBeast, Technique, Treasure } from '../core/types';

export type ItemGrade = '凡' | '黄' | '玄' | '地' | '天';

/** 品阶 → 解锁境界（可购买 / 获得的最低境界） */
export const GRADE_REALM: Record<ItemGrade, number> = { 凡: 0, 黄: 1, 玄: 2, 地: 3, 天: 4 };
/** 品阶 → 坊市基准价 */
export const GRADE_PRICE: Record<ItemGrade, number> = { 凡: 30, 黄: 90, 玄: 260, 地: 900, 天: 2600 };

/** 法诀（8）：战斗主动技能 + 少量被动 / 突破加成 */
export const TECHNIQUES: Technique[] = [
  {
    id: 'tech_sword_qi',
    name: '青元剑气',
    grade: '凡',
    description: '凝气成剑，斩向敌手。伤害 ×1.6，耗 1 灵力。',
    combatEffect: { damageMultiplier: 1.6, manaCost: 1 },
  },
  {
    id: 'tech_iron_body',
    name: '铁骨功',
    grade: '凡',
    description: '气血运转周身，护体减伤。获得 12 点护盾并回复 8 点气血，耗 1 灵力。',
    combatEffect: { shield: 12, heal: 8, manaCost: 1 },
    passive: { physique: 3 },
  },
  {
    id: 'tech_flame_palm',
    name: '赤焰掌',
    grade: '黄',
    description: '掌心烈焰灼敌。伤害 ×1.9，耗 2 灵力。',
    combatEffect: { damageMultiplier: 1.9, manaCost: 2 },
    passive: { comprehension: 2 },
  },
  {
    id: 'tech_wind_step',
    name: '御风步',
    grade: '黄',
    description: '身随风动，攻守兼备。伤害 ×1.4 并回复 10 点气血，耗 1 灵力。',
    combatEffect: { damageMultiplier: 1.4, heal: 10, manaCost: 1 },
    passive: { luck: 3 },
  },
  {
    id: 'tech_ice_heart',
    name: '冰心诀',
    grade: '玄',
    description: '寒潭映月，冰心护体。获得 26 点护盾并回复 16 点气血，耗 2 灵力；突破成功率 +3%。',
    combatEffect: { shield: 26, heal: 16, manaCost: 2 },
    passive: { mood: 4 },
    breakthroughBonus: 3,
  },
  {
    id: 'tech_thunder_script',
    name: '天雷篆',
    grade: '玄',
    description: '引雷入篆，轰杀妖邪。伤害 ×2.3，耗 3 灵力。',
    combatEffect: { damageMultiplier: 2.3, manaCost: 3 },
  },
  {
    id: 'tech_dragon_roar',
    name: '龙吟九霄',
    grade: '地',
    description: '一啸山河动。伤害 ×2.7 并回复 18 点气血，耗 3 灵力；根骨 +4。',
    combatEffect: { damageMultiplier: 2.7, heal: 18, manaCost: 3 },
    passive: { physique: 4 },
  },
  {
    id: 'tech_void_sword',
    name: '太虚剑典',
    grade: '天',
    description: '剑指太虚，万法皆斩。伤害 ×3.2，耗 3 灵力；突破成功率 +4%。',
    combatEffect: { damageMultiplier: 3.2, manaCost: 3 },
    breakthroughBonus: 4,
  },
];

/** 灵宝（8）：拥有即被动生效 */
export const TREASURES: Treasure[] = [
  {
    id: 'tre_jade_pendant',
    name: '青玉坠',
    grade: '凡',
    description: '养气安神的青玉。防御 +2，心境 +2。',
    defenseBonus: 2,
    passive: { mood: 2 },
  },
  {
    id: 'tre_iron_ring',
    name: '玄铁指环',
    grade: '凡',
    description: '厚重沉实。攻击 +2，根骨 +2。',
    attackBonus: 2,
    passive: { physique: 2 },
  },
  {
    id: 'tre_spirit_bell',
    name: '聚灵铃',
    grade: '黄',
    description: '铃声引动灵气。攻击 +3、防御 +2，悟性 +3。',
    attackBonus: 3,
    defenseBonus: 2,
    passive: { comprehension: 3 },
  },
  {
    id: 'tre_turtle_shell',
    name: '玄龟甲',
    grade: '黄',
    description: '玄龟遗甲，坚不可摧。防御 +5，根骨 +3。',
    defenseBonus: 5,
    passive: { physique: 3 },
  },
  {
    id: 'tre_mirror',
    name: '照心镜',
    grade: '玄',
    description: '镜中映出本心，助人渡劫。防御 +4，心境 +5，突破成功率 +4%。',
    defenseBonus: 4,
    passive: { mood: 5 },
    breakthroughBonus: 4,
  },
  {
    id: 'tre_flame_pearl',
    name: '离火珠',
    grade: '玄',
    description: '内蕴离火之精。攻击 +7，悟性 +3。',
    attackBonus: 7,
    passive: { comprehension: 3 },
  },
  {
    id: 'tre_star_sword',
    name: '星陨剑',
    grade: '地',
    description: '天外陨铁所铸，剑鸣如星落。攻击 +12，气运 +4。',
    attackBonus: 12,
    passive: { luck: 4 },
  },
  {
    id: 'tre_heaven_armor',
    name: '紫霞天甲',
    grade: '天',
    description: '紫霞织就的护体仙甲。防御 +14，根骨 +6，突破成功率 +5%。',
    defenseBonus: 14,
    passive: { physique: 6 },
    breakthroughBonus: 5,
  },
];

/** 灵兽（6）：拥有即生效，护主可挡一次致命伤 */
export const SPIRIT_BEASTS: SpiritBeast[] = [
  {
    id: 'beast_fox',
    name: '雪狐',
    grade: '凡',
    description: '通人性的雪狐，常伴左右。气运 +4。',
    passive: { luck: 4 },
  } as SpiritBeast & { grade: ItemGrade },
  {
    id: 'beast_crane',
    name: '灵鹤',
    grade: '黄',
    description: '灵鹤清鸣，心境澄明。心境 +5，突破成功率 +2%。',
    passive: { mood: 5 },
    breakthroughBonus: 2,
  } as SpiritBeast & { grade: ItemGrade; breakthroughBonus?: number },
  {
    id: 'beast_tiger',
    name: '赤瞳灵虎',
    grade: '黄',
    description: '赤瞳灵虎，护主心切。每场战斗可替你挡下一次致命伤。',
    shieldOnce: true,
    passive: { physique: 3 },
  },
  {
    id: 'beast_tortoise',
    name: '玄冥龟',
    grade: '玄',
    description: '玄冥老龟，甲厚如城。防御 +4，每场战斗可挡一次致命伤。',
    shieldOnce: true,
    passive: { physique: 4 },
  },
  {
    id: 'beast_qilin',
    name: '墨玉麒麟',
    grade: '地',
    description: '墨玉麒麟，祥瑞之兽。气运 +8，每场战斗可挡一次致命伤。',
    shieldOnce: true,
    passive: { luck: 8 },
  },
  {
    id: 'beast_phoenix',
    name: '青鸾',
    grade: '天',
    description: '青鸾涅槃，生机不绝。心境 +6、悟性 +4，每场战斗可挡一次致命伤。',
    shieldOnce: true,
    passive: { mood: 6, comprehension: 4 },
  },
];

/** 丹药（6）：战斗内 / 平时服用 */
export type PillUse = 'combat' | 'daily' | 'both';

export interface PillDef {
  id: string;
  name: string;
  grade: ItemGrade;
  description: string;
  use: PillUse;
  price: number;
  /** 战斗内效果 */
  combatEffect?: { heal?: number; mana?: number };
  /** 平时效果 */
  dailyEffect?: {
    heartDemon?: number;
    cultivationRatio?: number;
    maxHp?: number;
    breakthroughBonus?: number;
    mood?: number;
  };
}

export const PILLS: PillDef[] = [
  {
    id: 'pill_heal',
    name: '回春丹',
    grade: '凡',
    description: '战斗中回复 35 点气血。',
    use: 'combat',
    price: 24,
    combatEffect: { heal: 35 },
  },
  {
    id: 'pill_mana',
    name: '聚气丹',
    grade: '凡',
    description: '战斗中回复 2 点灵力。',
    use: 'combat',
    price: 24,
    combatEffect: { mana: 2 },
  },
  {
    id: 'pill_calm',
    name: '清心丹',
    grade: '黄',
    description: '平时服用：心魔 -10，心境 +2。',
    use: 'daily',
    price: 60,
    dailyEffect: { heartDemon: -10, mood: 2 },
  },
  {
    id: 'pill_gather',
    name: '聚灵丹',
    grade: '黄',
    description: '平时服用：修为 + 当前境界上限的 6%。',
    use: 'daily',
    price: 90,
    dailyEffect: { cultivationRatio: 0.06 },
  },
  {
    id: 'pill_dragon_blood',
    name: '龙血丹',
    grade: '玄',
    description: '平时服用：气血上限 +15，气血回满。',
    use: 'daily',
    price: 240,
    dailyEffect: { maxHp: 15 },
  },
  {
    id: 'pill_breakthrough',
    name: '破境丹',
    grade: '地',
    description: '平时服用：下一次突破成功率 +8%（突破后消耗）。',
    use: 'daily',
    price: 900,
    dailyEffect: { breakthroughBonus: 8 },
  },
];

export const PILL_BY_ID: Record<string, PillDef> = Object.fromEntries(PILLS.map((p) => [p.id, p]));
export const TECHNIQUE_BY_ID: Record<string, Technique> = Object.fromEntries(TECHNIQUES.map((t) => [t.id, t]));
export const TREASURE_BY_ID: Record<string, Treasure> = Object.fromEntries(TREASURES.map((t) => [t.id, t]));
export const BEAST_BY_ID: Record<string, SpiritBeast> = Object.fromEntries(SPIRIT_BEASTS.map((b) => [b.id, b]));

/** 坊市商品：type + id */
export type ShopKind = 'technique' | 'treasure' | 'beast' | 'pill';

export interface ShopEntry {
  kind: ShopKind;
  id: string;
  name: string;
  grade: ItemGrade;
  price: number;
  /** 可重复购买（丹药） */
  repeatable: boolean;
  /** 商品说明（来自物品定义） */
  description: string;
}

export function shopEntries(): ShopEntry[] {
  const list: ShopEntry[] = [];
  for (const t of TECHNIQUES) {
    list.push({ kind: 'technique', id: t.id, name: t.name, grade: t.grade, price: Math.round(GRADE_PRICE[t.grade] * 1.1), repeatable: false, description: t.description });
  }
  for (const t of TREASURES) {
    list.push({ kind: 'treasure', id: t.id, name: t.name, grade: t.grade, price: Math.round(GRADE_PRICE[t.grade] * 1.3), repeatable: false, description: t.description });
  }
  for (const b of SPIRIT_BEASTS) {
    const grade = (b as SpiritBeast & { grade?: ItemGrade }).grade ?? '凡';
    list.push({ kind: 'beast', id: b.id, name: b.name, grade, price: Math.round(GRADE_PRICE[grade] * 1.5), repeatable: false, description: b.description });
  }
  for (const p of PILLS) {
    list.push({ kind: 'pill', id: p.id, name: p.name, grade: p.grade, price: p.price, repeatable: true, description: p.description });
  }
  return list;
}

/** 敌人模板（遭遇战 / 事件战斗用） */
export interface EnemyTemplate {
  id: string;
  name: string;
  kind: 'beast' | 'rogue' | 'cultivator';
  /** 攻击倍率（相对基准） */
  attackScale: number;
  /** 气血倍率 */
  hpScale: number;
  /** 额外奖励倍率 */
  rewardScale: number;
}

export const ENEMY_TEMPLATES: EnemyTemplate[] = [
  { id: 'enemy_wolf', name: '荒山妖狼', kind: 'beast', attackScale: 1.0, hpScale: 1.0, rewardScale: 1.0 },
  { id: 'enemy_boar', name: '铁背妖猪', kind: 'beast', attackScale: 0.9, hpScale: 1.25, rewardScale: 1.05 },
  { id: 'enemy_rogue', name: '拦路劫修', kind: 'rogue', attackScale: 1.05, hpScale: 0.95, rewardScale: 1.15 },
  { id: 'enemy_cultivator', name: '斗法修士', kind: 'cultivator', attackScale: 1.1, hpScale: 1.0, rewardScale: 1.2 },
  { id: 'enemy_guard', name: '秘境守卫', kind: 'cultivator', attackScale: 1.15, hpScale: 1.1, rewardScale: 1.3 },
];

export const ENEMY_BY_ID: Record<string, EnemyTemplate> = Object.fromEntries(ENEMY_TEMPLATES.map((e) => [e.id, e]));

export function pillDef(id: string): PillDef | undefined {
  return PILL_BY_ID[id];
}
