import Phaser from 'phaser';
import { COLORS, HEX, FONT_STACK, FONT_SIZE, GAME_WIDTH, GAME_HEIGHT } from './theme';
import { getRealm } from '../core/constants';
import { loadGame, hasSave as hasSavedGame } from '../core/save';
import { ENDINGS } from '../content/endings';
import { achievementSummary, endingHintText } from '../core/achievements';
import { loadMeta, echoStonesFor } from '../core/meta';
import { loadSettings } from '../core/save';
import { drawPanel, makeButton, wrapStyle } from './widgets';
import { openSettingsModal, type SettingsModalHandle } from './SettingsModal';
import { setFontScale } from './theme';
import { fadeIn, motionEnabled } from './motion';
import { playSfx } from './sfx';

/** 绘制背景像素场景：优先用原创修仙仙山云海图 + 夜幕遮罩，缺图时回退旧村镇图/矢量夜空 */
export function drawNightScene(scene: Phaser.Scene): void {
  const heroBg = scene.textures.exists('xx_bg_dawn_key')
    ? 'xx_bg_dawn_key'
    : (scene.textures.exists('xx_bg_key_visual') ? 'xx_bg_key_visual' : (scene.textures.exists('xx_bg_mountain') ? 'xx_bg_mountain' : null));
  if (heroBg) {
    const bg = scene.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, heroBg).setDisplaySize(GAME_WIDTH, GAME_HEIGHT);
    bg.setOrigin(0.5);
    if (motionEnabled()) {
      scene.tweens.add({ targets: bg, y: GAME_HEIGHT / 2 - 6, duration: 6000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      // 二层星穹叠影慢速横移，制造极缓的呼吸感
      if (scene.textures.exists('xx_tex_star')) {
        const stars = scene.add.tileSprite(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 'xx_tex_star').setAlpha(0.35);
        scene.tweens.add({ targets: stars, tilePositionX: 64, duration: 12000, repeat: -1, ease: 'Linear' });
      }
    }
    // 暖金仙山本就明亮，只压一层极淡的暖褐纱，让标题与按钮浮在云海之上
    scene.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x1a0f06, 0.30);
    const g2 = scene.add.graphics();
    g2.fillGradientStyle(0x120a04, 0x120a04, 0x120a04, 0x120a04, 0.62, 0.62, 0.30, 0.30);
    g2.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    return;
  }
  if (scene.textures.exists('px_village_bg')) {
    const bg = scene.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'px_village_bg');
    // 960x960 方图铺满 1280x720 画面：按高度缩放后居中裁切
    const scale = Math.max(GAME_WIDTH / 960, GAME_HEIGHT / 960);
    bg.setScale(scale);
    // 夜幕压暗 + 顶部深色渐变，保证标题与按钮文字对比度
    scene.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x140d08, 0.58);
    const g2 = scene.add.graphics();
    g2.fillGradientStyle(0x140d08, 0x140d08, 0x140d08, 0x140d08, 0.85, 0.85, 0.15, 0.15);
    g2.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    return;
  }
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
  g.fillStyle(0x2a1e12, 1);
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
  g.fillStyle(0x1b130d, 1);
  g.fillRect(145, 520, 20, 40);
  g.fillStyle(COLORS.gold, 0.5);
  g.fillRect(152, 535, 6, 6);
}

/** 标题场景（M0 最小版本） */
export class TitleScene extends Phaser.Scene {
  private galleryContainer?: Phaser.GameObjects.Container;
  private settingsModal?: SettingsModalHandle;

  constructor() {
    super('Title');
  }

  create(): void {
    this.galleryContainer?.destroy(true);
    this.galleryContainer = undefined;
    this.settingsModal?.destroy();
    this.settingsModal = undefined;
    setFontScale(loadSettings().fontSize);
    drawNightScene(this);

    this.registry.set('hasSave', hasSavedGame());

    if (this.textures.exists('px_hero')) {
      const portrait = this.add.image(GAME_WIDTH / 2 - 210, 300, 'px_hero').setScale(2);
      this.tweens.add({ targets: portrait, y: 296, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    this.add.text(GAME_WIDTH / 2, 300, '万劫问仙', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.title,
      color: HEX.goldBright,
      fontStyle: 'bold',
      stroke: '#2a1606',
      strokeThickness: 8,
      shadow: { offsetX: 0, offsetY: 4, color: '#000000', blur: 10, fill: true, stroke: true },
    }).setOrigin(0.5);

    // 朱印「道」压在标题右下角，强化卷轴感
    if (this.textures.exists('xx_seal_dao')) {
      this.add.image(884, 330, 'xx_seal_dao').setDisplaySize(42, 42).setAngle(-4).setAlpha(0.92);
      if (motionEnabled()) {
        this.add.image(300, 210, 'xx_ui_divider').setDisplaySize(420, 28).setAlpha(0.55);
        this.add.image(980, 210, 'xx_ui_divider').setDisplaySize(420, 28).setFlipX(true).setAlpha(0.55);
      }
    }

    this.add.text(GAME_WIDTH / 2, 360, '一念起，万劫生。像素修仙模拟', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.md,
      color: '#f3e2bd',
      stroke: '#241305',
      strokeThickness: 4,
    }).setOrigin(0.5);

    const buttons = ['开启新的一世', '续上前尘', '天机设置', '轮回图鉴'];
    const hasSave = this.registry.get('hasSave') === true;
    buttons.forEach((label, i) => {
      const x = GAME_WIDTH / 2 + (i - 1.5) * 160;
      const y = 410;
      const disabled = i === 1 && !hasSave;
      const bg = this.add.rectangle(x, y, 140, 44, COLORS.panel, 0.94).setStrokeStyle(2, COLORS.gold);
      const txt = this.add.text(x, y, label, {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: HEX.text,
        fontStyle: 'bold',
      }).setOrigin(0.5);
      if (disabled) {
        bg.setAlpha(0.4);
        txt.setAlpha(0.4);
      } else {
        bg.setInteractive({ useHandCursor: true });
        bg.on('pointerover', () => { bg.setFillStyle(COLORS.paperHover); txt.setColor(HEX.gold); });
        bg.on('pointerout', () => { bg.setFillStyle(COLORS.panel); txt.setColor(HEX.text); });
        bg.on('pointerdown', () => {
          playSfx('click');
          if (i === 0) {
            this.scene.start('Character', { seed: Math.floor(Math.random() * 0xffffffff) });
          } else if (i === 1) {
            const loaded = loadGame();
            if (loaded) this.scene.start('Game', { state: loaded });
          } else if (i === 2) {
            this.openSettings();
          } else if (i === 3) {
            this.openGallery();
          }
        });
      }
    });

    this.add.text(GAME_WIDTH / 2, 445, '规则层确定性演算 · AI 只提案不直接改命 · 全程账本可校验', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: '#d8bd92',
    }).setOrigin(0.5);

    // P21：飘动流萤与标题光晕（纯表现，不改变任何坐标与交互）
    if (motionEnabled()) {
      for (let i = 0; i < 14; i++) {
        const x = 60 + ((i * 197) % 1160);
        const y = 90 + ((i * 131) % 520);
        const dot = this.add.rectangle(x, y, i % 3 === 0 ? 3 : 2, i % 3 === 0 ? 3 : 2, i % 4 === 0 ? 0x9ecbff : 0xf2c14e, 0.7);
        this.tweens.add({
          targets: dot,
          y: y - 18 - (i % 5) * 4,
          alpha: 0.2,
          duration: 1800 + (i % 7) * 320,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
      }
    }

    if (loadSettings().showSeed) {
      this.add.text(GAME_WIDTH - 16, GAME_HEIGHT - 14, '构建 v0.25 · 万劫问仙 P25', {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: '#cbb28a',
      }).setOrigin(1, 0.5).setAlpha(0.7);
    }
  }

  /** 打开天机设置面板 */
  private openSettings(): void {
    this.galleryContainer?.destroy(true);
    this.galleryContainer = undefined;
    this.settingsModal?.destroy();
    this.settingsModal = openSettingsModal(this, {
      onClose: () => {
        this.settingsModal = undefined;
        this.scene.restart();
      },
    });
  }

  /** 打开轮回图鉴面板 */
  private openGallery(selectedId?: string): void {
    const meta = loadMeta();
    this.galleryContainer?.destroy(true);
    const ctn = this.add.container(0, 0);
    this.galleryContainer = ctn;
    ctn.add(this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x1a1008, 0.55).setInteractive());
    ctn.add(drawPanel(this, 200, 90, 880, 520, { fill: COLORS.panel, alpha: 0.98 }));
    ctn.add(this.add.text(GAME_WIDTH / 2, 122, '轮 回 图 鉴', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.lg,
      color: HEX.gold,
      fontStyle: 'bold',
    }).setOrigin(0.5));
    const prevRealmName = getRealm(meta.prevRealm).name;
    const echoHint = meta.prevRealm > 0 ? `前世回响：${prevRealmName}境残韵，来世灵石 +${echoStonesFor(meta.prevRealm)}` : '前世回响：尚无前世记忆';
    ctn.add(this.add.text(GAME_WIDTH / 2, 158, `已历 ${meta.lives} 世　最高境界 ${getRealm(meta.bestRealm).name}　结局 ${meta.endings.length}/${ENDINGS.length}　成就 ${achievementSummary(meta)}　历事 ${meta.totalEvents}`, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.textDim,
    }).setOrigin(0.5));

    const firstUnlocked = ENDINGS.find((e) => meta.endings.includes(e.id))?.id;
    const current = selectedId ?? firstUnlocked ?? ENDINGS[0].id;
    const currentEnding = ENDINGS.find((e) => e.id === current) ?? ENDINGS[0];
    const unlocked = meta.endings.includes(currentEnding.id);
    const life = meta.endingLives[currentEnding.id];

    // 左侧：结局列表
    ENDINGS.forEach((e, idx) => {
      const isUnlocked = meta.endings.includes(e.id);
      const active = e.id === currentEnding.id;
      const label = isUnlocked ? `【${e.title}】` : '【？？？】';
      const btn = makeButton(this, 330, 194 + idx * 21, `${String(idx + 1).padStart(2, '0')} ${label}`, () => this.openGallery(e.id), {
        width: 220,
        height: 20,
        fontSize: FONT_SIZE.sm,
        color: active ? HEX.gold : isUnlocked ? HEX.text : HEX.textDim,
        border: active ? COLORS.gold : COLORS.border,
        fill: active ? COLORS.paperActive : COLORS.panel,
      });
      ctn.add(btn);
    });

    // 右侧：选中结局详情
    ctn.add(drawPanel(this, 470, 182, 580, 350, { fill: COLORS.panelLight, alpha: 0.75 }));
    ctn.add(this.add.text(760, 202, unlocked ? `【${currentEnding.title}】` : '【？？？】', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.md,
      color: unlocked ? HEX.gold : HEX.textDim,
      align: 'center',
    }).setOrigin(0.5, 0));
    const desc = unlocked
      ? currentEnding.description
      : `尚未达成。线索：${endingHintText(currentEnding.id, false)}`;
    ctn.add(this.add.text(500, 250, desc, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: unlocked ? HEX.text : HEX.textDim,
      lineSpacing: 10,
      wordWrap: wrapStyle(520),
    }));
    ctn.add(this.add.text(760, 470, unlocked ? (life ? `达成于第 ${life} 世` : '已达成') : '尚未达成', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: unlocked ? HEX.gold : HEX.textDim,
    }).setOrigin(0.5));

    const close = makeButton(this, GAME_WIDTH / 2, 570, '关 闭', () => {
      this.galleryContainer?.destroy(true);
      this.galleryContainer = undefined;
    }, { width: 140, height: 34 });
    ctn.add(close);
    ctn.add(this.add.text(470, 520, `成就 ${achievementSummary(meta)}（轮回解锁，奖励传承点）`, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.textDim,
    }).setOrigin(0.5));
    ctn.add(this.add.text(470, 542, echoHint, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.textDim,
    }).setOrigin(0.5));
    fadeIn(this, ctn, 160);
  }
}
