import Phaser from 'phaser';
import { COLORS, HEX, FONT_STACK } from './theme';

export interface PanelOpts {
  fill?: number;
  stroke?: number;
  alpha?: number;
}

export function drawPanel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, opts: PanelOpts = {}): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  g.fillStyle(opts.fill ?? COLORS.panel, opts.alpha ?? 0.92);
  g.fillRoundedRect(x, y, w, h, 6);
  g.lineStyle(1, opts.stroke ?? COLORS.border, 0.9);
  g.strokeRoundedRect(x, y, w, h, 6);
  return g;
}

export interface ButtonOpts {
  width?: number;
  height?: number;
  color?: string;
  fill?: number;
  border?: number;
  fontSize?: string;
  disabled?: boolean;
}

/** 像素风按钮：返回容器，带 hover/click */
export function makeButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  onClick: () => void,
  opts: ButtonOpts = {},
): Phaser.GameObjects.Container {
  const w = opts.width ?? 140;
  const h = opts.height ?? 42;
  const c = scene.add.container(x, y);
  const bg = scene.add.rectangle(0, 0, w, h, opts.fill ?? 0x0d1526).setStrokeStyle(2, opts.border ?? COLORS.gold);
  const txt = scene.add.text(0, 0, label, {
    fontFamily: FONT_STACK,
    fontSize: opts.fontSize ?? '17px',
    color: opts.color ?? HEX.gold,
    align: 'center',
    wordWrap: { width: w - 16 },
  }).setOrigin(0.5);
  c.add([bg, txt]);
  if (opts.disabled) {
    c.setAlpha(0.4);
  } else {
    bg.setInteractive({ useHandCursor: true });
    bg.on('pointerover', () => bg.setFillStyle(0x1a2740));
    bg.on('pointerout', () => bg.setFillStyle(opts.fill ?? 0x0d1526));
    bg.on('pointerdown', () => onClick());
  }
  c.setSize(w, h);
  return c;
}

/** 小型标签按钮 */
export function makeChip(scene: Phaser.Scene, x: number, y: number, label: string, onClick: () => void, active = false): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const bg = scene.add.rectangle(0, 0, 84, 30, active ? 0x1a2740 : 0x0d1526).setStrokeStyle(1, active ? COLORS.gold : COLORS.border);
  const txt = scene.add.text(0, 0, label, { fontFamily: FONT_STACK, fontSize: '14px', color: active ? HEX.gold : HEX.textDim }).setOrigin(0.5);
  c.add([bg, txt]);
  bg.setInteractive({ useHandCursor: true });
  bg.on('pointerdown', () => onClick());
  return c;
}
