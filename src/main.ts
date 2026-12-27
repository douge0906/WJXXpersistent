import Phaser from 'phaser';
import { TitleScene } from './ui/TitleScene';
import { CharacterScene } from './ui/CharacterScene';
import { GameScene } from './ui/GameScene';
import { GAME_WIDTH, GAME_HEIGHT } from './ui/theme';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game',
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  backgroundColor: '#0b1020',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [TitleScene, CharacterScene, GameScene],
};

new Phaser.Game(config);
