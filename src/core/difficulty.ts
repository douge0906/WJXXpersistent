// 万劫问仙 · 战斗难度档位（纯逻辑，不依赖渲染与 DOM）
// 难度影响敌人气血 / 伤害、精英出现概率与战斗奖励倍率。

export type DifficultyId = 'easy' | 'normal' | 'hard' | 'nightmare';

export interface DifficultyDef {
  id: DifficultyId;
  name: string;
  desc: string;
  /** 敌人气血倍率 */
  enemyHp: number;
  /** 敌人伤害倍率 */
  enemyDamage: number;
  /** 精英敌人出现概率（0–1） */
  eliteChance: number;
  /** 战斗奖励（灵石 / 修为）倍率 */
  rewardMult: number;
  color: string;
}

export const DIFFICULTIES: DifficultyDef[] = [
  {
    id: 'easy',
    name: '轻松',
    desc: '敌人较弱，不会出现精英，适合初入仙途、熟悉玩法。',
    enemyHp: 0.8,
    enemyDamage: 0.8,
    eliteChance: 0,
    rewardMult: 1,
    color: '#6fbf8a',
  },
  {
    id: 'normal',
    name: '标准',
    desc: '天地常理，敌我相当，偶遇精英。',
    enemyHp: 1,
    enemyDamage: 1,
    eliteChance: 0.12,
    rewardMult: 1,
    color: '#c9a227',
  },
  {
    id: 'hard',
    name: '艰难',
    desc: '强敌环伺，精英频出，收获更丰。',
    enemyHp: 2,
    enemyDamage: 1.8,
    eliteChance: 0.4,
    rewardMult: 1.25,
    color: '#e08a3a',
  },
  {
    id: 'nightmare',
    name: '炼狱',
    desc: '魔涨道消，敌人成倍强悍、精英遍地，每一步都是生死；战利品也最为丰厚。',
    enemyHp: 3,
    enemyDamage: 2.5,
    eliteChance: 0.8,
    rewardMult: 1.6,
    color: '#d04a4a',
  },
];

export const DEFAULT_DIFFICULTY: DifficultyId = 'normal';

/** 精英敌人加成 */
export const ELITE_HP_MULT = 1.8;
export const ELITE_DAMAGE_MULT = 1.4;
export const ELITE_REWARD_MULT = 1.6;

export const DIFFICULTY_IDS: DifficultyId[] = ['easy', 'normal', 'hard', 'nightmare'];

export function normalizeDifficulty(id: unknown): DifficultyId {
  return DIFFICULTY_IDS.includes(id as DifficultyId) ? (id as DifficultyId) : DEFAULT_DIFFICULTY;
}

export function difficultyDef(id: DifficultyId | string | undefined): DifficultyDef {
  return DIFFICULTIES.find((d) => d.id === id) ?? DIFFICULTIES[1];
}

export function difficultyLabel(id: DifficultyId | string | undefined): string {
  return difficultyDef(id).name;
}

export interface DifficultySpawnOptions {
  hpMult: number;
  damageMult: number;
  eliteChance: number;
}

export function difficultySpawnOptions(id: DifficultyId | string | undefined): DifficultySpawnOptions {
  const d = difficultyDef(id);
  return { hpMult: d.enemyHp, damageMult: d.enemyDamage, eliteChance: d.eliteChance };
}

export function difficultyRewardMult(id: DifficultyId | string | undefined): number {
  return difficultyDef(id).rewardMult;
}
