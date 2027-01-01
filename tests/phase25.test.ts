// 阶段 25：领地防御战（遇袭判定 / 守成缴获 / 失守脱离 / 战力加成）
import { describe, expect, it } from 'vitest';
import { createNewGame } from '../src/core/game';
import { rollCharacter } from '../src/core/character';
import { ensureArts } from '../src/core/arts';
import {
  TERRITORY_DAY_MS, ensureSectTerritories, joinSect,
  territoryRaidCheck, tournamentPower,
} from '../src/core/sect';
import { simulate } from '../src/sim/simulate';

function joinedState(seed = 42) {
  const { state } = createNewGame(rollCharacter(seed), seed);
  state.character.goldenFinger = 'pig';
  ensureArts(state);
  state.character.spiritStones = 999;
  expect(joinSect(state, 'qingyun').ok).toBe(true);
  return state;
}

function strong(state: ReturnType<typeof joinedState>) {
  state.character.attributes = { physique: 99, comprehension: 99, luck: 99, mind: 99 };
  state.character.realmIndex = 9;
}

describe('阶段 25 环境清理', () => {
  it('占位对齐', () => {
    expect(true).toBe(true);
  });
});

describe('遇袭判定门槛', () => {
  it('未入宗门 / 无治下领地时不触发', () => {
    const { state } = createNewGame(rollCharacter(1), 1);
    expect(territoryRaidCheck(state).ok).toBe(false);
    const s = joinedState();
    expect(territoryRaidCheck(s).ok).toBe(false);
  });

  it('冷却一日：同日再判被拒', () => {
    const s = joinedState();
    strong(s);
    ensureSectTerritories(s);
    s.sect!.territoriesHeld = ['vein'];
    expect(territoryRaidCheck(s, { force: true }).ok).toBe(true);
    expect(territoryRaidCheck(s).ok).toBe(false);
    s.playTimeMs += TERRITORY_DAY_MS + 1;
    const res = territoryRaidCheck(s); // 过冷却后允许判定（命中与否均可）
    expect(typeof res.msg).toBe('string');
  });
});

describe('守成与失守', () => {
  it('强守军击退敌袭并缴获三日产出', () => {
    const s = joinedState();
    strong(s);
    ensureSectTerritories(s);
    s.sect!.territoriesHeld = ['vein', 'herb'];
    const before = s.character.spiritStones;
    const res = territoryRaidCheck(s, { force: true });
    expect(res.ok).toBe(true);
    expect(res.repelled).toBe(true);
    expect(res.territoryId).toBe('vein'); // 最弱目标
    expect(s.character.spiritStones - before).toBe(30 * 3);
    expect(s.sect!.territoriesHeld).toContain('vein');
    expect(String(s.flags.territoryRaidMsg)).toContain('击退');
  });

  it('弱守军失守：最弱治下脱离', () => {
    let s = joinedState(11);
    let res = territoryRaidCheck(s, { force: true });
    for (const seed of [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25]) {
      s = joinedState(seed);
      s.character.attributes = { physique: 20, comprehension: 20, luck: 20, mind: 20 };
      s.character.realmIndex = 0;
      ensureSectTerritories(s);
      s.sect!.territoriesHeld = ['secret'];
      res = territoryRaidCheck(s, { force: true });
      if (res.repelled === false) break;
    }
    expect(res.ok).toBe(true);
    expect(res.repelled).toBe(false);
    expect(s.sect!.territoriesHeld).not.toContain('secret');
    expect(String(s.flags.territoryRaidMsg)).toContain('失守');
  });
});

describe('领地战力加成与模拟', () => {
  it('每块治下领地 +15 战力', () => {
    const s = joinedState();
    const base = tournamentPower(s);
    ensureSectTerritories(s);
    s.sect!.territoriesHeld = ['vein', 'herb', 'market'];
    expect(tournamentPower(s) - base).toBe(45);
  });

  it('模拟器记录遇袭且哈希可复现', async () => {
    const opts = { games: 10, seed: 20261231, yearsPerStep: 3, maxSteps: 2500 };
    const a = await simulate(opts);
    const b = await simulate(opts);
    expect(a.summary.hash).toBe(b.summary.hash);
    expect(a.summary.totals.territoryRaids).toBeGreaterThan(0);
    expect(a.summary.totals.territoryRepels + a.summary.totals.territoryLost).toBe(a.summary.totals.territoryRaids);
  }, 60000);
});
