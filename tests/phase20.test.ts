// 阶段 20：魔君（Boss）—— 命名/强度、降临判定、范围技与召唤、讨伐奖励、模拟集成
import { describe, expect, it } from 'vitest';
import { createCombatState, createEnemy, spawnEnemies, tickCombat, ENEMY_BASE } from '../src/core/combat';
import {
  BOSS_AOE_COOLDOWN,
  BOSS_DAMAGE_MULT,
  BOSS_HP_MULT,
  BOSS_SUMMON_KINDS,
  bossName,
  bossReward,
  rollBoss,
} from '../src/core/boss';
import { createNewGame } from '../src/core/game';
import { rollCharacter } from '../src/core/character';
import { createRng } from '../src/core/rng';
import { simulate, simulateCombat } from '../src/sim/simulate';
import type { GameState } from '../src/core/types';

function makeState(seed = 7): GameState {
  const { state } = createNewGame(rollCharacter(seed), seed);
  return state;
}

describe('阶段 20：魔君目录与强度', () => {
  it('魔君命名：魔君·罗睺/幽姬/无相，未知种类兜底噬天', () => {
    expect(bossName('demonLord')).toBe('魔君·罗睺');
    expect(bossName('ghost')).toBe('魔君·幽姬');
    expect(bossName('puppet')).toBe('魔君·无相');
    expect(bossName('wolf')).toBe('魔君·噬天');
  });

  it('createEnemy 魔君：气血×6、伤害×1.6、名字与标记正确', () => {
    const rng = createRng(42);
    const normal = createEnemy('demonLord', 0, 0, 4, rng);
    const boss = createEnemy('demonLord', 0, 0, 4, rng, undefined, { boss: true });
    expect(boss.boss).toBe(true);
    expect(boss.name).toBe('魔君·罗睺');
    expect(boss.hp).toBe(Math.round(ENEMY_BASE.demonLord.hp * (1 + 4 * 0.35) * BOSS_HP_MULT));
    expect(boss.damage).toBe(Math.round(normal.damage * BOSS_DAMAGE_MULT));
    expect(boss.skillTimer).toBe(BOSS_AOE_COOLDOWN);
    expect(normal.boss).toBeFalsy();
  });

  it('spawnEnemies 魔君只强化首敌且不与精英叠加', () => {
    const rng = createRng(99);
    const list = spawnEnemies(['demonLord', 'ghost'], { x: 0, y: 0 }, 3, rng, { boss: true, eliteChance: 1 });
    expect(list[0].boss).toBe(true);
    expect(list[0].elite).toBe(false);
    expect(list[1].boss).toBeFalsy();
    expect(list[1].elite).toBe(true);
  });
});

describe('阶段 20：魔君降临判定', () => {
  it('低境界任何地标都不降临', () => {
    const st = makeState(3);
    st.character.realmIndex = 0;
    for (const poi of ['secret', 'ruin', 'den'] as const) {
      for (let seed = 1; seed <= 40; seed++) {
        expect(rollBoss(st, poi, createRng(seed)).boss).toBe(false);
      }
    }
  });

  it('秘境高境界可降临魔君、遗迹中境界亦然，村落从不', () => {
    const st = makeState(3);
    st.character.realmIndex = 5;
    let secretBoss = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const r = rollBoss(st, 'secret', createRng(seed));
      if (r.boss) secretBoss++;
    }
    expect(secretBoss).toBeGreaterThan(0);
    st.character.realmIndex = 3;
    let ruinBoss = 0;
    for (let seed = 1; seed <= 200; seed++) {
      if (rollBoss(st, 'ruin', createRng(seed)).boss) ruinBoss++;
    }
    expect(ruinBoss).toBeGreaterThan(0);
    for (let seed = 1; seed <= 40; seed++) {
      expect(rollBoss(st, 'village', createRng(seed)).boss).toBe(false);
    }
  });
});

describe('阶段 20：魔君范围技与召唤', () => {
  it('范围技冷却归零时爆发：射程内造成伤害并产生爆发事件', () => {
    const st = makeState(11);
    const rng = createRng(5);
    const combat = createCombatState();
    combat.active = true;
    const boss = createEnemy('demonLord', 0, 0, st.character.realmIndex, rng, undefined, { boss: true });
    boss.skillTimer = 0;
    combat.enemies = [boss];
    const tick = tickCombat(combat, { x: 1, y: 0 }, st.character, 0.016, rng);
    expect(tick.damageToPlayer).toBeGreaterThan(0);
    expect(tick.aoeBursts).toHaveLength(1);
    expect(boss.skillTimer).toBe(BOSS_AOE_COOLDOWN);
  });

  it('范围技在射程外不造成伤害，但仍产生爆发事件', () => {
    const st = makeState(11);
    const rng = createRng(5);
    const combat = createCombatState();
    combat.active = true;
    const boss = createEnemy('demonLord', 0, 0, st.character.realmIndex, rng, undefined, { boss: true });
    boss.skillTimer = 0;
    combat.enemies = [boss];
    const tick = tickCombat(combat, { x: 10, y: 0 }, st.character, 0.016, rng);
    expect(tick.damageToPlayer).toBe(0);
    expect(tick.aoeBursts).toHaveLength(1);
  });

  it('半血召唤魔仆：鬼修与傀儡各一，且只召唤一次', () => {
    const st = makeState(13);
    const rng = createRng(8);
    const combat = createCombatState();
    combat.active = true;
    const boss = createEnemy('demonLord', 0, 0, st.character.realmIndex, rng, undefined, { boss: true });
    boss.hp = Math.floor(boss.maxHp * 0.4);
    combat.enemies = [boss];
    const tick1 = tickCombat(combat, { x: 5, y: 0 }, st.character, 0.016, rng);
    expect(tick1.summons.map((m) => m.kind)).toEqual(BOSS_SUMMON_KINDS);
    expect(boss.summoned).toBe(true);
    expect(combat.enemies).toHaveLength(1 + BOSS_SUMMON_KINDS.length);
    const tick2 = tickCombat(combat, { x: 5, y: 0 }, st.character, 0.016, rng);
    expect(tick2.summons).toHaveLength(0);
  });
});

describe('阶段 20：讨伐奖励与模拟集成', () => {
  it('讨伐奖励随境界成长', () => {
    const st = makeState(17);
    st.character.realmIndex = 3;
    expect(bossReward(st)).toEqual(expect.objectContaining({ stones: 90, cultivation: 40 }));
    st.character.realmIndex = 8;
    expect(bossReward(st)).toEqual(expect.objectContaining({ stones: 140, cultivation: 65 }));
  });

  it('模拟战斗：魔君可被讨伐且计入 bossKills', () => {
    let bossWins = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const st = makeState(seed);
      st.character.realmIndex = 8;
      st.character.attributes = { physique: 99, comprehension: 99, luck: 99, mind: 99 };
      st.character.hp = 99999;
      st.character.maxHp = 99999;
      st.character.mp = 99999;
      st.character.maxMp = 99999;
      const res = simulateCombat(st, ['demonLord'], createRng(seed * 31 + 7));
      if (res.won && res.bossKills === 1) bossWins++;
    }
    expect(bossWins).toBeGreaterThan(0);
  });

  it('全量模拟集成：bossKills 纳入统计且同种子哈希可复现', async () => {
    const a = await simulate({ games: 10, seed: 20261231 });
    const b = await simulate({ games: 10, seed: 20261231 });
    expect(a.summary.hash).toBe(b.summary.hash);
    expect(a.summary.totals.bossKills).toBeGreaterThanOrEqual(0);
  });
});
