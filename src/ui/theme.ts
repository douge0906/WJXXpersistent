/** 视觉主题：调色板、字体、尺寸 */
export const COLORS = {
  bg: 0x0b1020,
  bgDeep: 0x070b16,
  panel: 0x111a2e,
  panelLight: 0x1b2438,
  border: 0x3a4a66,
  mountain: 0x1a2740,
  mountainFar: 0x142036,
  cloud: 0x26344d,
  gold: 0xe8b64c,
  orange: 0xd9822b,
  text: 0xd8d4c8,
  textDim: 0x8a93a6,
  danger: 0xc0392b,
  green: 0x4a8c5c,
  blue: 0x4a7fb5,
  purple: 0x8a5fb5,
} as const;

export const HEX = {
  bg: '#0b1020',
  gold: '#e8b64c',
  orange: '#d9822b',
  text: '#d8d4c8',
  textDim: '#8a93a6',
  danger: '#c0392b',
  green: '#4a8c5c',
  blue: '#6aa6d8',
  purple: '#b48ae0',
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
