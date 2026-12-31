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
}

/** 讨伐魔君的额外奖励（随境界成长；妖丹×2 与破境丹×1 由上层发放） */
export function bossReward(state: GameState): BossReward {
  const r = state.character.realmIndex;
  return { stones: 60 + r * 10, cultivation: 25 + r * 5 };
}
