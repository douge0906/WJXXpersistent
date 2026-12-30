/** 视觉主题：调色板、字体、尺寸（P23 宣纸墨韵 · 青绿山水仙侠主题） */
export const COLORS = {
  /** 画面底色：宣纸米黄 */
  bg: 0xf2e8d0,
  bgDeep: 0xe6d8b8,
  /** 面板：温润宣纸 */
  panel: 0xf7efdb,
  panelLight: 0xfbf5e6,
  border: 0xb69a6a,
  mountain: 0x4a5a52,
  mountainFar: 0x7a8a80,
  cloud: 0xb9b3a2,
  /** 金：深赭金，浅底可读 */
  gold: 0xa26a1e,
  goldBright: 0xf5d27a,
  orange: 0xb85f1c,
  /** 墨色文字 */
  text: 0x2a2118,
  textDim: 0x6b5b45,
  textLight: 0xf7ecd2,
  danger: 0xb03a2a,
  green: 0x4a7a3e,
  blue: 0x3f6f8a,
  purple: 0x7a4f9a,
  /** 半透明纸底 */
  paperWash: 0x9a8a6a,
  /** 纸卷按钮/浅色控件底 */
  paperSoft: 0xefe0c0,
  paperHover: 0xfbf0d6,
  paperActive: 0xe8d4aa,
} as const;

export const HEX = {
  bg: '#f2e8d0',
  gold: '#9a6218',
  goldBright: '#f5d27a',
  orange: '#a8541a',
  text: '#2a2118',
  textDim: '#6b5b45',
  textLight: '#f7ecd2',
  danger: '#b03a2a',
  green: '#3f6a34',
  blue: '#35607a',
  purple: '#6f458f',
  goldPale: '#f7dc9e',
  inkNight: '#241708',
} as const;

/** 像素字体：字号只用 12 的整数倍（12 / 24 / 36 / 48 / 72）；正文字号可随设置微调 */
export const FONT_STACK = '"Fusion Pixel 12px Proportional SC", "Microsoft YaHei", "PingFang SC", sans-serif';

/** 设置里的字号档位（P8） */
export type FontSizeKey = 'small' | 'normal' | 'large';

let currentFontSize: FontSizeKey = 'normal';

/** 切换界面正文字号档位（标题/大数字号保持稳定，只影响 sm 正文） */
export function setFontScale(key: FontSizeKey): void {
  currentFontSize = key === 'small' || key === 'large' ? key : 'normal';
}

export function getFontScale(): FontSizeKey {
  return currentFontSize;
}

export function bodyFontSize(): string {
  if (currentFontSize === 'small') return '11px';
  if (currentFontSize === 'large') return '14px';
  return '12px';
}

export const FONT_SIZE = {
  get sm(): string {
    return bodyFontSize();
  },
  md: '24px',
  lg: '36px',
  xl: '48px',
  title: '72px',
} as const;

export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 720;
