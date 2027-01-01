// 阶段 30：区域事件链（配对地标先后到访触发增益）
import { describe, expect, it } from 'vitest';
import { createNewGame } from '../src/core/game';
import { rollCharacter } from '../src/core/character';
import { ensureArts } from '../src/core/arts';
import { joinSect, sectRegard } from '../src/core/sect';
import { buyGood } from '../src/core/market';
import {
  CHAIN_WINDOW_MS, chainDiscountMult, chainGatherBonus, notePoiVisit,
} from '../src/core/regionEvents';
import { simulate } from '../src/sim/simulate';

function freshState(seed = 13) {
  const { state } = createNewGame(rollCharacter(seed), seed);
  state.character.goldenFinger = 'pig';
  ensureArts(state);
  state.character.spiritStones = 999;
  return state;
}

describe('阶段 30 环境清理', () => {
  it('占位对齐', () => {
    expect(true).toBe(true);
  });
});

describe('链触发与窗口', () => {
  it('vein 后 market 触发灵脉外溢并享折扣', () => {
    const s = freshState();
    expect(notePoiVisit(s, 'vein')).toBeNull();
    const res = notePoiVisit(s, 'market');
    expect(res?.chain.id).toBe('chain_vein_market');
    expect(res?.msg).toContain('灵脉外溢');
    expect(chainDiscountMult(s)).toBeCloseTo(0.8);
    const before = s.character.spiritStones;
    const buy = buyGood(s, 'm_herb_dew');
    expect(buy.ok).toBe(true);
    expect(before - s.character.spiritStones).toBe(Math.max(1, Math.round(8 * 0.8)));
  });

  it('超出窗口不触发', () => {
    const s = freshState();
    notePoiVisit(s, 'vein');
    s.playTimeMs += CHAIN_WINDOW_MS + 1;
    expect(notePoiVisit(s, 'market')).toBeNull();
    expect(chainDiscountMult(s)).toBe(1);
  });

  it('同类地标不触发且冷却一日本链不再触发', () => {
    const s = freshState();
    notePoiVisit(s, 'vein');
    expect(notePoiVisit(s, 'vein')).toBeNull();
    expect(notePoiVisit(s, 'market')?.chain.id).toBe('chain_vein_market');
    notePoiVisit(s, 'vein');
    expect(notePoiVisit(s, 'market')).toBeNull();
  });

  it('顺序错误不触发（market 后 vein）', () => {
    const s = freshState();
    notePoiVisit(s, 'market');
    expect(notePoiVisit(s, 'vein')).toBeNull();
  });
});

describe('其余三条链', () => {
  it('den 后 herb 触发采集增益旗标', () => {
    const s = freshState();
    notePoiVisit(s, 'den');
    const res = notePoiVisit(s, 'herb');
    expect(res?.chain.id).toBe('chain_den_herb');
    expect(chainGatherBonus(s)).toBe(1);
  });

  it('ruin 后 secret 顿悟修为 +40', () => {
    const s = freshState();
    const before = s.character.cultivation;
    notePoiVisit(s, 'ruin');
    expect(notePoiVisit(s, 'secret')?.chain.id).toBe('chain_ruin_secret');
    expect(s.character.cultivation - before).toBe(40);
  });

  it('market 后 sect：无宗门得灵石 30', () => {
    const s = freshState();
    const before = s.character.spiritStones;
    notePoiVisit(s, 'market');
    expect(notePoiVisit(s, 'sect')?.chain.id).toBe('chain_market_sect');
    expect(s.character.spiritStones - before).toBe(30);
  });

  it('market 后 sect：有宗门声望 +5', () => {
    const s = freshState();
    expect(joinSect(s, 'qingyun').ok).toBe(true);
    const before = sectRegard(s, 'qingyun');
    notePoiVisit(s, 'market');
    notePoiVisit(s, 'sect');
    expect(sectRegard(s, 'qingyun') - before).toBe(5);
  });
});

describe('模拟集成', () => {
  it('模拟含事件链计数且哈希可复现', async () => {
    const opts = { games: 20, seed: 20261231, yearsPerStep: 3, maxSteps: 2500 };
    const a = await simulate(opts);
    const b = await simulate(opts);
    expect(a.summary.hash).toBe(b.summary.hash);
    expect(typeof a.summary.totals.regionChains).toBe('number');
  }, 60000);
});
