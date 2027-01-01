// 阶段 23：魔君专属掉落（残魂/镇魂玉/傀儡芯核 → 新法宝与坊市）
import { describe, expect, it } from 'vitest';
import { createNewGame } from '../src/core/game';
import { rollCharacter } from '../src/core/character';
import { ITEM_DEFS, QUALITY_MULT, WEAPONS, addItem, ensureArts, forgeAttempt, weaponAttackBonus } from '../src/core/arts';
import { BOSS_DROP_NAMES, bossReward } from '../src/core/boss';
import { sellPriceFor } from '../src/core/market';
import { simulate } from '../src/sim/simulate';

function freshState(seed = 42) {
  const { state } = createNewGame(rollCharacter(seed), seed);
  state.character.goldenFinger = 'pig';
  ensureArts(state);
  return state;
}

describe('阶段 23 环境清理', () => {
  it('占位对齐', () => {
    expect(true).toBe(true);
  });
});

describe('魔君专属掉落', () => {
  it('三种掉落物已登记且有坊市定价', () => {
    expect(ITEM_DEFS.boss_soul.name).toBe('魔君残魂');
    expect(ITEM_DEFS.ghost_jade.name).toBe('镇魂玉');
    expect(ITEM_DEFS.puppet_core.name).toBe('傀儡芯核');
    expect(BOSS_DROP_NAMES.boss_soul).toBe('魔君残魂');
    expect(sellPriceFor('boss_soul')).toBeGreaterThan(0);
    expect(sellPriceFor('ghost_jade')).toBeGreaterThan(0);
    expect(sellPriceFor('puppet_core')).toBeGreaterThan(0);
  });

  it('按魔君种类与狂暴状态产出掉落', () => {
    const s = freshState();
    expect(bossReward(s).items).toEqual([{ id: 'boss_soul', count: 1 }]);
    expect(bossReward(s, true).items).toEqual([{ id: 'boss_soul', count: 2 }]);
    expect(bossReward(s, false, 'ghost').items).toEqual([{ id: 'ghost_jade', count: 2 }]);
    expect(bossReward(s, true, 'ghost').items).toEqual([{ id: 'ghost_jade', count: 3 }]);
    expect(bossReward(s, false, 'puppet').items).toEqual([{ id: 'puppet_core', count: 1 }]);
  });

  it('噬魂剑与傀儡臂可锻造（消耗残魂/芯核）', () => {
    const s = freshState();
    expect(WEAPONS.map((w) => w.id)).toContain('sword_devour');
    expect(WEAPONS.map((w) => w.id)).toContain('puppet_arm');
    // 材料不足不开炉
    expect(forgeAttempt(s, 'sword_devour', [0.5]).ok).toBe(false);
    addItem(s, 'ore_cold', 2);
    addItem(s, 'boss_soul', 1);
    addItem(s, 'core', 1);
    const res = forgeAttempt(s, 'sword_devour', [0.5, 0.5, 0.5]);
    expect(res.ok).toBe(true);
    expect(res.quality).toBe('perfect');
    expect(weaponAttackBonus(s)).toBe(Math.round(22 * QUALITY_MULT.perfect));
    expect(s.inventory['boss_soul'] ?? 0).toBe(0);
  });
});

describe('魔君掉落模拟', () => {
  it('模拟器发放掉落且哈希可复现', async () => {
    const opts = { games: 10, seed: 20261231, yearsPerStep: 3, maxSteps: 2500 };
    const a = await simulate(opts);
    const b = await simulate(opts);
    expect(a.summary.hash).toBe(b.summary.hash);
    expect(a.summary.totals.bossDrops).toBeGreaterThan(0);
  }, 60000);
});
