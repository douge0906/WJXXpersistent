// 阶段 26：三宗声望与外交（声望增减 / 转投他门 / 坊市折扣 / 敌宗来袭）
import { describe, expect, it } from 'vitest';
import { createNewGame } from '../src/core/game';
import { rollCharacter } from '../src/core/character';
import { ensureArts } from '../src/core/arts';
import {
  adjustRegard, ensureSectRegard, holdTournament, joinSect, marketDiscountMult,
  rivalOf, sectRegard, takeSectQuest, territoryRaidCheck,
} from '../src/core/sect';
import { buyGood } from '../src/core/market';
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

describe('阶段 26 环境清理', () => {
  it('占位对齐', () => {
    expect(true).toBe(true);
  });
});

describe('声望默认值与增减', () => {
  it('未入宗门三宗声望皆 0，入宗后本宗 50', () => {
    const s = freshState();
    expect(sectRegard(s, 'qingyun')).toBe(0);
    expect(joinSect(s, 'qingyun').ok).toBe(true);
    expect(sectRegard(s, 'qingyun')).toBe(50);
    expect(sectRegard(s, 'danxia')).toBe(0);
    expect(sectRegard(s, 'xuanming')).toBe(0);
  });

  it('完成任务 +2、大比获胜按胜场加声望', () => {
    const s = joinedState();
    expect(takeSectQuest(s, 'q_patrol').ok).toBe(true);
    expect(sectRegard(s, 'qingyun')).toBe(52);
    s.character.attributes = { physique: 99, comprehension: 99, luck: 99, mind: 99 };
    s.character.realmIndex = 9;
    const res = holdTournament(s);
    expect(res.wins).toBeGreaterThan(0);
    expect(sectRegard(s, 'qingyun')).toBe(52 + res.wins * 2);
  });

  it('声望钳制在 -100..100 且敌宗取最低者', () => {
    const s = joinedState();
    adjustRegard(s, 'danxia', 999);
    expect(sectRegard(s, 'danxia')).toBe(100);
    adjustRegard(s, 'xuanming', -999);
    expect(sectRegard(s, 'xuanming')).toBe(-100);
    expect(rivalOf(s)?.id).toBe('xuanming');
  });
});

describe('转投他门', () => {
  it('献礼 50 灵石、原宗 -20、新宗 +30、贡献重置', () => {
    const s = joinedState();
    const before = s.character.spiritStones;
    const res = joinSect(s, 'danxia');
    expect(res.ok).toBe(true);
    expect(res.msg).toContain('转投');
    expect(s.character.spiritStones - before).toBe(-20); // -50 献礼 +30 入门灵石
    expect(s.sect?.id).toBe('danxia');
    expect(s.sect?.contribution).toBe(10);
    expect(sectRegard(s, 'qingyun')).toBe(30); // 50 - 20
    expect(sectRegard(s, 'danxia')).toBe(30); // 0 + 30
  });

  it('灵石不足不可转投，重投本宗被拒', () => {
    const s = joinedState();
    s.character.spiritStones = 10;
    expect(joinSect(s, 'danxia').msg).toContain('献礼');
    expect(s.sect?.id).toBe('qingyun');
    expect(joinSect(s, 'qingyun').ok).toBe(false);
  });
});

describe('坊市折扣与敌宗战报', () => {
  it('声望折扣购价：50 声望九折、100 声望八折', () => {
    const s = joinedState();
    s.character.realmIndex = 9;
    expect(marketDiscountMult(s)).toBeCloseTo(0.9, 6);
    const before = s.character.spiritStones;
    expect(buyGood(s, 'm_herb_dew').ok).toBe(true);
    expect(before - s.character.spiritStones).toBe(7); // round(8*0.9)
    adjustRegard(s, 'qingyun', 50);
    expect(marketDiscountMult(s)).toBeCloseTo(0.8, 6);
    const before2 = s.character.spiritStones;
    expect(buyGood(s, 'm_ore_iron').ok).toBe(true);
    expect(before2 - s.character.spiritStones).toBe(10); // round(12*0.8)=10
  });

  it('未入宗门无折扣', () => {
    const s = freshState();
    expect(marketDiscountMult(s)).toBe(1);
  });

  it('遇袭战报点名敌宗', () => {
    const s = joinedState();
    s.character.attributes = { physique: 99, comprehension: 99, luck: 99, mind: 99 };
    s.character.realmIndex = 9;
    ensureSectRegard(s);
    if (s.sect) s.sect.territoriesHeld = ['vein'];
    const res = territoryRaidCheck(s, { force: true });
    expect(res.ok && res.repelled).toBe(true);
    expect(res.msg).toContain('丹霞谷');
  });
});

describe('声望存档与模拟', () => {
  it('三宗声望随存档往返', () => {
    const store = new Map<string, string>();
    (globalThis as unknown as { localStorage: unknown }).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, String(v)),
      removeItem: (k: string) => void store.delete(k),
    };
    const s = joinedState();
    adjustRegard(s, 'xuanming', -35);
    setActiveSlot(3);
    expect(saveGameToSlot(3, s)).toBe(true);
    const loaded = loadGameFromSlot(3);
    expect(loaded?.sect?.regard?.xuanming).toBe(-35);
    expect(loaded?.sect?.regard?.qingyun).toBe(50);
  });

  it('模拟含转投且哈希可复现', async () => {
    const opts = { games: 20, seed: 20261231, yearsPerStep: 3, maxSteps: 2500 };
    const a = await simulate(opts);
    const b = await simulate(opts);
    expect(a.summary.hash).toBe(b.summary.hash);
    expect(a.summary.totals.sectSwitches).toBeGreaterThan(0);
  }, 60000);
});
