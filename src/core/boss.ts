// 万劫问仙 · 魔君（Boss）规则：命名、出现判定、讨伐奖励与强度常量
import type { EnemyKind } from './combat';
import type { GameState } from './types';
import type { Rng } from './rng';

export const BOSS_HP_MULT = 6;
export const BOSS_DAMAGE_MULT = 1.6;
export const BOSS_AOE_COOLDOWN = 6;
export const BOSS_AOE_RADIUS = 3.5;
export const BOSS_AOE_DAMAGE_MULT = 1.2;
export const BOSS_SUMMON_KINDS: EnemyKind[] = ['ghost', 'puppet'];
export const BOSS_ENRAGE_HP = 0.3;
export const BOSS_FRENZY_HP = 0.1;
export const BOSS_ENRAGE_DAMAGE_MULT = 1.5;
export const BOSS_FRENZY_DAMAGE_MULT = 1.8;
export const BOSS_ENRAGE_SPEED_MULT = 1.4;
export const BOSS_FRENZY_SPEED_MULT = 1.3;
export const BOSS_AOE_COOLDOWN_ENRAGED = 4;
export const BOSS_AOE_COOLDOWN_FRENZY = 3;
export const BOSS_AOE_RADIUS_ENRAGED = 4.5;
export const BOSS_AOE_RADIUS_FRENZY = 5;
export const BOSS_ENRAGE_REWARD_MULT = 1.5;

export const BOSS_NAMES: Partial<Record<EnemyKind, string>> = {
  demonLord: '罗睺',
  ghost: '幽姬',
  puppet: '无相',
};

export function bossName(kind: EnemyKind): string {
  return `魔君·${BOSS_NAMES[kind] ?? '噬天'}`;
}

export interface BossRoll {
  boss: boolean;
  kind: EnemyKind;
}

/** 魔君降临判定：秘境高境界 / 遗迹中境界才有缘得见 */
export function rollBoss(state: GameState, poiKind: string, rng: Rng): BossRoll {
  const realm = state.character.realmIndex;
  if (poiKind === 'secret') {
    if (realm >= 4 && rng.chance(0.3)) return { boss: true, kind: 'demonLord' };
    if (realm >= 2 && rng.chance(0.12)) return { boss: true, kind: 'ghost' };
  } else if (poiKind === 'ruin') {
    if (realm >= 3 && rng.chance(0.18)) return { boss: true, kind: 'demonLord' };
  }
  return { boss: false, kind: 'demonLord' };
}

export interface BossReward {
  stones: number;
  cultivation: number;
  /** 魔君专属掉落（按魔君种类：罗睺→魔君残魂、幽姬→镇魂玉、无相→傀儡芯核；狂暴时残魂/镇魂玉加成） */
  items: Array<{ id: string; count: number }>;
}

export const BOSS_DROP_NAMES: Record<string, string> = {
  boss_soul: '魔君残魂',
  ghost_jade: '镇魂玉',
  puppet_core: '傀儡芯核',
};

/** 讨伐魔君的额外奖励（随境界成长；妖丹×2 与破境丹×1 由上层发放） */
export function bossReward(state: GameState, enraged = false, kind: EnemyKind = 'demonLord'): BossReward {
  const r = state.character.realmIndex;
  const mult = enraged ? BOSS_ENRAGE_REWARD_MULT : 1;
  const items =
    kind === 'ghost'
      ? [{ id: 'ghost_jade', count: enraged ? 3 : 2 }]
      : kind === 'puppet'
        ? [{ id: 'puppet_core', count: 1 }]
        : [{ id: 'boss_soul', count: enraged ? 2 : 1 }];
  return { stones: Math.round((60 + r * 10) * mult), cultivation: Math.round((25 + r * 5) * mult), items };
}

/** 狂暴阶段（0 常态 / 1 狂暴 / 2 嗜血）对应的伤害倍率 */
export function bossTierDamageMult(tier: number): number {
  return tier >= 2 ? BOSS_FRENZY_DAMAGE_MULT : tier >= 1 ? BOSS_ENRAGE_DAMAGE_MULT : 1;
}

export function bossTierAoeCooldown(tier: number): number {
  return tier >= 2 ? BOSS_AOE_COOLDOWN_FRENZY : tier >= 1 ? BOSS_AOE_COOLDOWN_ENRAGED : BOSS_AOE_COOLDOWN;
}

export function bossTierAoeRadius(tier: number): number {
  return tier >= 2 ? BOSS_AOE_RADIUS_FRENZY : tier >= 1 ? BOSS_AOE_RADIUS_ENRAGED : BOSS_AOE_RADIUS;
}
