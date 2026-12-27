import Phaser from 'phaser';
import {
  breakthroughChance,
  canBreakthrough,
  cultivationRate,
  dismissBreakthroughFlash,
  doAction,
  endMonth,
  optionAvailable,
  reincarnate,
  resolveEventOption,
  retreat,
  type TurnAction,
} from '../core/engine';
import { ENERGY_MAX, getRealm, MONTHS_PER_YEAR } from '../core/constants';
import { getTemplate } from '../content/events';
import { saveGame } from '../core/save';
import type { GameState } from '../core/types';
import { COLORS, HEX, FONT_STACK, FONT_SIZE, GAME_WIDTH, GAME_HEIGHT } from './theme';
import { drawPanel, makeButton, wrapStyle } from './widgets';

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
    drawPanel(this, 12, 8, GAME_WIDTH - 24, 40, { fill: COLORS.panel, alpha: 0.95 });
    this.topText = this.add.text(26, 20, '', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.text,
    });

    // 左栏属性
    drawPanel(this, 12, 56, 240, 556, { fill: COLORS.panel, alpha: 0.92 });
    this.leftText = this.add.text(24, 70, '', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.text,
      lineSpacing: 6,
      wordWrap: wrapStyle(216),
    });

    // 中栏（事件/场景）
    drawPanel(this, 264, 56, 700, 556, { fill: COLORS.bgDeep, alpha: 0.75 });

    // 右栏日志
    drawPanel(this, 976, 56, 292, 556, { fill: COLORS.panel, alpha: 0.92 });
    this.add.text(990, 68, '道 途 见 闻', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.gold,
    });
    this.logText = this.add.text(990, 94, '', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.textDim,
      lineSpacing: 4,
      wordWrap: wrapStyle(264),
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
    if (this.state.phase === 'event') return;
    if (this.state.breakthroughFlash) return;
    const energy = this.state.energy;
    const noEnergy = energy <= 0;

    const row1: { key: TurnAction; label: string }[] = [
      { key: 'cultivate', label: '打坐修炼' },
      { key: 'rest', label: '静养调息' },
      { key: 'wander', label: '外出游历' },
    ];
    row1.forEach((a, i) => {
      const x = 344 + i * 180;
      const btn = makeButton(this, x, 632, `${a.label} · 1精力`, () => {
        this.state = doAction(this.state, a.key);
        saveGame(this.state);
        this.renderAll();
      }, { width: 160, height: 40, fontSize: FONT_SIZE.sm, disabled: noEnergy });
      c.add(btn);
    });

    // 突破按钮
    if (canBreakthrough(this.state)) {
      const next = getRealm(this.state.character.realmId + 1).name;
      const btn = makeButton(this, 884, 632, `冲击${next} ${Math.round(breakthroughChance(this.state) * 100)}%`, () => {
        this.state = doAction(this.state, 'breakthrough');
        saveGame(this.state);
        this.renderAll();
      }, { width: 160, height: 40, fontSize: FONT_SIZE.sm, fill: 0x2a1a08, border: COLORS.orange, color: HEX.orange, disabled: noEnergy });
      c.add(btn);
    } else {
      const btn = makeButton(this, 884, 632, '修为未满', () => {}, { width: 160, height: 40, fontSize: FONT_SIZE.sm, disabled: true });
      c.add(btn);
    }

    // 第二排：闭关 1/3/10 年 + 结束本月
    const retreats = [1, 3, 10];
    retreats.forEach((y, i) => {
      const x = 344 + i * 180;
      const btn = makeButton(this, x, 684, `闭关 ${y} 年`, () => {
        this.state = retreat(this.state, y);
        saveGame(this.state);
        this.renderAll();
      }, { width: 160, height: 40, fontSize: FONT_SIZE.sm });
      c.add(btn);
    });
    const endBtn = makeButton(this, 884, 684, '结束本月', () => {
      this.state = endMonth(this.state);
      saveGame(this.state);
      this.renderAll();
    }, { width: 160, height: 40, fontSize: FONT_SIZE.sm, border: COLORS.border, color: HEX.text });
    c.add(endBtn);
  }

  private renderAll(): void {
    // 测试钩子：供 E2E 读取真实状态做断言（不参与游戏逻辑）
    (window as unknown as { __wanjie?: { state: GameState } }).__wanjie = { state: this.state };
    this.renderTop();
    this.renderLeft();
    this.renderLog();
    this.eventContainer?.destroy(true);
    this.eventContainer = undefined;
    this.actionContainer?.removeAll(true);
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
      return;
    }
    this.renderIdle();
    this.setActionButtons();
  }

  private renderTop(): void {
    const c = this.state.character;
    const realm = getRealm(c.realmId);
    const energyDots = '●'.repeat(this.state.energy) + '○'.repeat(Math.max(0, ENERGY_MAX - this.state.energy));
    const parts = [
      `${c.name}·${c.origin}`,
      `${realm.name}境`,
      `${c.age}岁 ${this.state.month}月`,
      `灵石 ${c.spiritStones}`,
      `心魔 ${c.heartDemon}`,
      `修为 ${c.cultivation}/${realm.cultivationNeeded}`,
      `精力 ${this.state.energy}/${ENERGY_MAX} ${energyDots}`,
    ];
    this.topText.setText(parts.join('  |  '));
  }

  private renderLeft(): void {
    const c = this.state.character;
    const realm = getRealm(c.realmId);
    const lines = [
      `【命格】`,
      `灵根  ${c.spiritRoot.name}（×${c.spiritRoot.speed}）`,
      `出身  ${c.origin}`,
      ``,
      `【四维】`,
      `悟性 ${c.attributes.comprehension}    根骨 ${c.attributes.physique}`,
      `气运 ${c.attributes.luck}    心境 ${c.attributes.mood}`,
      ``,
      `【状态】`,
      `气血 ${c.hp}/${c.maxHp}`,
      `心魔 ${c.heartDemon}/100`,
      `因果 ${c.karma}`,
      ``,
      `【修行】`,
      `境界  ${realm.name}${realm.stages > 1 ? ' · 第' + c.stage + '层' : ''}`,
      `效率  ×${cultivationRate(this.state).toFixed(2)}`,
    ];
    if (canBreakthrough(this.state)) {
      lines.push('', `★ 修为已满，可冲击${getRealm(c.realmId + 1).name}`);
      lines.push(`成功率 ${Math.round(breakthroughChance(this.state) * 100)}%`);
    } else if (c.realmId < 9) {
      lines.push('', `下一境  ${getRealm(c.realmId + 1).name}`);
    }
    this.leftText.setText(lines.join('\n'));
  }

  private renderLog(): void {
    const logs = this.state.logs.slice(-20).reverse();
    this.logText.setText(logs.map((l) => `· ${l.text}`).join('\n'));
  }

  private renderIdle(): void {
    const c = this.add.container(0, 0);
    this.eventContainer = c;
    c.add(this.add.text(614, 104, '云 海 静 坐', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.lg,
      color: HEX.gold,
    }).setOrigin(0.5));
    const sub = this.state.energy > 0
      ? `本月尚余 ${this.state.energy} 点精力：打坐、静养或游历各耗 1 点；也可闭关快进或结束本月。`
      : '精力已尽，请结束本月或闭关。';
    c.add(this.add.text(614, 150, sub, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.textDim,
      align: 'center',
      wordWrap: wrapStyle(640),
    }).setOrigin(0.5, 0));

    if (this.state.lastResolution) {
      const r = this.state.lastResolution;
      const box = drawPanel(this, 314, 190, 600, 250, { fill: COLORS.panel, alpha: 0.9 });
      c.add(box);
      c.add(this.add.text(334, 206, `【${r.title}】`, {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.md,
        color: HEX.gold,
      }));
      c.add(this.add.text(334, 244, r.lines.join('\n'), {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: HEX.text,
        lineSpacing: 6,
        wordWrap: wrapStyle(560),
      }));
      if (r.roll) c.add(this.dicePanel(334, 360, r.roll));
    }

    // 本月记事摘要
    const recent = this.state.logs.slice(-5).reverse().map((l) => `· ${l.text}`).join('\n');
    if (recent) {
      c.add(this.add.text(314, 470, recent, {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: HEX.textDim,
        lineSpacing: 4,
        wordWrap: wrapStyle(600),
      }));
    }
  }

  private dicePanel(x: number, y: number, roll: NonNullable<GameState['lastRoll']>): Phaser.GameObjects.Text {
    const t = [
      `D100 = ${roll.roll}   加值 ${roll.totalBonus >= 0 ? '+' : ''}${roll.totalBonus}`,
      `总值 ${roll.total} vs DC ${roll.dc} → ${roll.success ? '成功' : '失败'}`,
    ].join('\n');
    return this.add.text(x, y, t, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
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

    const box = drawPanel(this, 300, 80, 628, 508, { fill: COLORS.panel, alpha: 0.96 });
    c.add(box);
    c.add(this.add.text(324, 96, tpl.title, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.md,
      color: HEX.gold,
    }));
    c.add(this.add.text(324, 140, tpl.text, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.text,
      lineSpacing: 6,
      wordWrap: wrapStyle(580),
    }));

    let y = 236;
    for (const opt of tpl.options) {
      const avail = optionAvailable(this.state, opt);
      const btnBg = this.add.rectangle(624, y + 20, 580, 56, 0x0d1526).setStrokeStyle(1, avail ? COLORS.gold : COLORS.border);
      const lbl = this.add.text(348, y + 8, opt.label, {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: avail ? HEX.gold : HEX.textDim,
      });
      const hnt = this.add.text(348, y + 32, opt.hint ?? '', {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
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
      fontSize: FONT_SIZE.lg,
      color: HEX.gold,
    }).setOrigin(0.5));
    c.add(this.add.text(640, 316, f.text, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.text,
      align: 'center',
      wordWrap: wrapStyle(500),
    }).setOrigin(0.5));
    const btn = makeButton(this, 640, 388, '继 续', () => {
      this.state = dismissBreakthroughFlash(this.state);
      saveGame(this.state);
      this.renderAll();
    }, { width: 160, height: 40 });
    c.add(btn);
  }

  private renderDeath(): void {
    const c = this.state.character;
    const ctn = this.add.container(0, 0);
    this.eventContainer = ctn;
    const box = drawPanel(this, 330, 140, 620, 380, { fill: COLORS.panel, alpha: 0.98, stroke: COLORS.danger });
    ctn.add(box);
    ctn.add(this.add.text(640, 180, '道 消 身 陨', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.lg,
      color: HEX.danger,
    }).setOrigin(0.5));
    const lines = [
      `${c.name}，享年 ${c.age} 岁，止步${getRealm(c.realmId).name}境。`,
      `死因：${this.state.deathReason}。`,
      `一生历事 ${this.state.stats.eventsResolved} 件，突破 ${this.state.stats.breakthroughs} 次，因果 ${c.karma}。`,
      `闭关 ${this.state.retreatYears} 年，历 ${Math.floor(this.state.year / MONTHS_PER_YEAR)} 载 ${this.state.month} 月。`,
      `传承点：${this.state.legacyPoints}`,
    ];
    ctn.add(this.add.text(640, 236, lines.join('\n'), {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.text,
      align: 'center',
      lineSpacing: 8,
      wordWrap: wrapStyle(540),
    }).setOrigin(0.5, 0));
    const b1 = makeButton(this, 520, 462, '轮 回 转 世', () => {
      this.state = reincarnate(this.state);
      saveGame(this.state);
      this.renderAll();
    }, { width: 160, height: 42 });
    const b2 = makeButton(this, 760, 462, '回 到 标 题', () => {
      this.scene.start('Title');
    }, { width: 160, height: 42 });
    ctn.add([b1, b2]);
  }
}

export { GAME_HEIGHT };
