// 阶段 21：魔君二阶段（狂暴/嗜血）—— 阶段触发、速度与伤害变化、范围技加速、奖励加成、模拟集成
import { describe, expect, it } from 'vitest';
import { createCombatState, createEnemy, tickCombat, type CombatState, type EnemyState } from '../src/core/combat';
import {
  BOSS_AOE_COOLDOWN_ENRAGED,
  BOSS_AOE_RADIUS,
  BOSS_ENRAGE_DAMAGE_MULT,
  BOSS_ENRAGE_SPEED_MULT,
  BOSS_FRENZY_DAMAGE_MULT,
  BOSS_FRENZY_SPEED_MULT,
  bossReward,
  bossTierAoeCooldown,
  bossTierAoeRadius,
  bossTierDamageMult,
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

function makeBossCombat(seed = 5): { st: GameState; combat: CombatState; boss: EnemyState; rng: ReturnType<typeof createRng> } {
  const st = makeState(seed);
  const rng = createRng(seed * 13 + 1);
  const combat = createCombatState();
  combat.active = true;
  const boss = createEnemy('demonLord', 0, 0, st.character.realmIndex, rng, undefined, { boss: true });
  combat.enemies = [boss];
  return { st, combat, boss, rng };
}

describe('阶段 21：狂暴阶段参数', () => {
  it('阶段倍率表：伤害 1/1.5/1.8、范围技冷却 6/4/3、半径 3.5/4.5/5', () => {
    expect(bossTierDamageMult(0)).toBe(1);
    expect(bossTierDamageMult(1)).toBe(BOSS_ENRAGE_DAMAGE_MULT);
    expect(bossTierDamageMult(2)).toBe(BOSS_FRENZY_DAMAGE_MULT);
    expect(bossTierAoeCooldown(0)).toBe(6);
    expect(bossTierAoeCooldown(1)).toBe(BOSS_AOE_COOLDOWN_ENRAGED);
    expect(bossTierAoeCooldown(2)).toBe(3);
    expect(bossTierAoeRadius(0)).toBe(BOSS_AOE_RADIUS);
    expect(bossTierAoeRadius(1)).toBe(4.5);
    expect(bossTierAoeRadius(2)).toBe(5);
  });

  it('新生成的魔君处于常态（enrageTier 为 0/未设置）', () => {
    const { boss } = makeBossCombat();
    expect(boss.enrageTier ?? 0).toBe(0);
    expect(boss.name).toBe('魔君·罗睺');
  });
});

describe('阶段 21：狂暴与嗜血触发', () => {
  it('气血降至 30% 以下进入狂暴：改名、增速、产生事件', () => {
    const { st, combat, boss, rng } = makeBossCombat();
    const speedBefore = boss.speed;
    boss.hp = Math.floor(boss.maxHp * 0.25);
    const tick = tickCombat(combat, { x: 5, y: 0 }, st.character, 0.016, rng);
    expect(tick.enrages).toHaveLength(1);
    expect(tick.enrages[0].tier).toBe(1);
    expect(boss.enrageTier).toBe(1);
    expect(boss.name).toBe('狂暴·魔君·罗睺');
    expect(boss.speed).toBeCloseTo(speedBefore * BOSS_ENRAGE_SPEED_MULT, 5);
  });

  it('气血降至 10% 以下直接嗜血：改名并再次增速', () => {
    const { st, combat, boss, rng } = makeBossCombat();
    const speedBefore = boss.speed;
    boss.hp = Math.floor(boss.maxHp * 0.05);
    const tick = tickCombat(combat, { x: 5, y: 0 }, st.character, 0.016, rng);
    expect(tick.enrages.map((e) => e.tier)).toEqual([2]);
    expect(boss.enrageTier).toBe(2);
    expect(boss.name).toBe('嗜血·魔君·罗睺');
    expect(boss.speed).toBeCloseTo(speedBefore * BOSS_FRENZY_SPEED_MULT, 5);
  });

  it('阶段只触发一次：狂暴后不再重复，嗜血亦然', () => {
    const { st, combat, boss, rng } = makeBossCombat();
    boss.hp = Math.floor(boss.maxHp * 0.25);
    tickCombat(combat, { x: 5, y: 0 }, st.character, 0.016, rng);
    const again = tickCombat(combat, { x: 5, y: 0 }, st.character, 0.016, rng);
    expect(again.enrages).toHaveLength(0);
    expect(boss.name).toBe('狂暴·魔君·罗睺');
    boss.hp = Math.floor(boss.maxHp * 0.05);
    const frenzy = tickCombat(combat, { x: 5, y: 0 }, st.character, 0.016, rng);
    expect(frenzy.enrages.map((e) => e.tier)).toEqual([2]);
    const again2 = tickCombat(combat, { x: 5, y: 0 }, st.character, 0.016, rng);
    expect(again2.enrages).toHaveLength(0);
    expect(boss.name).toBe('嗜血·魔君·罗睺');
  });
});

describe('阶段 21：狂暴后的战斗变化与奖励', () => {
  it('狂暴魔君范围技冷却缩短为 4 秒', () => {
    const { st, combat, boss, rng } = makeBossCombat();
    boss.enrageTier = 1;
    boss.skillTimer = 0;
    const tick = tickCombat(combat, { x: 10, y: 0 }, st.character, 0.016, rng);
    expect(tick.aoeBursts).toHaveLength(1);
    expect(boss.skillTimer).toBe(BOSS_AOE_COOLDOWN_ENRAGED);
  });

  it('狂暴魔君普攻伤害高于常态（同种子对照）', () => {
    const run = (tier: number): number => {
      const { st, combat, boss, rng } = makeBossCombat(21);
      boss.enrageTier = tier;
      boss.attackTimer = 0;
      const tick = tickCombat(combat, { x: 1, y: 0 }, st.character, 0.016, rng);
      return tick.damageToPlayer;
    };
    const normalDmg = run(0);
    const enragedDmg = run(1);
    expect(normalDmg).toBeGreaterThan(0);
    expect(enragedDmg).toBeGreaterThan(normalDmg);
  });

  it('狂暴讨伐奖励 ×1.5', () => {
    const st = makeState(9);
    st.character.realmIndex = 3;
    expect(bossReward(st)).toEqual(expect.objectContaining({ stones: 90, cultivation: 40 }));
    expect(bossReward(st, true)).toEqual(expect.objectContaining({ stones: 135, cultivation: 60 }));
  });
});

describe('阶段 21：模拟集成', () => {
  it('模拟战斗中可观察到魔君进入狂暴阶段', () => {
    let enrages = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const st = makeState(seed);
      st.character.realmIndex = 8;
      st.character.attributes = { physique: 99, comprehension: 99, luck: 99, mind: 99 };
      st.character.hp = 99999;
      st.character.maxHp = 99999;
      st.character.mp = 99999;
      st.character.maxMp = 99999;
      const res = simulateCombat(st, ['demonLord'], createRng(seed * 31 + 11));
      enrages += res.bossEnrages;
    }
    expect(enrages).toBeGreaterThan(0);
  });

  it('全量模拟：bossEnrages 纳入统计且同种子哈希可复现', async () => {
    const a = await simulate({ games: 10, seed: 20261231 });
    const b = await simulate({ games: 10, seed: 20261231 });
    expect(a.summary.hash).toBe(b.summary.hash);
    expect(a.summary.totals.bossEnrages).toBeGreaterThanOrEqual(0);
  });
});
