import Phaser from 'phaser';
import { makeDraft, startGame } from '../core/engine';
import type { CharacterDraft } from '../core/character';
import { saveGame } from '../core/save';
import { COLORS, HEX, FONT_STACK, FONT_SIZE, GAME_WIDTH, GAME_HEIGHT } from './theme';
import { makeButton, drawPanel } from './widgets';
import { drawNightScene } from './TitleScene';

export class CharacterScene extends Phaser.Scene {
  private seed = 0;
  private counter = 0;
  private draft!: CharacterDraft;
  private rollsLeft = 3;
  private rootText!: Phaser.GameObjects.Text;
  private attrText!: Phaser.GameObjects.Text;
  private rerollBtn!: Phaser.GameObjects.Container;

  constructor() {
    super('Character');
  }

  init(data: { seed?: number }): void {
    this.seed = data?.seed ?? Math.floor(Math.random() * 0xffffffff);
    this.counter = 0;
    this.rollsLeft = 3;
  }

  create(): void {
    drawNightScene(this);
    this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, COLORS.bgDeep, 0.55);

    this.add.text(GAME_WIDTH / 2, 96, '命 格 初 定', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.lg,
      color: HEX.gold,
      fontStyle: 'bold',
    }).setOrigin(0.5);

    this.add.text(GAME_WIDTH / 2, 138, '凡入仙途者，先看灵根，再看心性。', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.textDim,
    }).setOrigin(0.5);

    drawPanel(this, 340, 180, 600, 300, { fill: COLORS.panel, alpha: 0.95 });

    this.rootText = this.add.text(GAME_WIDTH / 2, 230, '', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.md,
      color: HEX.gold,
      align: 'center',
      lineSpacing: 10,
    }).setOrigin(0.5, 0);

    this.attrText = this.add.text(GAME_WIDTH / 2, 330, '', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.text,
      align: 'center',
      lineSpacing: 10,
    }).setOrigin(0.5, 0);

    this.rerollBtn = makeButton(this, GAME_WIDTH / 2 - 150, 540, '', () => this.reroll(), {
      width: 180,
      height: 44,
    });
    makeButton(this, GAME_WIDTH / 2 + 30, 540, '踏 上 仙 途', () => this.confirm(), {
      width: 180,
      height: 44,
      fill: 0x1a2740,
    });

    this.add.text(GAME_WIDTH / 2, 590, '灵根与出身决定起点，却决定不了结局。', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.textDim,
    }).setOrigin(0.5);

    this.roll();
  }

  private roll(): void {
    const r = makeDraft(this.seed, this.counter);
    this.draft = r.draft;
    this.counter = r.counter;
    this.refresh();
  }

  private reroll(): void {
    if (this.rollsLeft <= 0) return;
    this.rollsLeft -= 1;
    this.roll();
  }

  private refresh(): void {
    const d = this.draft;
    this.rootText.setText([
      `${d.name}  ·  ${d.origin}出身`,
      `灵根：${d.spiritRoot.name}（品级 ${d.spiritRoot.grade}，修炼速度 ×${d.spiritRoot.speed}）`,
      `${d.originDesc}`,
    ]);
    this.attrText.setText([
      `悟性 ${d.attributes.comprehension}    根骨 ${d.attributes.physique}`,
      `气运 ${d.attributes.luck}    心境 ${d.attributes.mood}`,
      `灵石 ${d.spiritStones}    寿元 80`,
    ]);
    const label = `重 掷（剩 ${this.rollsLeft} 次）`;
    const txt = this.rerollBtn.list[1] as Phaser.GameObjects.Text;
    txt.setText(label);
    this.rerollBtn.setAlpha(this.rollsLeft > 0 ? 1 : 0.4);
  }

  private confirm(): void {
    const state = startGame(this.seed, this.counter, this.draft);
    saveGame(state);
    this.scene.start('Game', { state });
  }
}
