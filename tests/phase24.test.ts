// 阶段 24：宗门领地战（出征夺地 / 每日产出收取 / 冷却）
import { describe, expect, it } from 'vitest';
import { createNewGame } from '../src/core/game';
import { rollCharacter } from '../src/core/character';
import { ensureArts } from '../src/core/arts';
import {
  TERRITORIES, TERRITORY_DAY_MS, attackTerritory, collectTerritory,
  ensureSectTerritories, joinSect, territoryAccruedDays, territoryDefense, territoryPending,
} from '../src/core/sect';
import { loadGameFromSlot, saveGameToSlot, setActiveSlot } from '../src/core/save';
import { simulate } from '../src/sim/simulate';

function freshState(seed = 42) {
  const { state } = createNewGame(rollCharacter(seed), seed);
  state.character.goldenFinger = 'pig';
  ensureArts(state);
  state.character.spiritStones = 999;
  return state;
}

function joinedState(seed = 42) {
  const s = freshState(seed);
  expect(joinSect(s, 'qingyun').ok).toBe(true);
  return s;
}

describe('阶段 24 环境清理', () => {
  it('占位对齐', () => {
    expect(true).toBe(true);
  });
});

describe('领地目录与防务', () => {
  it('六块无主之地且防务随境界上升', () => {
    expect(TERRITORIES.map((t) => t.id)).toEqual(['vein', 'herb', 'market', 'den', 'ruin', 'secret']);
    const s = joinedState();
    expect(territoryDefense(s, 'vein')).toBe(120);
    s.character.realmIndex = 5;
    expect(territoryDefense(s, 'vein')).toBe(195);
    expect(territoryDefense(s, 'nope')).toBe(0);
  });
});

describe('出征夺地', () => {
  it('未入宗门不可出征', () => {
    const s = freshState();
    expect(attackTerritory(s, 'vein').ok).toBe(false);
  });

  it('战力压制时夺下领地并记入治下', () => {
    const s = joinedState();
    s.character.attributes = { physique: 99, comprehension: 99, luck: 99, mind: 99 };
    s.character.realmIndex = 9;
    const res = attackTerritory(s, 'vein');
    expect(res.ok).toBe(true);
    expect(ensureSectTerritories(s), undefined).toBeUndefined();
    expect(s.sect?.territoriesHeld).toContain('vein');
    // 已掌控不可再战
    s.playTimeMs += 60000;
    expect(attackTerritory(s, 'vein').msg).toContain('治下');
  });

  it('弱小战力挑战秘境必败且不入治', () => {
    const s = joinedState();
    s.character.attributes = { physique: 20, comprehension: 20, luck: 20, mind: 20 };
    s.character.realmIndex = 0;
    const res = attackTerritory(s, 'secret');
    expect(res.ok).toBe(false);
    expect(s.sect?.territoriesHeld ?? []).not.toContain('secret');
  });

  it('出征冷却：战后 45 息内再战被拒', () => {
    const s = joinedState();
    s.character.attributes = { physique: 99, comprehension: 99, luck: 99, mind: 99 };
    s.character.realmIndex = 9;
    expect(attackTerritory(s, 'vein').ok).toBe(true);
    expect(attackTerritory(s, 'herb').msg).toContain('方歇');
    s.playTimeMs += 46000;
    expect(attackTerritory(s, 'herb').ok).toBe(true);
  });
});

describe('收益收取', () => {
  it('按日产出累积、封顶七日、收取后清零一日', () => {
    const s = joinedState();
    ensureSectTerritories(s);
    s.sect!.territoriesHeld = ['vein', 'herb'];
    s.sect!.territoryLastCollectAt = s.playTimeMs;
    expect(territoryPending(s)).toBe(0);
    expect(collectTerritory(s).ok).toBe(false);
    s.playTimeMs += 3 * TERRITORY_DAY_MS;
    expect(territoryAccruedDays(s)).toBe(3);
    expect(territoryPending(s)).toBe(3 * (30 + 42));
    const before = s.character.spiritStones;
    const res = collectTerritory(s);
    expect(res.ok).toBe(true);
    expect(s.character.spiritStones - before).toBe(216);
    expect(territoryPending(s)).toBe(0);
    // 封顶七日
    s.playTimeMs += 30 * TERRITORY_DAY_MS;
    expect(territoryAccruedDays(s)).toBe(7);
    expect(territoryPending(s)).toBe(7 * 72);
  });
});

describe('领地存档与模拟', () => {
  it('治下领地随存档往返', () => {
    const store = new Map<string, string>();
    (globalThis as unknown as { localStorage: unknown }).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, String(v)),
      removeItem: (k: string) => void store.delete(k),
    };
    const s = joinedState();
    ensureSectTerritories(s);
    s.sect!.territoriesHeld = ['vein', 'market'];
    setActiveSlot(2);
    expect(saveGameToSlot(2, s)).toBe(true);
    const loaded = loadGameFromSlot(2);
    expect(loaded?.sect?.territoriesHeld).toEqual(['vein', 'market']);
  });

  it('模拟器出征夺地且哈希可复现', async () => {
    const opts = { games: 10, seed: 20261231, yearsPerStep: 3, maxSteps: 2500 };
    const a = await simulate(opts);
    const b = await simulate(opts);
    expect(a.summary.hash).toBe(b.summary.hash);
    expect(a.summary.totals.territoryWins + a.summary.totals.territoryStones).toBeGreaterThan(0);
  }, 60000);
});
