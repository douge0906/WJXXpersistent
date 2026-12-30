import Phaser from 'phaser';
import { COLORS, HEX, FONT_STACK, FONT_SIZE } from './theme';
import { playSfx, unlockAudio, type SfxName } from './sfx';
import { motionEnabled } from './motion';

/** 中文/中英混排换行回调：按字符宽度逐字折行，英文单词尽量不拆开，行首避让句末标点 */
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

/** 构造 Phaser Text 的 wordWrap 配置：使用中文换行回调 */
export function wrapStyle(width: number): Phaser.Types.GameObjects.Text.TextWordWrap {
  return { width, callback: cjkWordWrap } as Phaser.Types.GameObjects.Text.TextWordWrap;
}

export interface PanelOpts {
  fill?: number;
  stroke?: number;
  alpha?: number;
}

/**
 * P23 宣纸画卷面板：温润宣纸底 + 细墨边 + 顶部柔光，去掉沉重的黑金双框。
 * 返回 Graphics，调用方照旧 add/容器收纳，不影响任何点击热区。
 */
export function drawPanel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, opts: PanelOpts = {}): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  const stroke = opts.stroke ?? COLORS.border;
  const fill = opts.fill ?? COLORS.panel;
  const alpha = opts.alpha ?? 0.94;

  // 1) 外投影（极轻，像纸页落在案上）
  g.fillStyle(0x3a2a14, 0.10);
  g.fillRoundedRect(x + 2, y + 3, w, h, 6);

  // 2) 宣纸底板
  g.fillStyle(fill, alpha);
  g.fillRoundedRect(x, y, w, h, 6);

  // 3) 顶部柔光与底部压暗，制造纸面体积感
  if (h > 60) {
    g.fillStyle(0xffffff, 0.18);
    g.fillRoundedRect(x + 2, y + 2, w - 4, Math.min(h * 0.28, 120), 5);
    g.fillStyle(0x8a7550, 0.06);
    g.fillRoundedRect(x + 2, y + h - Math.min(h * 0.18, 56), w - 4, Math.min(h * 0.18, 56) - 2, 5);
  }

  // 4) 细墨边 + 内侧细线（画卷装裱感）
  g.lineStyle(1, stroke, 0.85);
  g.strokeRoundedRect(x + 0.5, y + 0.5, w - 1, h - 1, 6);
  g.lineStyle(1, stroke, 0.22);
  g.strokeRoundedRect(x + 4, y + 4, w - 8, h - 8, 4);

  // 5) 四角淡金点，取代旧版粗金角
  g.fillStyle(COLORS.gold, 0.55);
  g.fillRect(x + 5, y + 5, 3, 3);
  g.fillRect(x + w - 8, y + 5, 3, 3);
  g.fillRect(x + 5, y + h - 8, 3, 3);
  g.fillRect(x + w - 8, y + h - 8, 3, 3);

  return g;
}

/** 在面板基础上追加标题云纹装饰（可选，add 到同一容器即可） */
export function addPanelCrest(scene: Phaser.Scene, x: number, y: number, w: number): void {
  if (!scene.textures.exists('xx_ui_divider_gold')) return;
  scene.add.image(x + w / 2, y, 'xx_ui_divider_gold').setDisplaySize(Math.min(260, w - 80), 10).setAlpha(0.55);
}

/**
 * P23 轻纱卷轴面板：暖色半透宣纸 + 柔和投影 + 单线金边 + 上下卷轴压条，
 * 让全屏山水底图从面板下透出来，替代四栏硬框。返回 Graphics。
 */
export function drawSilk(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: PanelOpts & { radius?: number; gold?: number } = {},
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  const radius = opts.radius ?? 10;
  const fill = opts.fill ?? COLORS.panel;
  const alpha = opts.alpha ?? 0.82;
  const stroke = opts.stroke ?? opts.gold ?? COLORS.gold;

  // 柔和投影
  g.fillStyle(0x2a1406, 0.16);
  g.fillRoundedRect(x + 2, y + 4, w, h, radius);
  g.fillStyle(0x2a1406, 0.08);
  g.fillRoundedRect(x + 5, y + 9, w, h, radius);

  // 半透纸面
  g.fillStyle(fill, alpha);
  g.fillRoundedRect(x, y, w, h, radius);

  // 顶部柔光
  if (h > 40) {
    g.fillStyle(0xffffff, 0.20);
    g.fillRoundedRect(x + 2, y + 2, w - 4, Math.min(26, h * 0.22), radius - 2);
  }

  // 单线金边
  g.lineStyle(1, stroke, 0.62);
  g.strokeRoundedRect(x + 0.5, y + 0.5, w - 1, h - 1, radius);

  // 上下卷轴压条（短金线，居中，像卷轴轴头）
  if (w > 120) {
    const mx = x + w / 2;
    g.fillStyle(stroke, 0.7);
    g.fillRect(mx - 26, y + 5, 52, 2);
    g.fillRect(mx - 26, y + h - 7, 52, 2);
  }
  return g;
}

/** 颜色向白色提亮，用于悬停态（深色按钮不会突然变白纸） */
export function lighten(color: number, t: number): number {
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  const mix = (c: number) => Math.round(c + (255 - c) * t);
  return (mix(r) << 16) | (mix(g) << 8) | mix(b);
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

/**
 * 仙侠风按钮：暖底金框、顶部高光、悬停提亮、按下微沉。
 * 容器成员顺序固定为 [bg, txt, ...装饰]，保持旧代码 `btn.list[1]` 取文本的约定。
 */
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
  const baseFill = opts.fill ?? COLORS.paperSoft;
  const hoverFill = opts.fill !== undefined ? lighten(opts.fill, 0.16) : 0xfbf0d6;
  const baseBorder = opts.border ?? COLORS.gold;

  const bg = scene.add.rectangle(0, 0, w, h, baseFill).setStrokeStyle(2, baseBorder);
  const txt = scene.add.text(0, 0, label, {
    fontFamily: FONT_STACK,
    fontSize: opts.fontSize ?? FONT_SIZE.sm,
    color: opts.color ?? HEX.text,
    align: 'center',
    lineSpacing: 4,
    wordWrap: wrapStyle(Math.max(24, w - 16)),
  }).setOrigin(0.5);
  c.add([bg, txt]);

  // 装饰层（索引 2 以后）
  const gloss = scene.add.rectangle(0, -h / 2 + 2, Math.max(4, w - 6), Math.max(4, Math.round(h * 0.26)), 0xffffff, 0.22).setOrigin(0.5, 0);
  const shade = scene.add.rectangle(0, h / 2 - 2, Math.max(4, w - 6), 2, 0x6b4f2a, 0.22).setOrigin(0.5, 0);
  const cornerL = scene.add.rectangle(-w / 2 + 4, 0, 2, Math.min(14, h - 10), COLORS.gold, 0.65);
  const cornerR = scene.add.rectangle(w / 2 - 4, 0, 2, Math.min(14, h - 10), COLORS.gold, 0.65);
  c.add([gloss, shade, cornerL, cornerR]);

  if (opts.disabled) {
    c.setAlpha(0.42);
  } else {
    bg.setInteractive({ useHandCursor: true });
    bg.on('pointerover', () => {
      bg.setFillStyle(hoverFill);
      if (motionEnabled()) scene.tweens.add({ targets: c, scale: 1.03, duration: 90, ease: 'Quad.easeOut' });
    });
    bg.on('pointerout', () => {
      bg.setFillStyle(baseFill);
      if (motionEnabled()) scene.tweens.add({ targets: c, scale: 1, duration: 90, ease: 'Quad.easeOut' });
    });
    bg.on('pointerdown', () => {
      unlockAudio();
      const snd = opts.sfx ?? 'click';
      if (snd !== 'none') playSfx(snd);
      if (motionEnabled()) {
        scene.tweens.add({ targets: c, scale: 0.97, duration: 60, yoyo: true, ease: 'Quad.easeOut' });
      }
      onClick();
    });
  }
  c.setSize(w, h);
  return c;
}

/** 小型标签按钮 */
export function makeChip(scene: Phaser.Scene, x: number, y: number, label: string, onClick: () => void, active = false): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const bg = scene.add.rectangle(0, 0, 96, 28, active ? COLORS.paperActive : COLORS.paperSoft).setStrokeStyle(1, active ? COLORS.gold : COLORS.border);
  const txt = scene.add.text(0, 0, label, { fontFamily: FONT_STACK, fontSize: FONT_SIZE.sm, color: active ? HEX.gold : HEX.textDim }).setOrigin(0.5);
  c.add([bg, txt]);
  bg.setInteractive({ useHandCursor: true });
  bg.on('pointerover', () => bg.setFillStyle(active ? 0xf3dfb4 : COLORS.paperHover));
  bg.on('pointerout', () => bg.setFillStyle(active ? COLORS.paperActive : COLORS.paperSoft));
  bg.on('pointerdown', () => onClick());
  return c;
}
