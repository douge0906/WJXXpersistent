import Phaser from 'phaser';
import { COLORS, HEX, FONT_STACK, FONT_SIZE, GAME_WIDTH, GAME_HEIGHT } from './theme';
import { loadGame, hasSave as hasSavedGame } from '../core/save';

/** 绘制背景像素场景：夜空、星辰、云、远山、楼阁、松树 */
export function drawNightScene(scene: Phaser.Scene): void {
  const g = scene.add.graphics();

  // 夜空渐变
  g.fillGradientStyle(COLORS.bgDeep, COLORS.bgDeep, COLORS.bg, COLORS.bg, 1);
  g.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  // 星星
  const stars = [
    [180, 80], [340, 45], [520, 120], [700, 60], [860, 95], [1020, 40], [1150, 130],
    [90, 200], [260, 160], [440, 230], [610, 180], [780, 250], [950, 190], [1120, 260],
    [150, 320], [380, 300], [560, 350], [740, 320], [900, 360], [1080, 300], [1200, 340],
  ];
  for (const [x, y] of stars) {
    const size = (x + y) % 3 === 0 ? 3 : 2;
    g.fillStyle(0x8a93a6, 0.55);
    g.fillRect(x, y, size, size);
  }

  // 云
  const drawCloud = (cx: number, cy: number, w: number) => {
    g.fillStyle(COLORS.cloud, 0.55);
    g.fillRoundedRect(cx - w / 2, cy, w, 18, 9);
    g.fillRoundedRect(cx - w / 4, cy - 10, w / 2, 20, 10);
  };
  drawCloud(220, 110, 130);
  drawCloud(940, 80, 110);
  drawCloud(640, 140, 90);

  // 远山
  const mountain = (points: number[][], color: number, alpha: number) => {
    g.fillStyle(color, alpha);
    g.beginPath();
    g.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) g.lineTo(points[i][0], points[i][1]);
    g.closePath();
    g.fillPath();
  };
  mountain([[0, 520], [120, 340], [220, 430], [330, 300], [460, 480], [560, 400], [680, 560], [0, 560]], COLORS.mountainFar, 0.9);
  mountain([[520, 540], [660, 360], [780, 470], [900, 330], [1040, 480], [1180, 380], [1280, 520], [1280, 580], [520, 580]], COLORS.mountain, 0.9);

  // 地面
  g.fillStyle(0x0d1526, 1);
  g.fillRect(0, 560, GAME_WIDTH, GAME_HEIGHT - 560);

  // 楼阁（中下方）
  g.fillStyle(0x1c2740, 1);
  g.fillRect(600, 480, 80, 60);
  g.fillStyle(0x2a3550, 1);
  g.fillRect(590, 470, 100, 12);
  g.fillStyle(0x2f3b58, 1);
  g.fillRect(610, 500, 20, 24);
  g.fillStyle(COLORS.gold, 0.8);
  g.fillRect(635, 505, 12, 12);
  g.fillStyle(0x1c2740, 1);
  g.fillRect(612, 525, 56, 15);

  // 台阶
  g.fillStyle(0x202b42, 1);
  g.fillRect(580, 545, 120, 8);
  g.fillRect(570, 553, 140, 8);

  // 左侧小树
  g.fillStyle(0x2a4a3c, 1);
  g.fillRect(70, 540, 8, 25);
  g.fillTriangle(74, 520, 52, 548, 96, 548);

  // 右侧竹林
  g.fillStyle(0x2f5a48, 1);
  g.fillRect(1070, 480, 6, 85);
  g.fillRect(1090, 495, 5, 70);
  g.fillRect(1110, 470, 6, 95);

  // 左侧小屋
  g.fillStyle(0x222b3c, 1);
  g.fillRect(120, 490, 70, 70);
  g.fillStyle(0x2c3850, 1);
  g.fillRect(110, 480, 90, 12);
  g.fillStyle(0x0b1020, 1);
  g.fillRect(145, 520, 20, 40);
  g.fillStyle(COLORS.gold, 0.5);
  g.fillRect(152, 535, 6, 6);
}

/** 标题场景（M0 最小版本） */
export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create(): void {
    drawNightScene(this);

    this.registry.set('hasSave', hasSavedGame());

    this.add.text(GAME_WIDTH / 2, 300, '万劫问仙', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.title,
      color: HEX.gold,
      fontStyle: 'bold',
      stroke: '#3a2a0a',
      strokeThickness: 6,
    }).setOrigin(0.5);

    this.add.text(GAME_WIDTH / 2, 360, '一念起，万劫生。像素修仙模拟', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.md,
      color: HEX.textDim,
    }).setOrigin(0.5);

    const buttons = ['开启新的一世', '续上前尘', '天机设置'];
    const hasSave = this.registry.get('hasSave') === true;
    buttons.forEach((label, i) => {
      const x = GAME_WIDTH / 2 + (i - 1) * 160;
      const y = 410;
      const disabled = i === 1 && !hasSave;
      const bg = this.add.rectangle(x, y, 140, 44, 0x0d1526).setStrokeStyle(2, COLORS.gold);
      const txt = this.add.text(x, y, label, {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: HEX.gold,
      }).setOrigin(0.5);
      if (disabled) {
        bg.setAlpha(0.4);
        txt.setAlpha(0.4);
      } else {
        bg.setInteractive({ useHandCursor: true });
        bg.on('pointerover', () => bg.setFillStyle(0x1a2740));
        bg.on('pointerout', () => bg.setFillStyle(0x0d1526));
        bg.on('pointerdown', () => {
          if (i === 0) {
            this.scene.start('Character', { seed: Math.floor(Math.random() * 0xffffffff) });
          } else if (i === 1) {
            const loaded = loadGame();
            if (loaded) this.scene.start('Game', { state: loaded });
          }
        });
      }
    });

    this.add.text(GAME_WIDTH / 2, 445, '规则层确定性演算 · AI 只提案不直接改命 · 全程账本可校验', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.textDim,
    }).setOrigin(0.5);
  }
}
