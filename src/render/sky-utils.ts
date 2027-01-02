// 万劫问仙 · 天象计算（纯函数，便于单测）
// day: 0=清晨 0.25=正午 0.5=黄昏 0.75=深夜（与 app.ts applyTimeAndWeather 一致）

export interface SkyDir {
  x: number;
  y: number;
  z: number;
}

export type SkyPhaseKey = 'dawn' | 'noon' | 'dusk' | 'night';

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smooth01(v: number): number {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
}

/** 太阳沿天球东升西落的相位角：正午 0，清晨 -π/2，黄昏 +π/2，深夜 π */
export function sunArcAngle(day: number): number {
  const d = clamp01(day);
  return (d - 0.25) * Math.PI * 2;
}

/** 0=白昼，1=深夜；黄昏后渐暗，黎明前渐亮 */
export function nightFactor(day: number): number {
  const d = clamp01(day);
  const sink = smooth01((d - 0.5) / 0.14);
  const rise = smooth01((1.0 - d) / 0.12);
  return clamp01(sink * rise);
}

/** 天空贴图相位（与原 applySkyTexture 的分段一致） */
export function skyPhaseKey(day: number): SkyPhaseKey {
  const d = clamp01(day);
  if (d < 0.12 || d >= 0.88) return 'dawn';
  if (d < 0.42) return 'noon';
  if (d < 0.62) return 'dusk';
  return 'night';
}

/** 单位向量化 */
export function normalizeDir(x: number, y: number, z: number): SkyDir {
  const len = Math.hypot(x, y, z) || 1;
  return { x: x / len, y: y / len, z: z / len };
}

/** 太阳在天球上的单位方向（夜间 y 为负，落在地平线以下） */
export function sunBodyDirection(day: number): SkyDir {
  const t = sunArcAngle(day);
  return normalizeDir(-Math.sin(t), Math.cos(t), 0.38);
}

/** 月亮在天球上的单位方向（与太阳此起彼落） */
export function moonBodyDirection(day: number): SkyDir {
  return sunBodyDirection((clamp01(day) + 0.5) % 1);
}

/** 光源用方向：白天取太阳，太阳落下后取月亮；仰角不低于 minY 以免阴影翻转 */
export function lightDirection(day: number, minY = 0.28): SkyDir {
  const sun = sunBodyDirection(day);
  const base = sun.y > 0.06 ? sun : moonBodyDirection(day);
  if (!Number.isFinite(base.x) || Math.hypot(base.x, base.y, base.z) < 1e-6) return { x: 0, y: 1, z: 0 };
  if (base.y >= minY) return normalizeDir(base.x, base.y, base.z);
  // 仰角压到下限：保持水平方位不变，按单位球重新求水平分量
  const h = Math.hypot(base.x, base.z) || 1;
  const flat = Math.sqrt(Math.max(0, 1 - minY * minY));
  return { x: (base.x / h) * flat, y: minY, z: (base.z / h) * flat };
}

/** 一组天象参数的汇总，便于测试与调试 */
export function skyState(day: number): { night: number; sun: SkyDir; moon: SkyDir; light: SkyDir; phase: SkyPhaseKey } {
  return {
    night: nightFactor(day),
    sun: sunBodyDirection(day),
    moon: moonBodyDirection(day),
    light: lightDirection(day),
    phase: skyPhaseKey(day),
  };
}
