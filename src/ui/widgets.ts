import Phaser from 'phaser';
import { COLORS, HEX, FONT_STACK, FONT_SIZE } from './theme';
import { playSfx, unlockAudio, type SfxName } from './sfx';

/** 中文/中英混排换行回调：按字符宽度逐字折行，英文单词尽量不拆开，标点避头尾 */
export function cjkWordWrap(text: string, textObject: Phaser.GameObjects.Text): string[] {
  const ctx = textObject.context as CanvasRenderingContext2D;
  const maxWidth = textObject.style.wordWrapWidth ?? 0;
  if (!maxWidth) return text.split('\n');
  ctx.save();
  const st = textObject.style as unknown as { font?: string; fontStyle?: string; fontSize?: string; fontFamily?: string };
  ctx.font = st.font ?? `${st.fontStyle ?? ''} ${st.fontSize ?? '12px'} ${st.fontFamily ?? ''}`.trim();
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    if (para === '') { lines.push(''); continue; }
    let line = '';
    let i = 0;
    const chars = Array.from(para);
    while (i < chars.length) {
      let token = chars[i];
      // 英文/数字连续串不拆开
      if (/[A-Za-z0-9_.\-]/.test(token)) {
        let j = i + 1;
        while (j < chars.length && /[A-Za-z0-9_.\-]/.test(chars[j])) j++;
        token = chars.slice(i, j).join('');
        i = j;
      } else {
        i++;
      }
      const test = line + token;
      if (line && ctx.measureText(test).width > maxWidth) {
        // 行首禁则：句末标点跟随上一行
        if (/^[，。、；：？！）】》”’…—]/.test(token)) {
          line += token;
          lines.push(line);
          line = '';
        } else {
          lines.push(line.replace(/\s+$/, ''));
          line = token.replace(/^\s+/, '');
        }
      } else {
        line = test;
      }
    }
    lines.push(line);
  }
  ctx.restore();
  return lines;
}

/** 构造 Phaser Text 的 wordWrap 配置：优先使用中文换行回调 */
export function wrapStyle(width: number): Phaser.Types.GameObjects.Text.TextWordWrap {
  return { width, callback: cjkWordWrap } as Phaser.Types.GameObjects.Text.TextWordWrap;
}

export interface PanelOpts {
  fill?: number;
  stroke?: number;
  alpha?: number;
}

export function drawPanel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, opts: PanelOpts = {}): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  const stroke = opts.stroke ?? COLORS.border;
  // 底板
  g.fillStyle(opts.fill ?? COLORS.panel, opts.alpha ?? 0.92);
  g.fillRoundedRect(x, y, w, h, 6);
  // 外框 + 内衬细线，像素古风双线框
  g.lineStyle(1, stroke, 0.95);
  g.strokeRoundedRect(x + 0.5, y + 0.5, w - 1, h - 1, 6);
  g.lineStyle(1, stroke, 0.35);
  g.strokeRoundedRect(x + 3, y + 3, w - 6, h - 6, 4);
  // 四角像素装饰
  const corner = 10;
  g.fillStyle(stroke, 0.9);
  g.fillRect(x, y, corner, 2);
  g.fillRect(x, y, 2, corner);
  g.fillRect(x + w - corner, y, corner, 2);
  g.fillRect(x + w - 2, y, 2, corner);
  g.fillRect(x, y + h - 2, corner, 2);
  g.fillRect(x, y + h - corner, 2, corner);
  g.fillRect(x + w - corner, y + h - 2, corner, 2);
  g.fillRect(x + w - 2, y + h - corner, 2, corner);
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
  /** 点击音效；默认 click，传 'none' 关闭 */
  sfx?: SfxName | 'none';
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
  const w = opts.width ?? 160;
  const h = opts.height ?? 44;
  const c = scene.add.container(x, y);
  const bg = scene.add.rectangle(0, 0, w, h, opts.fill ?? 0x0d1526).setStrokeStyle(2, opts.border ?? COLORS.gold);
  const txt = scene.add.text(0, 0, label, {
    fontFamily: FONT_STACK,
    fontSize: opts.fontSize ?? FONT_SIZE.sm,
    color: opts.color ?? HEX.gold,
    align: 'center',
    lineSpacing: 4,
    wordWrap: wrapStyle(w - 16),
  }).setOrigin(0.5);
  c.add([bg, txt]);
  if (opts.disabled) {
    c.setAlpha(0.4);
  } else {
    bg.setInteractive({ useHandCursor: true });
    bg.on('pointerover', () => bg.setFillStyle(0x1a2740));
    bg.on('pointerout', () => bg.setFillStyle(opts.fill ?? 0x0d1526));
    bg.on('pointerdown', () => {
      unlockAudio();
      const snd = opts.sfx ?? 'click';
      if (snd !== 'none') playSfx(snd);
      onClick();
    });
  }
  c.setSize(w, h);
  return c;
}

/** 小型标签按钮 */
export function makeChip(scene: Phaser.Scene, x: number, y: number, label: string, onClick: () => void, active = false): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const bg = scene.add.rectangle(0, 0, 96, 28, active ? 0x1a2740 : 0x0d1526).setStrokeStyle(1, active ? COLORS.gold : COLORS.border);
  const txt = scene.add.text(0, 0, label, { fontFamily: FONT_STACK, fontSize: FONT_SIZE.sm, color: active ? HEX.gold : HEX.textDim }).setOrigin(0.5);
  c.add([bg, txt]);
  bg.setInteractive({ useHandCursor: true });
  bg.on('pointerdown', () => onClick());
  return c;
}
