import { describe, expect, it } from 'vitest';
import {
  ELEMENT_ROBE,
  FACE_SHAPES,
  HAIR_STYLES,
  defaultAppearance,
  normalizeAppearance,
  randomAppearance,
} from '../src/core/appearance';

describe('appearance · 捏脸与造型', () => {
  it('默认外观随五行配色', () => {
    expect(defaultAppearance('fire').robeColor).toBe(ELEMENT_ROBE.fire);
    expect(defaultAppearance('metal').robeColor).toBe(ELEMENT_ROBE.metal);
    expect(defaultAppearance().hairStyle).toBe('bun');
    expect(defaultAppearance().faceShape).toBe('oval');
  });

  it('随机外观同种子确定、各项落在合法范围', () => {
    const a = randomAppearance(777, 'wood');
    const b = randomAppearance(777, 'wood');
    expect(a).toEqual(b);
    expect(a.height).toBeGreaterThanOrEqual(0.88);
    expect(a.height).toBeLessThanOrEqual(1.16);
    expect(a.build).toBeGreaterThanOrEqual(0.88);
    expect(a.build).toBeLessThanOrEqual(1.18);
    expect(a.eyeSize).toBeGreaterThanOrEqual(0.8);
    expect(a.eyeSize).toBeLessThanOrEqual(1.3);
    expect(a.brow).toBeGreaterThanOrEqual(0.7);
    expect(a.brow).toBeLessThanOrEqual(1.4);
    expect(a.mouth).toBeGreaterThanOrEqual(0.75);
    expect(a.mouth).toBeLessThanOrEqual(1.3);
    expect(HAIR_STYLES).toContain(a.hairStyle);
    expect(FACE_SHAPES).toContain(a.faceShape);
  });

  it('normalizeAppearance 钳制越界数值并补全缺失字段', () => {
    const n = normalizeAppearance(
      {
        height: 99,
        build: 0.01,
        eyeSize: -3,
        brow: 10,
        mouth: 0,
        faceShape: 'invalid' as never,
        hairStyle: 'nope' as never,
        skin: '',
      },
      'fire',
    );
    expect(n.height).toBe(1.3);
    expect(n.build).toBe(0.8);
    expect(n.eyeSize).toBe(0.6);
    expect(n.brow).toBe(1.6);
    expect(n.mouth).toBe(0.6);
    expect(n.faceShape).toBe('oval');
    expect(n.hairStyle).toBe('bun');
    expect(n.skin).toBe(defaultAppearance('fire').skin);
    expect(n.robeColor).toBe(ELEMENT_ROBE.fire);
  });

  it('空输入与 NaN 回落到默认值', () => {
    const base = defaultAppearance('water');
    const n = normalizeAppearance({ height: Number.NaN, build: undefined }, 'water');
    expect(n.height).toBe(base.height);
    expect(n.build).toBe(base.build);
    expect(n.hairColor).toBe(base.hairColor);
  });
});
