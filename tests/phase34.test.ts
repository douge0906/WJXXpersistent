import { describe, expect, it } from 'vitest';
import worldRenderSource from '../src/render/world-render.ts?raw';
import {
  lightDirection,
  moonBodyDirection,
  nightFactor,
  normalizeDir,
  skyPhaseKey,
  skyState,
  sunArcAngle,
  sunBodyDirection,
} from '../src/render/sky-utils';

describe('阶段34 · 天象与昼夜氛围', () => {
  it('天空贴图相位分段与旧实现一致', () => {
    expect(skyPhaseKey(0.05)).toBe('dawn');
    expect(skyPhaseKey(0.12)).toBe('noon');
    expect(skyPhaseKey(0.25)).toBe('noon');
    expect(skyPhaseKey(0.41)).toBe('noon');
    expect(skyPhaseKey(0.42)).toBe('dusk');
    expect(skyPhaseKey(0.5)).toBe('dusk');
    expect(skyPhaseKey(0.61)).toBe('dusk');
    expect(skyPhaseKey(0.62)).toBe('night');
    expect(skyPhaseKey(0.87)).toBe('night');
    expect(skyPhaseKey(0.88)).toBe('dawn');
  });

  it('入夜因子：白昼为 0，深夜接近 1，黄昏后渐暗、黎明前渐亮', () => {
    expect(nightFactor(0)).toBe(0);
    expect(nightFactor(0.25)).toBe(0);
    expect(nightFactor(0.5)).toBe(0);
    expect(nightFactor(0.75)).toBe(1);
    expect(nightFactor(0.58)).toBeLessThan(nightFactor(0.7));
    expect(nightFactor(0.95)).toBeLessThan(nightFactor(0.75));
    expect(nightFactor(0.99)).toBeLessThan(0.2);
  });

  it('太阳沿真实天球弧线升降：正午在天顶、深夜在地平线下', () => {
    const noon = sunBodyDirection(0.25);
    expect(noon.y).toBeGreaterThan(0.9);
    const midnight = sunBodyDirection(0.75);
    expect(midnight.y).toBeLessThan(-0.9);
    const dawn = sunBodyDirection(0);
    expect(Math.abs(dawn.y)).toBeLessThan(0.05);
    const dusk = sunBodyDirection(0.5);
    expect(Math.abs(dusk.y)).toBeLessThan(0.05);
    // 日出一侧与日落一侧的方位相反
    expect(dawn.x).toBeGreaterThan(0.5);
    expect(dusk.x).toBeLessThan(-0.5);
  });

  it('太阳与月亮此起彼落，方向均为单位向量', () => {
    for (const d of [0, 0.1, 0.25, 0.5, 0.7, 0.75, 0.9]) {
      const sun = sunBodyDirection(d);
      const moon = moonBodyDirection(d);
      expect(Math.hypot(sun.x, sun.y, sun.z)).toBeCloseTo(1, 5);
      expect(Math.hypot(moon.x, moon.y, moon.z)).toBeCloseTo(1, 5);
      const moonOpp = sunBodyDirection((d + 0.5) % 1);
      expect(moon.y).toBeCloseTo(moonOpp.y, 5);
      expect(moon.x).toBeCloseTo(moonOpp.x, 5);
      expect(Math.abs(sun.y + moon.y)).toBeLessThan(1.5);
    }
    const midnightMoon = moonBodyDirection(0.75);
    expect(midnightMoon.y).toBeGreaterThan(0.9);
  });

  it('光源方向仰角不低于下限，避免阴影翻转', () => {
    for (let i = 0; i <= 20; i++) {
      const d = i / 20;
      const l = lightDirection(d);
      expect(l.y).toBeGreaterThanOrEqual(0.28 - 1e-6);
      expect(Math.hypot(l.x, l.y, l.z)).toBeCloseTo(1, 5);
    }
    // 白昼取太阳方向，深夜取月亮方向
    const noon = lightDirection(0.25);
    expect(noon.y).toBeGreaterThan(0.9);
    const midnight = lightDirection(0.75);
    expect(midnight.y).toBeGreaterThan(0.9);
  });

  it('sunArcAngle 以正午为 0 对称', () => {
    expect(sunArcAngle(0.25)).toBeCloseTo(0, 6);
    expect(sunArcAngle(0.5)).toBeCloseTo(Math.PI / 2, 6);
    expect(sunArcAngle(0)).toBeCloseTo(-Math.PI / 2, 6);
  });

  it('normalizeDir 处理零向量与负向量', () => {
    const z = normalizeDir(0, 0, 0);
    expect(Number.isFinite(z.x) && Number.isFinite(z.y) && Number.isFinite(z.z)).toBe(true);
    const n = normalizeDir(0, -4, 0);
    expect(n.y).toBe(-1);
  });

  it('skyState 汇总字段自洽', () => {
    const s = skyState(0.75);
    expect(s.night).toBe(nightFactor(0.75));
    expect(s.phase).toBe('night');
    expect(s.light).toEqual(lightDirection(0.75));
    expect(s.moon).toEqual(moonBodyDirection(0.75));
  });

  it('渲染器接入太阳、月亮与繁星并逐帧摆位', () => {
    expect(worldRenderSource).toContain('buildSkyBodies');
    expect(worldRenderSource).toContain('updateSkyBodies');
    expect(worldRenderSource).toContain('moonCore');
    expect(worldRenderSource).toContain('starField');
    expect(worldRenderSource).toContain('nightFactor(day)');
    expect(worldRenderSource).toContain('this.updateSkyBodies(dt);');
  });
});
