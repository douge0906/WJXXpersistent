import Phaser from 'phaser';
import { TitleScene } from './ui/TitleScene';
import { CharacterScene } from './ui/CharacterScene';
import { GameScene } from './ui/GameScene';
import { BootScene } from './ui/BootScene';
import { GAME_WIDTH, GAME_HEIGHT } from './ui/theme';
import { loadSampleProposals, loadProposalsFromStorage } from './ai';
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
  scene: [BootScene, TitleScene, CharacterScene, GameScene],
};

async function boot(): Promise<void> {
  // 装载内置示例提案（均通过白名单校验才会入池；是否抽取由设置开关决定）
  loadSampleProposals();
  // P19：载入上次持久化的 AI 提案池（逐条重新过白名单校验）
  loadProposalsFromStorage();
  // 等像素字体就绪，避免首屏用回退字体测量导致排版错位
  const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
  if (fonts?.ready) {
    await Promise.race([fonts.ready, new Promise((r) => setTimeout(r, 1500))]);
  }
  new Phaser.Game(config);
}

void boot();
