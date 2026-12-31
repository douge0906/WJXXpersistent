// 阶段 22：洞府经营（品阶晋升 / 灵田播种收获 / 聚灵阵与丹房加成）
import { describe, expect, it } from 'vitest';
import { createNewGame, applyEffects } from '../src/core/game';
import { rollCharacter } from '../src/core/character';
import { addItem, alchemyAttempt, PILLS, ensureArts } from '../src/core/arts';
import {
  CAVE_GROW_MS, CAVE_LEVELS, caveAlchemyBonus, caveCultivationMult, caveDef,
  caveHarvest, caveMatureIn, caveNextCostText, cavePlant, ensureCave, upgradeCave,
} from '../src/core/cave';
import { loadGameFromSlot, saveGameToSlot, setActiveSlot } from '../src/core/save';
import { simulate } from '../src/sim/simulate';

function freshState(seed = 42) {
  const { state } = createNewGame(rollCharacter(seed), seed);
  state.character.goldenFinger = 'pig'; // 藏锋无修为/灵石倍率，隔离洞府加成
  ensureArts(state);
  return state;
}

describe('阶段 22 环境清理', () => {
  it('占位对齐', () => {
    expect(true).toBe(true);
  });
});

describe('洞府品阶与晋升', () => {
  it('四阶目录与默认草庐一畦', () => {
    expect(CAVE_LEVELS.map((c) => c.name)).toEqual(['简陋草庐', '清修洞府', '灵秀福地', '紫府仙宫']);
    const s = freshState();
    const cave = ensureCave(s);
    expect(cave.level).toBe(0);
    expect(cave.plots).toHaveLength(1);
    expect(caveDef(s).name).toBe('简陋草庐');
    expect(caveNextCostText(s)).toContain('150');
  });

  it('损坏的品阶被钳制', () => {
    const s = freshState();
    s.cave = { level: 99, plots: [] };
    const cave = ensureCave(s);
    expect(cave.level).toBe(3);
    expect(cave.plots).toHaveLength(4);
  });

  it('晋升成功：扣灵石与材料、扩灵田、写见闻', () => {
    const s = freshState();
    s.character.spiritStones = 200;
    addItem(s, 'herb_dew', 2);
    const before = s.journal.length;
    const res = upgradeCave(s);
    expect(res.ok).toBe(true);
    expect(s.character.spiritStones).toBe(50);
    expect(s.inventory['herb_dew'] ?? 0).toBe(0);
    expect(ensureCave(s).level).toBe(1);
    expect(ensureCave(s).plots).toHaveLength(2);
    expect(s.journal.length).toBeGreaterThan(before);
  });

  it('晋升失败分支：灵石不足 / 材料不足 / 已臻极境', () => {
    const s = freshState();
    s.character.spiritStones = 10;
    addItem(s, 'herb_dew', 9);
    expect(upgradeCave(s).ok).toBe(false);
    expect(ensureCave(s).level).toBe(0);

    const s2 = freshState();
    s2.character.spiritStones = 999;
    expect(upgradeCave(s2).msg).toContain('凝露草不足');

    const s3 = freshState();
    s3.cave = { level: 3, plots: [{ crop: null, plantedAt: 0 }, { crop: null, plantedAt: 0 }, { crop: null, plantedAt: 0 }, { crop: null, plantedAt: 0 }] };
    expect(upgradeCave(s3).msg).toContain('无可再晋');
  });
});

describe('灵田播种与收获', () => {
  it('播种消耗行囊一株，未成熟不可收获，成熟收获入囊', () => {
    const s = freshState();
    addItem(s, 'herb_dew', 1);
    expect(cavePlant(s, 0, 'ore_iron').ok).toBe(false);
    const planted = cavePlant(s, 0, 'herb_dew');
    expect(planted.ok).toBe(true);
    expect(s.inventory['herb_dew'] ?? 0).toBe(0);
    expect(caveHarvest(s, 0).ok).toBe(false);
    s.playTimeMs += CAVE_GROW_MS;
    expect(caveMatureIn(s, ensureCave(s).plots[0])).toBeLessThanOrEqual(0);
    const got = caveHarvest(s, 0);
    expect(got.ok).toBe(true);
    expect(s.inventory['herb_dew'] ?? 0).toBe(2);
    expect(ensureCave(s).plots[0].crop).toBeNull();
  });

  it('空畦收获失败', () => {
    const s = freshState();
    expect(caveHarvest(s, 0).ok).toBe(false);
  });
});

describe('洞府加成', () => {
  it('聚灵阵随品阶提升修为所得', () => {
    const s = freshState();
    expect(caveCultivationMult(s)).toBe(1);
    s.cave = { level: 3, plots: [] };
    expect(caveCultivationMult(s)).toBeCloseTo(1.2);
    const before = s.character.cultivation;
    applyEffects(s, [{ type: 'cultivation', amount: 100 }]);
    expect(s.character.cultivation - before).toBe(120);
  });

  it('丹房在低品质时概率提品，草庐无加成', () => {
    const s = freshState();
    const pill = PILLS[0];
    for (const key of Object.keys(pill.need)) addItem(s, key as never, 400);
    // 草庐对照：火候 0 必为下品
    for (let i = 0; i < 5; i++) {
      expect(alchemyAttempt(s, pill.id, 0).quality).toBe('low');
    }
    // 紫府仙宫：扫 playTimeMs 必能触发提品（下品→中品）
    s.cave = { level: 3, plots: [] };
    expect(caveAlchemyBonus(s)).toBe(22);
    let upgraded = false;
    for (let pt = 1; pt < 300 && !upgraded; pt++) {
      s.playTimeMs = pt;
      const res = alchemyAttempt(s, pill.id, 0);
      if (res.quality === 'mid') upgraded = true;
    }
    expect(upgraded).toBe(true);
  });
});

describe('洞府存档与模拟', () => {
  it('存档往返保留品阶与灵田', () => {
    const store = new Map<string, string>();
    (globalThis as unknown as { localStorage: unknown }).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, String(v)),
      removeItem: (k: string) => void store.delete(k),
    };
    const s = freshState();
    s.cave = { level: 2, plots: [{ crop: 'herb_dew', plantedAt: 123 }, { crop: null, plantedAt: 0 }, { crop: null, plantedAt: 0 }] };
    setActiveSlot(1);
    expect(saveGameToSlot(1, s)).toBe(true);
    const loaded = loadGameFromSlot(1);
    expect(loaded?.cave?.level).toBe(2);
    expect(loaded?.cave?.plots[0]).toEqual({ crop: 'herb_dew', plantedAt: 123 });
    expect(loaded?.cave?.plots).toHaveLength(3);
  });

  it('模拟器经营洞府且哈希可复现', async () => {
    const opts = { games: 10, seed: 20261231, yearsPerStep: 3, maxSteps: 2500 };
    const a = await simulate(opts);
    const b = await simulate(opts);
    expect(a.summary.hash).toBe(b.summary.hash);
    expect(a.summary.totals.caveUpgrades + a.summary.totals.caveHarvests).toBeGreaterThan(0);
  }, 60000);
});
