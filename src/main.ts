import Phaser from 'phaser';
import { TitleScene } from './ui/TitleScene';
import { CharacterScene } from './ui/CharacterScene';
import { GameScene } from './ui/GameScene';
import { GAME_WIDTH, GAME_HEIGHT } from './ui/theme';
import '@fontsource/fusion-pixel-12px-proportional-sc/400.css';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game',
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  backgroundColor: '#0b1020',
  input: { activePointers: 2 },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [TitleScene, CharacterScene, GameScene],
};

async function boot(): Promise<void> {
  // 等像素字体就绪，避免首屏用回退字体测量导致排版错位
  const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
  if (fonts?.ready) {
    await Promise.race([fonts.ready, new Promise((r) => setTimeout(r, 1500))]);
  }
  new Phaser.Game(config);
}

void boot();
