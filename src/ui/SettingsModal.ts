// 万劫问仙 · 天机设置面板（P8）
// 标题页与游戏内共用；修改立即保存到 wanjie-settings-v1。
import Phaser from 'phaser';
import { loadGame, loadSettings, saveSettings } from '../core/save';
import { replayLedger } from '../core/replay';
import type { GameSettings } from '../core/types';
import { COLORS, HEX, FONT_STACK, FONT_SIZE, GAME_WIDTH, GAME_HEIGHT, setFontScale } from './theme';
import { drawPanel, makeButton } from './widgets';
import { unlockAudio } from './sfx';

export interface SettingsModalHandle {
  destroy: () => void;
}

interface CreateOpts {
  onClose: () => void;
  onChanged?: (settings: GameSettings) => void;
}

/** 打开天机设置面板（每次切换选项重建面板内容） */
export function openSettingsModal(scene: Phaser.Scene, opts: CreateOpts): SettingsModalHandle {
  let container: Phaser.GameObjects.Container | undefined;
  let replayMsg: string | null = null;

  const destroy = () => {
    container?.destroy(true);
    container = undefined;
  };

  const close = () => {
    destroy();
    opts.onClose();
  };

  const apply = (next: GameSettings) => {
    saveSettings(next);
    setFontScale(next.fontSize);
    opts.onChanged?.(next);
    render();
  };

  const render = () => {
    destroy();
    const s = loadSettings();
    const c = scene.add.container(0, 0).setDepth(2000);
    container = c;

    const px = 400;
    const py = 150;
    const pw = 480;
    const ph = 400;

    // 遮罩：点击面板外关闭
    const mask = scene.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x03060e, 0.72).setInteractive();
    mask.on('pointerdown', () => close());
    c.add(mask);

    c.add(drawPanel(scene, px, py, pw, ph, { fill: COLORS.panel, alpha: 0.98, stroke: COLORS.gold }));

    // 面板本体拦截点击，避免穿透到遮罩
    const hit = scene.add.rectangle(px + pw / 2, py + ph / 2, pw - 6, ph - 6, 0x000000, 0.001).setInteractive();
    c.add(hit);

    c.add(scene.add.text(GAME_WIDTH / 2, py + 26, '天 机 设 置', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.lg,
      color: HEX.gold,
      fontStyle: 'bold',
    }).setOrigin(0.5));

    c.add(scene.add.text(GAME_WIDTH / 2, py + 58, '改命之前，先调好自己的道心。', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.textDim,
    }).setOrigin(0.5));

    // 行标签
    const rows: { y: number; label: string }[] = [
      { y: py + 112, label: '音 效' },
      { y: py + 166, label: '正文字号' },
      { y: py + 220, label: 'AI 提案' },
      { y: py + 274, label: '种子显示' },
    ];
    for (const r of rows) {
      c.add(scene.add.text(px + 48, r.y, r.label, {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: HEX.text,
      }).setOrigin(0, 0.5));
    }

    // 音效
    c.add(makeButton(scene, px + 310, py + 112, s.sound ? '开' : '关', () => {
      unlockAudio();
      apply({ ...s, sound: !s.sound });
    }, {
      width: 120,
      height: 32,
      fontSize: FONT_SIZE.sm,
      border: s.sound ? COLORS.gold : COLORS.border,
      color: s.sound ? HEX.gold : HEX.textDim,
      fill: s.sound ? 0x1a2740 : 0x0d1526,
    }));

    // 正文字号
    const sizes: { key: GameSettings['fontSize']; label: string }[] = [
      { key: 'small', label: '小' },
      { key: 'normal', label: '中' },
      { key: 'large', label: '大' },
    ];
    sizes.forEach((sz, i) => {
      const active = s.fontSize === sz.key;
      c.add(makeButton(scene, px + 250 + i * 72, py + 166, sz.label, () => {
        apply({ ...s, fontSize: sz.key });
      }, {
        width: 60,
        height: 32,
        fontSize: FONT_SIZE.sm,
        border: active ? COLORS.gold : COLORS.border,
        color: active ? HEX.gold : HEX.text,
        fill: active ? 0x1a2740 : 0x0d1526,
      }));
    });

    // AI 提案
    c.add(makeButton(scene, px + 310, py + 220, s.aiProposalEnabled ? '开' : '关', () => {
      apply({ ...s, aiProposalEnabled: !s.aiProposalEnabled });
    }, {
      width: 120,
      height: 32,
      fontSize: FONT_SIZE.sm,
      border: s.aiProposalEnabled ? COLORS.gold : COLORS.border,
      color: s.aiProposalEnabled ? HEX.gold : HEX.textDim,
      fill: s.aiProposalEnabled ? 0x1a2740 : 0x0d1526,
    }));

    // 种子显示
    c.add(makeButton(scene, px + 310, py + 274, s.showSeed ? '显示' : '隐藏', () => {
      apply({ ...s, showSeed: !s.showSeed });
    }, {
      width: 120,
      height: 32,
      fontSize: FONT_SIZE.sm,
      border: s.showSeed ? COLORS.gold : COLORS.border,
      color: s.showSeed ? HEX.gold : HEX.textDim,
      fill: s.showSeed ? 0x1a2740 : 0x0d1526,
    }));

    // P14：验证当前存档的回放账本（放在右上角，不移动既有按钮坐标）
    c.add(makeButton(scene, px + pw - 62, py + 26, '验证回放', () => {
      const saved = loadGame();
      if (!saved || !saved.replay) {
        replayMsg = '暂无回放账本（旧存档或尚未开局）';
      } else {
        const res = replayLedger(saved.replay);
        replayMsg = res.ok
          ? `回放通过：${saved.replay.commands.length} 步全部一致`
          : `回放失败：第 ${res.mismatchAt + 1} 条 · ${res.reason}`;
      }
      render();
    }, { width: 96, height: 28, fontSize: FONT_SIZE.sm, color: HEX.gold }));

    const hintText = replayMsg ?? '音效由 Web Audio 实时合成；字号只影响正文小字；设置即时生效。';
    c.add(scene.add.text(GAME_WIDTH / 2, py + 318, hintText, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: replayMsg ? HEX.gold : HEX.textDim,
      align: 'center',
      wordWrap: { width: 420 },
    }).setOrigin(0.5));

    c.add(makeButton(scene, GAME_WIDTH / 2, py + ph - 44, '关 闭', () => {
      close();
    }, { width: 140, height: 36 }));
  };

  render();
  return { destroy };
}
