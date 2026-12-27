import { describe, it, expect } from 'vitest';
import { nextRandom, rollD100, performCheck, attrBonus, weightedPick } from '../src/core/rng';
import { getRealm } from '../src/core/constants';

describe('rng', () => {
  it('nextRandom 相同状态产出相同结果', () => {
    const a = nextRandom({ seed: 42, counter: 0 });
    const b = nextRandom({ seed: 42, counter: 0 });
    expect(a.value).toBe(b.value);
    expect(a.next.counter).toBe(1);
  });

  it('rollD100 范围 1-100', () => {
    let s = { seed: 7, counter: 0 };
    for (let i = 0; i < 200; i++) {
      const r = rollD100(s);
      expect(r.value).toBeGreaterThanOrEqual(1);
      expect(r.value).toBeLessThanOrEqual(100);
      s = r.next;
    }
  });

  it('attrBonus 边界', () => {
    expect(attrBonus(50)).toBe(0);
    expect(attrBonus(100)).toBe(25);
    expect(attrBonus(1)).toBe(-25);
  });

  it('performCheck 大成功必定成功', () => {
    // 找一个 roll 为 96+ 的种子
    let s = { seed: 1, counter: 0 };
    let found = false;
    for (let i = 0; i < 200; i++) {
      const r = performCheck(s, { attr: 'luck', dc: 200 }, 1);
      if (r.roll.roll >= 96) {
        expect(r.roll.success).toBe(true);
        found = true;
        break;
      }
      s = r.next;
    }
    expect(found).toBe(true);
  });

  it('weightedPick 尊重权重', () => {
    const items = [{ weight: 0 }, { weight: 10 }];
    let s = { seed: 3, counter: 0 };
    for (let i = 0; i < 20; i++) {
      const r = weightedPick(s, items);
      expect(r.index).toBe(1);
      s = r.next;
    }
  });
});

describe('constants', () => {
  it('境界表完整', () => {
    expect(getRealm(0).name).toBe('凡人');
    expect(getRealm(1).stages).toBe(13);
    expect(getRealm(9).name).toBe('渡劫');
    expect(getRealm(99).name).toBe('渡劫');
  });
});
