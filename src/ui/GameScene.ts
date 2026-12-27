import Phaser from 'phaser';
import {
  breakthroughChance,
  canBreakthrough,
  cultivationRate,
  dismissBreakthroughFlash,
  doAction,
  optionAvailable,
  reincarnate,
  resolveEventOption,
} from '../core/engine';
import { getRealm } from '../core/constants';
import { getTemplate } from '../content/events';
import { saveGame } from '../core/save';
import type { GameState } from '../core/types';
import { COLORS, HEX, FONT_STACK, GAME_WIDTH, GAME_HEIGHT } from './theme';
import { drawPanel, makeButton } from './widgets';

export class GameScene extends Phaser.Scene {
  private state!: GameState;
  private topText!: Phaser.GameObjects.Text;
  private leftText!: Phaser.GameObjects.Text;
  private logText!: Phaser.GameObjects.Text;
  private eventContainer?: Phaser.GameObjects.Container;
  private actionContainer?: Phaser.GameObjects.Container;

  constructor() {
    super('Game');
  }

  init(data: { state?: GameState }): void {
    if (data?.state) this.state = data.state;
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COLORS.bg);
    this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, COLORS.bg);

    // 顶部状态栏
    drawPanel(this, 12, 10, GAME_WIDTH - 24, 46, { fill: COLORS.panel, alpha: 0.95 });
    this.topText = this.add.text(28, 22, '', {
      fontFamily: FONT_STACK,
      fontSize: '15px',
      color: HEX.text,
    });

    // 左栏属性
    drawPanel(this, 12, 68, 240, 560, { fill: COLORS.panel, alpha: 0.92 });
    this.leftText = this.add.text(26, 84, '', {
      fontFamily: FONT_STACK,
      fontSize: '14px',
      color: HEX.text,
      lineSpacing: 10,
      wordWrap: { width: 212 },
    });

    // 中栏（事件/场景）
    drawPanel(this, 264, 68, 700, 560, { fill: COLORS.bgDeep, alpha: 0.75 });

    // 右栏日志
    drawPanel(this, 976, 68, 292, 560, { fill: COLORS.panel, alpha: 0.92 });
    this.add.text(990, 80, '道 途 见 闻', {
      fontFamily: FONT_STACK,
      fontSize: '14px',
      color: HEX.gold,
    });
    this.logText = this.add.text(990, 106, '', {
      fontFamily: FONT_STACK,
      fontSize: '12px',
      color: HEX.textDim,
      lineSpacing: 6,
      wordWrap: { width: 266 },
    });

    // 底部行动栏
    this.actionContainer = this.add.container(0, 0);

    this.renderAll();

    // 快捷键：空格=继续
    this.input.keyboard?.on('keydown-SPACE', () => {
      if (this.state.breakthroughFlash) {
        this.state = dismissBreakthroughFlash(this.state);
        saveGame(this.state);
        this.renderAll();
      }
    });
  }

  private setActionButtons(): void {
    this.actionContainer?.removeAll(true);
    const c = this.actionContainer!;
    if (this.state.dead) return;
    const actions: { key: 'cultivate' | 'rest' | 'wander'; label: string }[] = [
      { key: 'cultivate', label: '闭关修炼（1年）' },
      { key: 'rest', label: '静养调息（1年）' },
      { key: 'wander', label: '外出游历（1年）' },
    ];
    actions.forEach((a, i) => {
      const x = 264 + 100 + i * 190;
      const btn = makeButton(this, x, 660, a.label, () => {
        this.state = doAction(this.state, a.key);
        saveGame(this.state);
        this.renderAll();
      }, { width: 170, height: 40, fontSize: '15px' });
      c.add(btn);
    });
    if (canBreakthrough(this.state)) {
      const btn = makeButton(this, 264 + 100 + 3 * 190, 660, `冲击${getRealm(this.state.character.realmId + 1).name}（${Math.round(breakthroughChance(this.state) * 100)}%）`, () => {
        this.state = doAction(this.state, 'breakthrough');
        saveGame(this.state);
        this.renderAll();
      }, { width: 190, height: 40, fontSize: '15px', fill: 0x2a1a08, border: COLORS.orange, color: HEX.orange });
      c.add(btn);
    }
  }

  private renderAll(): void {
    this.renderTop();
    this.renderLeft();
    this.renderLog();
    this.eventContainer?.destroy(true);
    this.eventContainer = undefined;
    if (this.state.breakthroughFlash) {
      this.renderBreakthroughFlash();
      return;
    }
    if (this.state.dead) {
      this.renderDeath();
      return;
    }
    if (this.state.phase === 'event' && this.state.pendingEvent) {
      this.renderEvent();
    } else {
      this.renderIdle();
    }
    this.setActionButtons();
  }

  private renderTop(): void {
    const c = this.state.character;
    const realm = getRealm(c.realmId);
    const parts = [
      `${c.name} · ${c.origin}`,
      `${realm.name}境`,
      `年龄 ${c.age}/${c.lifespan}`,
      `灵石 ${c.spiritStones}`,
      `心魔 ${c.heartDemon}`,
      `修为 ${c.cultivation}/${realm.cultivationNeeded}`,
      `第 ${this.state.turn} 回合`,
    ];
    this.topText.setText(parts.join('   |   '));
  }

  private renderLeft(): void {
    const c = this.state.character;
    const realm = getRealm(c.realmId);
    const lines = [
      `【命格】`,
      `灵根：${c.spiritRoot.name}（×${c.spiritRoot.speed}）`,
      `出身：${c.origin}`,
      '',
      `【四维】`,
      `悟性  ${c.attributes.comprehension}`,
      `根骨  ${c.attributes.physique}`,
      `气运  ${c.attributes.luck}`,
      `心境  ${c.attributes.mood}`,
      '',
      `【状态】`,
      `气血  ${c.hp}/${c.maxHp}`,
      `心魔  ${c.heartDemon}/100`,
      `因果  ${c.karma}`,
      '',
      `【修行】`,
      `境界  ${realm.name}${realm.stages > 1 ? ' · 第' + c.stage + '层' : ''}`,
      `修炼效率 ×${cultivationRate(this.state).toFixed(2)}`,
    ];
    if (canBreakthrough(this.state)) {
      lines.push('', `★ 修为已满，可冲击${getRealm(c.realmId + 1).name}`);
      lines.push(`成功率 ${Math.round(breakthroughChance(this.state) * 100)}%`);
    } else if (c.realmId < 9) {
      lines.push('', `下一境：${getRealm(c.realmId + 1).name}`);
    }
    this.leftText.setText(lines.join('\n'));
  }

  private renderLog(): void {
    const logs = this.state.logs.slice(-22).reverse();
    this.logText.setText(logs.map((l) => `· ${l.text}`).join('\n'));
  }

  private renderIdle(): void {
    const c = this.add.container(0, 0);
    this.eventContainer = c;
    c.add(this.add.text(614, 110, '云 海 静 坐', {
      fontFamily: FONT_STACK,
      fontSize: '26px',
      color: HEX.gold,
    }).setOrigin(0.5));
    c.add(this.add.text(614, 170, '选择下方行动，度过一年。', {
      fontFamily: FONT_STACK,
      fontSize: '16px',
      color: HEX.textDim,
    }).setOrigin(0.5));

    if (this.state.lastResolution) {
      const r = this.state.lastResolution;
      const box = drawPanel(this, 314, 230, 600, 260, { fill: COLORS.panel, alpha: 0.9 });
      c.add(box);
      c.add(this.add.text(334, 246, `【${r.title}】`, {
        fontFamily: FONT_STACK,
        fontSize: '18px',
        color: HEX.gold,
      }));
      c.add(this.add.text(334, 280, r.lines.join('\n'), {
        fontFamily: FONT_STACK,
        fontSize: '15px',
        color: HEX.text,
        lineSpacing: 8,
        wordWrap: { width: 560 },
      }));
      if (r.roll) c.add(this.dicePanel(334, 400, r.roll));
    }
  }

  private dicePanel(x: number, y: number, roll: NonNullable<GameState['lastRoll']>): Phaser.GameObjects.Text {
    const t = [
      `D100 = ${roll.roll}   加值 ${roll.totalBonus >= 0 ? '+' : ''}${roll.totalBonus}`,
      `总值 ${roll.total} vs DC ${roll.dc} → ${roll.success ? '成功' : '失败'}`,
    ].join('\n');
    return this.add.text(x, y, t, {
      fontFamily: FONT_STACK,
      fontSize: '14px',
      color: roll.success ? HEX.green : HEX.danger,
      lineSpacing: 4,
    });
  }

  private renderEvent(): void {
    const pe = this.state.pendingEvent!;
    const tpl = getTemplate(pe.templateId);
    if (!tpl) return;
    const c = this.add.container(0, 0);
    this.eventContainer = c;

    const box = drawPanel(this, 300, 96, 628, 500, { fill: COLORS.panel, alpha: 0.96 });
    c.add(box);
    c.add(this.add.text(324, 112, tpl.title, {
      fontFamily: FONT_STACK,
      fontSize: '24px',
      color: HEX.gold,
    }));
    c.add(this.add.text(324, 156, tpl.text, {
      fontFamily: FONT_STACK,
      fontSize: '16px',
      color: HEX.text,
      lineSpacing: 8,
      wordWrap: { width: 580 },
    }));

    let y = 250;
    for (const opt of tpl.options) {
      const avail = optionAvailable(this.state, opt);
      const label = opt.label;
      const hint = opt.hint ? `${opt.hint}` : '';
      const btnBg = this.add.rectangle(624, y + 20, 580, 56, 0x0d1526).setStrokeStyle(1, avail ? COLORS.gold : COLORS.border);
      const lbl = this.add.text(348, y + 8, label, {
        fontFamily: FONT_STACK,
        fontSize: '17px',
        color: avail ? HEX.gold : HEX.textDim,
      });
      const hnt = this.add.text(348, y + 32, hint, {
        fontFamily: FONT_STACK,
        fontSize: '12px',
        color: HEX.textDim,
      });
      c.add([btnBg, lbl, hnt]);
      if (avail) {
        btnBg.setInteractive({ useHandCursor: true });
        btnBg.on('pointerover', () => btnBg.setFillStyle(0x1a2740));
        btnBg.on('pointerout', () => btnBg.setFillStyle(0x0d1526));
        btnBg.on('pointerdown', () => {
          this.state = resolveEventOption(this.state, opt.id);
          saveGame(this.state);
          this.renderAll();
        });
      }
      y += 74;
    }
  }

  private renderBreakthroughFlash(): void {
    const f = this.state.breakthroughFlash!;
    const c = this.add.container(0, 0);
    this.eventContainer = c;
    const box = drawPanel(this, 360, 220, 560, 220, { fill: COLORS.panel, alpha: 0.97, stroke: COLORS.gold });
    c.add(box);
    c.add(this.add.text(640, 260, `突 破 · ${f.realmName}境`, {
      fontFamily: FONT_STACK,
      fontSize: '30px',
      color: HEX.gold,
      fontStyle: 'bold',
    }).setOrigin(0.5));
    c.add(this.add.text(640, 316, f.text, {
      fontFamily: FONT_STACK,
      fontSize: '17px',
      color: HEX.text,
      align: 'center',
      wordWrap: { width: 500 },
    }).setOrigin(0.5));
    const btn = makeButton(this, 640, 388, '继 续', () => {
      this.state = dismissBreakthroughFlash(this.state);
      saveGame(this.state);
      this.renderAll();
    }, { width: 140, height: 40 });
    c.add(btn);
  }

  private renderDeath(): void {
    const c = this.state.character;
    const ctn = this.add.container(0, 0);
    this.eventContainer = ctn;
    const box = drawPanel(this, 330, 150, 620, 380, { fill: COLORS.panel, alpha: 0.98, stroke: COLORS.danger });
    ctn.add(box);
    ctn.add(this.add.text(640, 190, '道 消 身 陨', {
      fontFamily: FONT_STACK,
      fontSize: '32px',
      color: HEX.danger,
      fontStyle: 'bold',
    }).setOrigin(0.5));
    const lines = [
      `${c.name}，享年 ${c.age} 岁，止步${getRealm(c.realmId).name}境。`,
      `死因：${this.state.deathReason}。`,
      `一生历事 ${this.state.stats.eventsResolved} 件，突破 ${this.state.stats.breakthroughs} 次，因果 ${c.karma}。`,
      `传承点：${this.state.legacyPoints}`,
    ];
    ctn.add(this.add.text(640, 246, lines.join('\n'), {
      fontFamily: FONT_STACK,
      fontSize: '16px',
      color: HEX.text,
      align: 'center',
      lineSpacing: 10,
      wordWrap: { width: 540 },
    }).setOrigin(0.5, 0));
    const b1 = makeButton(this, 520, 470, '轮 回 转 世', () => {
      this.state = reincarnate(this.state);
      saveGame(this.state);
      this.renderAll();
    }, { width: 160, height: 42 });
    const b2 = makeButton(this, 760, 470, '回 到 标 题', () => {
      this.scene.start('Title');
    }, { width: 160, height: 42 });
    ctn.add([b1, b2]);
  }
}

export { GAME_HEIGHT };
