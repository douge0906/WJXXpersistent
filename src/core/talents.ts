// 万劫问仙 · 天赋（P7 轮回与长线）
// 纯数据 + 纯函数：天赋定义、随机抽取、效果聚合。
import type { Talent, TalentId } from './types';

/** 天赋池：10 个，正负/条件型兼有，单世最多携带 2 个 */
export const TALENTS: Talent[] = [
  {
    id: 'tian_cong',
    name: '天生聪慧',
    description: '悟性过人，修炼效率 +8%。',
    weight: 12,
    effects: { cultivationMult: 1.08 },
  },
  {
    id: 'tian_ti',
    name: '天生神力',
    description: '气血上限 +15%，根骨 +5。',
    weight: 12,
    effects: { maxHpMult: 1.15, physique: 5 },
  },
  {
    id: 'tian_yun',
    name: '福星高照',
    description: '气运 +8，逢凶化吉。',
    weight: 12,
    effects: { luck: 8 },
  },
  {
    id: 'tian_xin',
    name: '心境通明',
    description: '心境 +8，突破成功率 +5%。',
    weight: 11,
    effects: { mood: 8, breakthroughBonus: 5 },
  },
  {
    id: 'tian_shuang',
    name: '灵根亲和',
    description: '灵根修炼速度 ×1.1。',
    weight: 8,
    effects: { rootSpeedMult: 1.1 },
  },
  {
    id: 'tian_jian',
    name: '剑骨天成',
    description: '战斗攻击 +10%。',
    weight: 9,
    effects: { attackMult: 1.1 },
  },
  {
    id: 'tian_fan',
    name: '五行亲和',
    description: '地格灵气加成 +10%。',
    weight: 9,
    effects: { qiMult: 1.1 },
  },
  {
    id: 'tian_zai',
    name: '灾星入命',
    description: '气运 -8，但每次检定失败补偿 3 点修为。',
    weight: 7,
    effects: { luck: -8, failCultivation: 3 },
  },
  {
    id: 'tian_li',
    name: '天生灵体',
    description: '每世首次身死（寿元/心魔）可免死一次。',
    weight: 5,
    effects: { deathSave: 1 },
  },
  {
    id: 'tian_jue',
    name: '大器晚成',
    description: '40 岁后修炼效率 +15%。',
    weight: 8,
    effects: { lateBloomAge: 40, lateBloomMult: 1.15 },
  },
];

export const TALENT_BY_ID: Record<string, Talent> = Object.fromEntries(TALENTS.map((t) => [t.id, t]));

/** 供引擎加权抽取使用的天赋权重表（与 TALENTS 顺序一致） */
export const TALENT_WEIGHTS = TALENTS.map((t) => ({ id: t.id as string, weight: t.weight }));

/** 天赋聚合效果（多个天赋叠加：乘区相乘，加区相加） */
export interface TalentEffects {
  cultivationMult: number;
  maxHpMult: number;
  attackMult: number;
  breakthroughBonus: number;
  luck: number;
  physique: number;
  mood: number;
  comprehension: number;
  qiMult: number;
  deathSave: number;
  lateBloomAge: number;
  lateBloomMult: number;
  failCultivation: number;
  rootSpeedMult: number;
}

export function emptyTalentEffects(): TalentEffects {
  return {
    cultivationMult: 1,
    maxHpMult: 1,
    attackMult: 1,
    breakthroughBonus: 0,
    luck: 0,
    physique: 0,
    mood: 0,
    comprehension: 0,
    qiMult: 1,
    deathSave: 0,
    lateBloomAge: 0,
    lateBloomMult: 1,
    failCultivation: 0,
    rootSpeedMult: 1,
  };
}

export function aggregateTalentEffects(talentIds: string[] | undefined): TalentEffects {
  const acc = emptyTalentEffects();
  if (!talentIds || talentIds.length === 0) return acc;
  for (const id of talentIds) {
    const t = TALENT_BY_ID[id];
    if (!t) continue;
    const e = t.effects;
    if (e.cultivationMult) acc.cultivationMult *= e.cultivationMult;
    if (e.maxHpMult) acc.maxHpMult *= e.maxHpMult;
    if (e.attackMult) acc.attackMult *= e.attackMult;
    if (e.breakthroughBonus) acc.breakthroughBonus += e.breakthroughBonus;
    if (e.luck) acc.luck += e.luck;
    if (e.physique) acc.physique += e.physique;
    if (e.mood) acc.mood += e.mood;
    if (e.comprehension) acc.comprehension += e.comprehension;
    if (e.qiMult) acc.qiMult *= e.qiMult;
    if (e.deathSave) acc.deathSave += e.deathSave;
    if (e.lateBloomAge) acc.lateBloomAge = Math.max(acc.lateBloomAge, e.lateBloomAge);
    if (e.lateBloomMult) acc.lateBloomMult *= e.lateBloomMult;
    if (e.failCultivation) acc.failCultivation += e.failCultivation;
    if (e.rootSpeedMult) acc.rootSpeedMult *= e.rootSpeedMult;
  }
  return acc;
}

/** 天赋显示摘要（角色创建/左栏用） */
export function talentSummary(talentIds: string[] | undefined): string {
  if (!talentIds || talentIds.length === 0) return '无';
  return talentIds
    .map((id) => TALENT_BY_ID[id]?.name ?? id)
    .join('、');
}

/** 随机抽取 n 个不重复天赋（确定性 RNG 由调用方提供 next 函数） */
export function rollTalents(
  next: () => number,
  count: number,
): string[] {
  const pool = TALENTS.map((t) => ({ t, weight: t.weight }));
  const picked: string[] = [];
  const n = Math.max(0, Math.min(count, TALENTS.length));
  for (let i = 0; i < n; i++) {
    const total = pool.reduce((a, b) => a + b.weight, 0);
    let r = next() * total;
    let idx = 0;
    for (let j = 0; j < pool.length; j++) {
      r -= pool[j].weight;
      if (r < 0) {
        idx = j;
        break;
      }
    }
    picked.push(pool[idx].t.id);
    pool.splice(idx, 1);
  }
  return picked;
}

export function isTalentId(id: string): id is TalentId {
  return Boolean(TALENT_BY_ID[id]);
}
