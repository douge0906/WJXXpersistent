// 万劫问仙 · 阶段 17：修炼系统（闭关快进 / 心魔 / 灵根升阶 / 体质蜕变）规则层测试
import { describe, expect, it } from 'vitest';
import { AGE_MS_PER_YEAR, REALMS } from '../src/core/constants';
import { rollCharacter } from '../src/core/character';
import { createNewGame } from '../src/core/game';
import {
  DEMON_BLOCK_THRESHOLD,
  SECLUSION_TIERS,
  demonBlocksBreakthrough,
  ensureCultivation,
  innerDemonOf,
  relieveDemon,
  rootCultivationMult,
  seclude,
  seclusionTier,
} from '../src/core/cultivation';
import { loadGameFromSlot, saveGameToSlot, setActiveSlot } from '../src/core/save';
import { simulate } from '../src/sim/simulate';
import type { GameState } from '../src/core/types';

function makeState(seed = 7): GameState {
  const { state } = createNewGame(rollCharacter(seed), seed);
  state.character.goldenFinger = 'pig'; // 藏锋无修为倍率，隔离变量
  state.character.constitution = 'mortal';
  return state;
}

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => Array.from(data.keys())[i] ?? null,
    removeItem: (k) => {
      data.delete(k);
    },
    setItem: (k, v) => {
      data.set(k, v);
    },
  };
}

describe('阶段 17 · 闭关档位与归一化', () => {
  it('四档齐备，年限递增，未知档位回退短闭关', () => {
    expect(SECLUSION_TIERS.map((t) => t.id)).toEqual(['sit', 'short', 'long', 'deep']);
    const years = SECLUSION_TIERS.map((t) => t.years);
    expect([...years].sort((a, b) => a - b)).toEqual(years);
    expect(seclusionTier('nope').id).toBe('short');
  });

  it('ensureCultivation 钳制心魔与进度，非法体质归一化为凡体', () => {
    const st = makeState();
    st.character.innerDemon = 150;
    st.character.constitution = 'bogus' as never;
    st.character.rootProgress = -5;
    st.character.constitutionProgress = 500;
    ensureCultivation(st);
    expect(st.character.innerDemon).toBe(100);
    expect(st.character.constitution).toBe('mortal');
    expect(st.character.rootProgress).toBe(0);
    expect(st.character.constitutionProgress).toBe(99);
    st.character.innerDemon = Number.NaN;
    ensureCultivation(st);
    expect(st.character.innerDemon).toBe(0);
  });
});

describe('阶段 17 · 闭关结算', () => {
  it('静坐：修为增加，游玩时长快进对应毫秒', () => {
    const st = makeState();
    const beforeCult = st.character.cultivation;
    const beforeTime = st.playTimeMs;
    const res = seclude(st, 'sit');
    expect(res.ok).toBe(true);
    expect(res.cultivationGain).toBeGreaterThan(0);
    expect(st.character.cultivation).toBe(beforeCult + res.cultivationGain);
    expect(st.playTimeMs - beforeTime).toBe(Math.round((1 / 12) * AGE_MS_PER_YEAR));
  });

  it('长闭关五年：年龄 +5，修为按当前境界需求与灵根倍率结算', () => {
    const st = makeState();
    const age0 = st.character.age;
    const mult = rootCultivationMult(st);
    const expected = Math.round(REALMS[0].cultivationNeeded * 0.055 * 5 * mult);
    const res = seclude(st, 'long');
    expect(st.character.age - age0).toBe(5);
    expect(res.cultivationGain).toBe(expected);
    expect(res.diedOfAge).toBe(false);
  });

  it('灵根倍率：天灵根所得多于伪灵根', () => {
    const tian = makeState(11);
    tian.character.spiritRoot = '天灵根';
    const wei = makeState(11);
    wei.character.spiritRoot = '伪灵根';
    expect(rootCultivationMult(tian)).toBeCloseTo(1.3);
    expect(rootCultivationMult(wei)).toBeCloseTo(1);
    const gTian = seclude(tian, 'long').cultivationGain;
    const gWei = seclude(wei, 'long').cultivationGain;
    expect(gTian).toBeGreaterThan(gWei);
  });

  it('死关寿元风险：高龄闭关可寿终（diedOfAge）', () => {
    const st = makeState();
    st.character.age = st.character.maxHp > 0 ? 78 : 78; // 凡人寿元 80
    const res = seclude(st, 'deep');
    expect(res.years).toBe(20);
    expect(res.diedOfAge).toBe(true);
    expect(st.character.age).toBeGreaterThanOrEqual(80);
  });
});

describe('阶段 17 · 心魔与走火入魔', () => {
  it('闭关积心魔，体质抗性越高积得越少', () => {
    const mortal = makeState(21);
    const dao = makeState(21);
    dao.character.constitution = 'dao';
    seclude(mortal, 'long');
    seclude(dao, 'long');
    expect(innerDemonOf(mortal)).toBeGreaterThan(0);
    expect(innerDemonOf(dao)).toBeLessThan(innerDemonOf(mortal));
  });

  it('心魔临界闭关死关：走火入魔（气血下降、心魔回落 65、修为回噬）', () => {
    const st = makeState(31);
    st.character.innerDemon = 98;
    st.character.hp = st.character.maxHp;
    const hpBefore = st.character.hp;
    const cultBefore = st.character.cultivation;
    const res = seclude(st, 'deep');
    expect(res.backlash).toBe(true);
    expect(res.msg).toContain('走火入魔');
    expect(st.character.innerDemon).toBe(65);
    expect(st.character.hp).toBeLessThan(hpBefore);
    // 死关毛收益 (60*0.08*20*mult≈96+) 扣 25% 回噬后仍应为正增长到账
    expect(st.character.cultivation).toBeGreaterThan(cultBefore);
  });

  it('历练消解心魔不低于 0；达到阈值阻碍破境', () => {
    const st = makeState();
    st.character.innerDemon = 50;
    relieveDemon(st, 3);
    expect(innerDemonOf(st)).toBe(47);
    relieveDemon(st, 999);
    expect(innerDemonOf(st)).toBe(0);
    st.character.innerDemon = DEMON_BLOCK_THRESHOLD - 1;
    expect(demonBlocksBreakthrough(st)).toBe(false);
    st.character.innerDemon = DEMON_BLOCK_THRESHOLD;
    expect(demonBlocksBreakthrough(st)).toBe(true);
  });
});

describe('阶段 17 · 灵根升阶与体质蜕变', () => {
  it('灵根淬炼圆满升阶：伪灵根 → 真灵根', () => {
    const st = makeState(41);
    st.character.spiritRoot = '伪灵根';
    st.character.rootProgress = 98;
    const res = seclude(st, 'deep');
    expect(res.rootUp).toBe('真灵根');
    expect(st.character.spiritRoot).toBe('真灵根');
  });

  it('天灵根不再升阶，进度钳制在 99', () => {
    const st = makeState(41);
    st.character.spiritRoot = '天灵根';
    st.character.rootProgress = 98;
    const res = seclude(st, 'deep');
    expect(res.rootUp).toBeNull();
    expect(st.character.rootProgress).toBeLessThanOrEqual(99);
  });

  it('体质蜕变：凡体 → 灵体，气血上限随之提高', () => {
    const st = makeState(51);
    const maxHpBefore = st.character.maxHp;
    st.character.constitutionProgress = 98;
    const res = seclude(st, 'deep');
    expect(res.constitutionUp).toBe('灵体');
    expect(st.character.constitution).toBe('spirit');
    expect(st.character.maxHp).toBeGreaterThan(maxHpBefore);
  });
});

describe('阶段 17 · 存档与模拟集成', () => {
  it('存档往返保留心魔、灵根进度与体质', () => {
    const store = memoryStorage();
    const prev = globalThis.localStorage;
    Object.defineProperty(globalThis, 'localStorage', { value: store, configurable: true });
    try {
      setActiveSlot(1);
      const { state } = createNewGame(rollCharacter(61), 61);
      state.character.innerDemon = 42;
      state.character.rootProgress = 33;
      state.character.constitution = 'jade';
      state.character.constitutionProgress = 12;
      expect(saveGameToSlot(1, state)).toBe(true);
      const loaded = loadGameFromSlot(1);
      expect(loaded?.character.innerDemon).toBe(42);
      expect(loaded?.character.rootProgress).toBe(33);
      expect(loaded?.character.constitution).toBe('jade');
      expect(loaded?.character.constitutionProgress).toBe(12);
    } finally {
      Object.defineProperty(globalThis, 'localStorage', { value: prev, configurable: true });
    }
  });

  it('模拟器：多局闭关、走火入魔可能发生、哈希可复现', { timeout: 60000 }, async () => {
    const a = await simulate({ games: 10, seed: 20261231 });
    const b = await simulate({ games: 10, seed: 20261231 });
    expect(a.summary.hash).toBe(b.summary.hash);
    expect(a.summary.totals.seclusions).toBeGreaterThan(0);
    expect(a.summary.totals.devilBacklash).toBeLessThanOrEqual(a.summary.totals.seclusions);
    for (const l of a.summary.lives) {
      expect(l.seclusions).toBeGreaterThanOrEqual(0);
      expect(l.devilBacklash).toBeGreaterThanOrEqual(0);
      expect(l.devilBacklash).toBeLessThanOrEqual(l.seclusions);
    }
  });
});
