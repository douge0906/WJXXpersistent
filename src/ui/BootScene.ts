import Phaser from 'phaser';
import { preloadPixelAssets, buildPixelDerived } from './assets';
import { COLORS, HEX, FONT_STACK, FONT_SIZE } from './theme';

/** 启动场景：预加载全部开源像素素材，构建派生地块纹理与动画 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    preloadPixelAssets(this);
    this.cameras.main.setBackgroundColor(COLORS.bg);
    this.add.text(640, 360, '万劫问仙 · 载入中…', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.textDim,
    }).setOrigin(0.5);
  }

  create(): void {
    buildPixelDerived(this);
    this.scene.start('Title');
  }
}
