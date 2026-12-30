import { describe, expect, it } from 'vitest';
import {
  ORIGINS,
  createCharacter,
  deriveMaxHp,
  deriveMaxMp,
  originById,
  rollCharacter,
  spiritRootByName,
} from '../src/core/character';
import { ATTR_KEYS, ATTR_RANGES, SPIRIT_ROOTS } from '../src/core/constants';

describe('character · 角色创建与成长', () => {
  it('rollCharacter 同种子确定，属性均在 20–80 且带外观', () => {
    const a = rollCharacter(2026);
    const b = rollCharacter(2026);
    expect(a).toEqual(b);
    for (const k of ATTR_KEYS) {
      expect(a.attributes[k]).toBeGreaterThanOrEqual(ATTR_RANGES[k][0]);
      expect(a.attributes[k]).toBeLessThanOrEqual(ATTR_RANGES[k][1]);
    }
    expect(a.appearance.height).toBeGreaterThan(0);
    expect(ORIGINS.map((o) => o.id)).toContain(a.origin);
  });

  it('createCharacter 初始化境界、寿元、灵石与满状态', () => {
    const draft = rollCharacter(123);
    draft.name = '  林青玄  ';
    draft.spiritRoot = '伪灵根';
    draft.attributes = { physique: 50, comprehension: 50, luck: 50, mind: 50 };
    const c = createCharacter(draft);
    expect(c.name).toBe('林青玄');
    expect(c.realmIndex).toBe(0);
    expect(c.cultivation).toBe(0);
    expect(c.age).toBe(16);
    expect(c.spiritStones).toBe(30);
    expect(c.hp).toBe(c.maxHp);
    expect(c.mp).toBe(c.maxMp);
    expect(c.attributes.comprehension).toBe(50);
  });

  it('灵根加成悟性，空名字回落为「无名」', () => {
    const draft = rollCharacter(456);
    draft.name = '   ';
    draft.spiritRoot = '天灵根';
    draft.attributes = { physique: 50, comprehension: 60, luck: 50, mind: 50 };
    const c = createCharacter(draft);
    expect(c.name).toBe('无名');
    expect(c.attributes.comprehension).toBe(Math.round(60 * (1 + spiritRootByName('天灵根').bonus)));
    expect(c.attributes.comprehension).toBeGreaterThan(60);
  });

  it('生命与灵力上限随境界提升', () => {
    const attrs = { physique: 50, comprehension: 50, luck: 50, mind: 50 };
    expect(deriveMaxHp(attrs, 0)).toBe(Math.round(60 + 50 * 1.2));
    expect(deriveMaxHp(attrs, 3)).toBeGreaterThan(deriveMaxHp(attrs, 0));
    expect(deriveMaxMp(attrs, 3)).toBeGreaterThan(deriveMaxMp(attrs, 0));
    expect(SPIRIT_ROOTS.length).toBeGreaterThanOrEqual(5);
    expect(originById('not-exist').id).toBe(ORIGINS[0].id);
  });
});
