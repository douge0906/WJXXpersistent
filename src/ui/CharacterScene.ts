import Phaser from 'phaser';
import { makeDraft, rollTalentIds, startGame } from '../core/engine';
import { createLedger } from '../core/replay';
import type { CharacterDraft } from '../core/character';
import { saveGame } from '../core/save';
import { loadMeta, normalizeMeta, REROLL_TALENT_COST } from '../core/meta';
import type { MetaProgress } from '../core/types';
import { TALENT_BY_ID } from '../core/talents';
import { ENDINGS } from '../content/endings';
import { COLORS, HEX, FONT_STACK, FONT_SIZE, GAME_WIDTH, GAME_HEIGHT } from './theme';
import { makeButton, drawPanel } from './widgets';
import { drawNightScene } from './TitleScene';

export class CharacterScene extends Phaser.Scene {
  private seed = 0;
  private counter = 0;
  private draft!: CharacterDraft;
  private meta!: MetaProgress;
  private rollsLeft = 3;
  private rootText!: Phaser.GameObjects.Text;
  private attrText!: Phaser.GameObjects.Text;
  private talentText!: Phaser.GameObjects.Text;
  private legacyText!: Phaser.GameObjects.Text;
  private rerollBtn!: Phaser.GameObjects.Container;
  private talentBtn!: Phaser.GameObjects.Container;

  constructor() {
    super('Character');
  }

  init(data: { seed?: number; meta?: any }): void {
    this.seed = data?.seed ?? Math.floor(Math.random() * 0xffffffff);
    this.counter = 0;
    this.rollsLeft = 3;
    this.meta = normalizeMeta(data?.meta ?? loadMeta());
  }

  create(): void {
    drawNightScene(this);
    this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x120a04, 0.38);

    this.add.text(GAME_WIDTH / 2, 86, '命 格 初 定', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.lg,
      color: HEX.goldBright,
      fontStyle: 'bold',
      stroke: '#2a1606',
      strokeThickness: 6,
      shadow: { offsetX: 0, offsetY: 3, color: '#000000', blur: 8, fill: true, stroke: true },
    }).setOrigin(0.5);

    this.add.text(GAME_WIDTH / 2, 126, '凡入仙途者，先看灵根，再看心性。', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: '#efdcb6',
      stroke: '#241305',
      strokeThickness: 3,
    }).setOrigin(0.5);

    drawPanel(this, 300, 156, 680, 300, { fill: COLORS.panel, alpha: 0.95 });

    // P21：像素主角立绘与灵根水晶（纯装饰，保持既有文字与按钮坐标）
    if (this.textures.exists('px_hero')) {
      const portrait = this.add.image(348, 248, 'px_hero').setScale(2);
      this.tweens.add({ targets: portrait, y: 243, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    if (this.textures.exists('px_icons')) {
      const crystal = this.add.image(932, 250, 'px_icons', 'icon_3').setDisplaySize(36, 36);
      this.tweens.add({ targets: crystal, alpha: 0.65, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }

    this.rootText = this.add.text(GAME_WIDTH / 2, 190, '', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.md,
      color: HEX.gold,
      align: 'center',
      lineSpacing: 6,
    }).setOrigin(0.5, 0);

    this.attrText = this.add.text(GAME_WIDTH / 2, 286, '', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.text,
      align: 'center',
      lineSpacing: 8,
    }).setOrigin(0.5, 0);

    this.talentText = this.add.text(GAME_WIDTH / 2, 352, '', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.gold,
      align: 'center',
      lineSpacing: 6,
      wordWrap: { width: 620 },
    }).setOrigin(0.5, 0);

    drawPanel(this, 300, 466, 680, 90, { fill: COLORS.paperSoft, alpha: 0.94 });
    this.legacyText = this.add.text(320, 478, '', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.gold,
      lineSpacing: 6,
    });

    this.rerollBtn = makeButton(this, GAME_WIDTH / 2 - 260, 630, '', () => this.reroll(), {
      width: 180,
      height: 44,
    });
    this.talentBtn = makeButton(this, GAME_WIDTH / 2 - 60, 630, '', () => this.rerollTalent(), {
      width: 180,
      height: 44,
    });
    makeButton(this, GAME_WIDTH / 2 + 140, 630, '踏 上 仙 途', () => this.confirm(), {
      width: 180,
      height: 44,
      fill: 0xc9862c,
    });

    this.add.text(GAME_WIDTH / 2, 690, '灵根与出身决定起点，却决定不了结局。', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: '#efdcb6',
      stroke: '#241305',
      strokeThickness: 3,
    }).setOrigin(0.5);

    this.roll();
  }

  private get talentCount(): number {
    return this.meta.lives >= 1 ? 2 : 1;
  }

  private roll(): void {
    const r = makeDraft(this.seed, this.counter, this.talentCount);
    this.draft = r.draft;
    this.counter = r.counter;
    this.refresh();
  }

  private reroll(): void {
    if (this.rollsLeft <= 0) return;
    this.rollsLeft -= 1;
    this.roll();
  }

  private rerollTalent(): void {
    if (this.meta.legacyPoints < REROLL_TALENT_COST) return;
    this.meta.legacyPoints -= REROLL_TALENT_COST;
    const tr = rollTalentIds(this.seed, this.counter, this.talentCount);
    this.draft = { ...this.draft, talents: tr.talents };
    this.counter = tr.counter;
    this.refresh();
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
    const talents = (d.talents ?? []).map((id) => {
      const t = TALENT_BY_ID[id];
      return t ? `${t.name}：${t.description}` : id;
    });
    this.talentText.setText(`天赋：${talents.length ? talents.join('；') : '无'}`);

    this.legacyText.setText([
      `传承点余额：${this.meta.legacyPoints}　（转世时可分配属性/灵石，重掷天赋消耗 ${REROLL_TALENT_COST} 点）`,
      `已历 ${this.meta.lives} 世　历史最高境界：${this.meta.bestRealm}　已解锁结局：${this.meta.endings.length}/${ENDINGS.length}`,
    ]);

    const rTxt = this.rerollBtn.list[1] as Phaser.GameObjects.Text;
    rTxt.setText(`重 掷（剩 ${this.rollsLeft} 次）`);
    this.rerollBtn.setAlpha(this.rollsLeft > 0 ? 1 : 0.4);

    const tTxt = this.talentBtn.list[1] as Phaser.GameObjects.Text;
    tTxt.setText(`重掷天赋（${REROLL_TALENT_COST} 点）`);
    this.talentBtn.setAlpha(this.meta.legacyPoints >= REROLL_TALENT_COST ? 1 : 0.45);
  }

  private confirm(): void {
    const state = startGame(this.seed, this.counter, this.draft, this.meta);
    state.replay = createLedger(
      this.seed,
      this.counter,
      this.draft,
      this.meta,
      state,
    );
    saveGame(state);
    this.scene.start('Game', { state });
  }
}
