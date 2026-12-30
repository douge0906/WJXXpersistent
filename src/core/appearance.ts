// 万劫问仙 · 角色外观（捏脸 / 身高体型 / 发型发色 / 衣袍）
import type { Element } from './constants';
import { createRng } from './rng';

export type HairStyle = 'bun' | 'long' | 'short' | 'topknot';
export type FaceShape = 'round' | 'oval' | 'sharp';

export interface Appearance {
  /** 身高倍率 0.85–1.2 */
  height: number;
  /** 体型倍率 0.85–1.25 */
  build: number;
  /** 肤色（hex） */
  skin: string;
  faceShape: FaceShape;
  hairStyle: HairStyle;
  hairColor: string;
  eyeColor: string;
  /** 眼睛大小 0.7–1.4 */
  eyeSize: number;
  /** 眉毛粗细 0.5–1.6 */
  brow: number;
  /** 嘴唇大小 0.6–1.4 */
  mouth: number;
  robeColor: string;
  accentColor: string;
}

export const SKIN_TONES = ['#f7e0c8', '#f0cfa8', '#e8bd8f', '#d9a877', '#c99566', '#b07f55'];
export const HAIR_COLORS = ['#1b1b24', '#2b303c', '#3f2d22', '#6b4a2a', '#d7d7e0', '#8a2f3a', '#f0f0f4'];
export const EYE_COLORS = ['#2a2118', '#3b5a8a', '#4a7a4a', '#8a3a2a', '#7a5a9a'];
export const ROBE_COLORS = ['#2f6f9a', '#8a3b3b', '#3f7a4a', '#6a4c93', '#c9a227', '#e8e2d4', '#2a2a38', '#a8541a', '#3a7a7a'];
export const ACCENT_COLORS = ['#f5d27a', '#e8e2d4', '#e8744a', '#6ab4e0', '#9a8a6a', '#d94a4a'];
export const HAIR_STYLES: HairStyle[] = ['bun', 'long', 'short', 'topknot'];
export const FACE_SHAPES: FaceShape[] = ['round', 'oval', 'sharp'];

export const HAIR_STYLE_LABELS: Record<HairStyle, string> = {
  bun: '束发髻',
  long: '披肩长发',
  short: '利落短发',
  topknot: '高冠髻',
};

export const FACE_SHAPE_LABELS: Record<FaceShape, string> = {
  round: '圆润',
  oval: '鹅蛋',
  sharp: '棱角',
};

const ELEMENT_ROBE: Record<Element, string> = {
  metal: '#c9a227',
  wood: '#3f7a4a',
  water: '#2f6f9a',
  fire: '#a8442a',
  earth: '#8a6a3a',
};

export function defaultAppearance(element: Element = 'water'): Appearance {
  return {
    height: 1,
    build: 1,
    skin: SKIN_TONES[1],
    faceShape: 'oval',
    hairStyle: 'bun',
    hairColor: HAIR_COLORS[0],
    eyeColor: EYE_COLORS[0],
    eyeSize: 1,
    brow: 1,
    mouth: 1,
    robeColor: ELEMENT_ROBE[element] ?? '#2f6f9a',
    accentColor: ACCENT_COLORS[0],
  };
}

export function randomAppearance(seed?: number, element: Element = 'water'): Appearance {
  const rng = createRng(seed ?? (Date.now() & 0xffffffff));
  return {
    height: Math.round(rng.range(0.88, 1.16) * 100) / 100,
    build: Math.round(rng.range(0.88, 1.18) * 100) / 100,
    skin: rng.pick(SKIN_TONES),
    faceShape: rng.pick(FACE_SHAPES),
    hairStyle: rng.pick(HAIR_STYLES),
    hairColor: rng.pick(HAIR_COLORS),
    eyeColor: rng.pick(EYE_COLORS),
    eyeSize: Math.round(rng.range(0.8, 1.3) * 100) / 100,
    brow: Math.round(rng.range(0.7, 1.4) * 100) / 100,
    mouth: Math.round(rng.range(0.75, 1.3) * 100) / 100,
    robeColor: rng.chance(0.5) ? ELEMENT_ROBE[element] ?? rng.pick(ROBE_COLORS) : rng.pick(ROBE_COLORS),
    accentColor: rng.pick(ACCENT_COLORS),
  };
}

function clamp(v: number, lo: number, hi: number, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.max(lo, Math.min(hi, v));
}

/** 读档/输入时归一化，防止越界数值把模型拉变形 */
export function normalizeAppearance(input: Partial<Appearance> | null | undefined, element: Element = 'water'): Appearance {
  const base = defaultAppearance(element);
  const a = input ?? {};
  return {
    height: clamp(a.height as number, 0.8, 1.3, base.height),
    build: clamp(a.build as number, 0.8, 1.35, base.build),
    skin: typeof a.skin === 'string' && a.skin ? a.skin : base.skin,
    faceShape: FACE_SHAPES.includes(a.faceShape as FaceShape) ? (a.faceShape as FaceShape) : base.faceShape,
    hairStyle: HAIR_STYLES.includes(a.hairStyle as HairStyle) ? (a.hairStyle as HairStyle) : base.hairStyle,
    hairColor: typeof a.hairColor === 'string' && a.hairColor ? a.hairColor : base.hairColor,
    // 旧档可能没有 eyeColor，回落到默认
    eyeColor: typeof a.eyeColor === 'string' && a.eyeColor ? a.eyeColor : base.eyeColor,
    eyeSize: clamp(a.eyeSize as number, 0.6, 1.5, base.eyeSize),
    brow: clamp(a.brow as number, 0.5, 1.6, base.brow),
    mouth: clamp(a.mouth as number, 0.6, 1.4, base.mouth),
    robeColor: typeof a.robeColor === 'string' && a.robeColor ? a.robeColor : base.robeColor,
    accentColor: typeof a.accentColor === 'string' && a.accentColor ? a.accentColor : base.accentColor,
  };
}

export { ELEMENT_ROBE };
