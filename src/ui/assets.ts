import Phaser from 'phaser';

/** 开源像素美术素材注册表（CC0，见 public/assets/pixel/CREDITS.md） */
export const PIXEL_BASE = 'assets/pixel/';

export interface PixelAssetDef {
  key: string;
  file: string;
}

export const PIXEL_ASSETS: PixelAssetDef[] = [
  { key: 'px_village_bg', file: 'backgrounds/village_autumn_960.png' },
  { key: 'px_hero', file: 'characters/hero_portrait_32.png' },
  { key: 'px_hero_walk', file: 'characters/player_hero_4dir.png' },
  { key: 'px_hero_attack', file: 'characters/player_attack_4dir.png' },
  { key: 'px_npc', file: 'characters/rts_npc_and_cultivators_16.png' },
  { key: 'px_beasts', file: 'enemies/beasts_16.png' },
  { key: 'px_rogues', file: 'enemies/rogue_cultivators_16.png' },
  { key: 'px_pills', file: 'items/pills_elixirs_34.png' },
  { key: 'px_spells', file: 'items/spell_icons_34.png' },
  { key: 'px_treasures', file: 'items/treasures_34.png' },
  { key: 'px_weapons', file: 'items/weapons_talismans_34.png' },
  { key: 'px_cave', file: 'tiles/cave_mountain_shrine.png' },
  { key: 'px_landmarks', file: 'tiles/landmarks_village_sect_town.png' },
  { key: 'px_props', file: 'tiles/props_market_banner.png' },
  { key: 'px_sect_interior', file: 'tiles/sect_interior_16.png' },
  { key: 'px_spirit_field', file: 'tiles/spirit_field_16.png' },
  { key: 'px_terrain', file: 'tiles/terrain_16.png' },
  { key: 'px_water', file: 'tiles/water_16.png' },
  { key: 'px_panel_dialog', file: 'ui/panel_dialog_nineslice_320x180.png' },
  { key: 'px_panel_inventory', file: 'ui/panel_inventory_120x172.png' },
];

/** 派生拼贴纹理：把 16x16 图集块拼成 96x96 地图地块底纹 */
export const DERIVED_TILE_KEYS = [
  'tile_grass',
  'tile_dirt',
  'tile_water',
  'tile_spirit',
  'tile_stone',
  'tile_herb',
  'tile_wild',
] as const;

export type DerivedTileKey = (typeof DERIVED_TILE_KEYS)[number];

export const TILE_TINT: Record<string, number> = {
  sect: 0x9fb0c4,
  secret: 0x8f8fb0,
};

export function preloadPixelAssets(scene: Phaser.Scene): void {
  for (const a of PIXEL_ASSETS) {
    if (!scene.textures.exists(a.key)) scene.load.image(a.key, PIXEL_BASE + a.file);
  }
}

/** 从图集切出命名子帧，方便 add.image(x, y, key, frame) 使用 */
export function registerSubFrames(scene: Phaser.Scene): void {
  const addFrame = (texKey: string, frameName: string, sx: number, sy: number, w: number, h: number) => {
    const tex = scene.textures.exists(texKey) ? scene.textures.get(texKey) : null;
    if (!tex || tex.has(frameName)) return;
    tex.add(frameName, 0, sx, sy, w, h);
  };

  // 地标：4 列 80x104（0 村屋 / 1 白庙 / 2 城镇城门 / 3 喷泉）
  for (let i = 0; i < 4; i++) addFrame('px_landmarks', `lm_${i}`, i * 80, 0, 80, 104);
  // 洞窟/石门：4 列 2 行 48x48（0 洞口 / 1 拱门 / 2 石门 / 3 碎石；row1 地牢砖等）
  for (let i = 0; i < 8; i++) addFrame('px_cave', `cave_${i}`, (i % 4) * 48, Math.floor(i / 4) * 48, 48, 48);
  // 灵田 16x16：0..11
  for (let i = 0; i < 12; i++) addFrame('px_spirit_field', `sf_${i}`, (i % 4) * 16, Math.floor(i / 4) * 16, 16, 16);
  // 集市道具 80x88：0 摊位 / 1 长椅 / 2 木箱 / 3 陶罐 / 4 旗幡 / 5 碎石
  for (let i = 0; i < 6; i++) addFrame('px_props', `prop_${i}`, i * 80, 0, 80, 88);
  // 妖兽 16x16：4 列 2 行
  for (let i = 0; i < 8; i++) addFrame('px_beasts', `beast_${i}`, (i % 4) * 16, Math.floor(i / 4) * 16, 16, 16);
  // 敌对修士 16x16：8 列 2 行
  for (let i = 0; i < 16; i++) addFrame('px_rogues', `rogue_${i}`, (i % 8) * 16, Math.floor(i / 8) * 16, 16, 16);
  // 地格人物 16x16：8 列 2 行
  for (let i = 0; i < 16; i++) addFrame('px_npc', `npc_${i}`, (i % 8) * 16, Math.floor(i / 8) * 16, 16, 16);
  // 物品图标 34x34：8 列 2 行
  for (let i = 0; i < 16; i++) {
    addFrame('px_pills', `pill_${i}`, (i % 8) * 34, Math.floor(i / 8) * 34, 34, 34);
    addFrame('px_spells', `spell_${i}`, (i % 8) * 34, Math.floor(i / 8) * 34, 34, 34);
    addFrame('px_treasures', `treasure_${i}`, (i % 8) * 34, Math.floor(i / 8) * 34, 34, 34);
    addFrame('px_weapons', `weapon_${i}`, (i % 8) * 34, Math.floor(i / 8) * 34, 34, 34);
  }
}

/** 用图集 16x16 块拼出 96x96 地块底纹（1:1 像素，无缩放失真） */
function buildTiledTexture(
  scene: Phaser.Scene,
  key: string,
  srcKey: string,
  srcCols: number,
  pattern: number[],
  jitterSeed = 1,
): void {
  if (scene.textures.exists(key)) return;
  if (!scene.textures.exists(srcKey)) return;
  const img = scene.textures.get(srcKey).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  const canvasTex = scene.textures.createCanvas(key, 96, 96);
  if (!canvasTex) return;
  const ctx = canvasTex.getContext();
  ctx.imageSmoothingEnabled = false;
  let s = jitterSeed * 9301 + 49297;
  const next = () => {
    s = (s * 9301 + 49297) % 233280;
    return Math.floor((s / 233280) * pattern.length);
  };
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 6; col++) {
      const idx = pattern[next()];
      const sx = (idx % srcCols) * 16;
      const sy = Math.floor(idx / srcCols) * 16;
      ctx.drawImage(img, sx, sy, 16, 16, col * 16, row * 16, 16, 16);
    }
  }
  canvasTex.refresh();
}

/** 创建派生地块底纹与角色动画（在 BootScene 预加载完成后调用） */
export function buildPixelDerived(scene: Phaser.Scene): void {
  // 像素风必须最近邻采样，缩放后保持硬边像素
  for (const a of PIXEL_ASSETS) {
    if (scene.textures.exists(a.key)) scene.textures.get(a.key).setFilter(Phaser.Textures.FilterMode.NEAREST);
  }
  registerSubFrames(scene);
  // terrain_16.png（4 列 4 行，共 13 块）：0-2 草，3-6 草土边，7-9 沙角，10-12 土路
  buildTiledTexture(scene, 'tile_grass', 'px_terrain', 4, [0, 0, 1, 0, 2, 0, 1], 3);
  buildTiledTexture(scene, 'tile_dirt', 'px_terrain', 4, [3, 4, 5, 6, 4], 5);
  buildTiledTexture(scene, 'tile_wild', 'px_terrain', 4, [0, 1, 10, 0, 12, 11, 3, 2], 7);
  // water_16.png（4 列 4 行）：12-15 直岸，8-11 河湾，4-7 岸边
  buildTiledTexture(scene, 'tile_water', 'px_water', 4, [12, 13, 14, 15, 8, 9, 10, 11], 9);
  // spirit_field_16.png（4 列 3 行）：0-1 土，2-6 土边，7 种子，8 黄花，9 红果，10 麦，11 木箱
  buildTiledTexture(scene, 'tile_spirit', 'px_terrain', 4, [0, 0, 1, 2, 0], 11);
  buildTiledTexture(scene, 'tile_herb', 'px_terrain', 4, [0, 1, 2, 0, 1], 13);
  // 石地：用 terrain 的沙土角 7-9 混 10-12
  buildTiledTexture(scene, 'tile_stone', 'px_terrain', 4, [4, 5, 6, 3, 5], 15);

  // 角色行走动画：player_hero_4dir.png 16x32 帧，4 列 4 行，行序 DOWN/RIGHT/UP/LEFT
  if (scene.textures.exists('px_hero_walk') && !scene.anims.exists('hero-walk-down')) {
    // 由于未切帧，手动注册帧名 walk_0..15
    const tex = scene.textures.get('px_hero_walk');
    for (let i = 0; i < 16; i++) {
      if (!tex.has(`walk_${i}`)) {
        tex.add(`walk_${i}`, 0, (i % 4) * 16, Math.floor(i / 4) * 32, 16, 32);
      }
    }
    const dirs = ['down', 'right', 'up', 'left'];
    dirs.forEach((dir, row) => {
      scene.anims.create({
        key: `hero-walk-${dir}`,
        frames: [0, 1, 0, 2].map((c) => ({ key: 'px_hero_walk', frame: `walk_${row * 4 + c}` })),
        frameRate: 8,
        repeat: -1,
      });
    });
    // 攻击动画：player_attack_4dir.png 32x32，行序 DOWN/UP/LEFT/RIGHT
    const atk = scene.textures.get('px_hero_attack');
    for (let i = 0; i < 16; i++) {
      if (!atk.has(`atk_${i}`)) atk.add(`atk_${i}`, 0, (i % 4) * 32, Math.floor(i / 4) * 32, 32, 32);
    }
    ['down', 'up', 'left', 'right'].forEach((dir, row) => {
      scene.anims.create({
        key: `hero-atk-${dir}`,
        frames: [0, 1, 2, 3].map((c) => ({ key: 'px_hero_attack', frame: `atk_${row * 4 + c}` })),
        frameRate: 10,
        repeat: 0,
      });
    });
  }
}


/** 地图地格底纹映射 */
export const TILE_TEXTURE: Record<string, DerivedTileKey> = {
  town: 'tile_dirt',
  village: 'tile_dirt',
  sect: 'tile_stone',
  spirit: 'tile_spirit',
  herb: 'tile_herb',
  secret: 'tile_stone',
  river: 'tile_water',
  wild: 'tile_grass',
};

/** 地格地标精灵帧：返回 [纹理key, 帧名, 显示宽, 显示高] */
export const TILE_LANDMARK: Record<string, [string, string, number, number]> = {
  town: ['px_landmarks', 'lm_2', 34, 44],
  village: ['px_landmarks', 'lm_0', 34, 44],
  sect: ['px_landmarks', 'lm_1', 34, 44],
  spirit: ['px_landmarks', 'lm_3', 34, 44],
  secret: ['px_cave', 'cave_1', 34, 34],
  herb: ['px_spirit_field', 'sf_8', 26, 26],
  wild: ['px_props', 'prop_5', 20, 22],
};

/** 根据 NPC 职业/编号挑选人物精灵帧 */
export function npcFrame(role: string, id: number): string {
  const map: Record<string, number> = {
    散修: 0, 行脚商人: 1, 宗门弟子: 2, 长老: 3, 丹师: 4, 器师: 5,
    游方剑客: 6, 药师: 7, 符师: 8, 驭兽师: 9,
  };
  const base = map[role];
  // 同职业交替两帧配色，避免同地人物一模一样
  const n = base !== undefined ? base + (id % 2) : (id % 16);
  return `npc_${n % 16}`;
}

/** 物品图标帧分配 */
export function pillFrame(id: string, n = 8): string { return `pill_${Math.abs(hashStr(id)) % n}`; }
export function spellFrame(id: string, n = 8): string { return `spell_${Math.abs(hashStr(id)) % n}`; }
export function treasureFrame(id: string, n = 8): string { return `treasure_${Math.abs(hashStr(id)) % n}`; }
export function weaponFrame(id: string, n = 8): string { return `weapon_${Math.abs(hashStr(id)) % n}`; }
export function beastFrame(id: string, n = 8): string { return `beast_${Math.abs(hashStr(id)) % n}`; }

function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return h;
}
