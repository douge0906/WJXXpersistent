# 《万劫问仙》像素美术素材清单（CREDITS）

> 本目录下 20 张精选 PNG 均由 `assets/sources/` 中的开源仓库素材裁剪/拼合而来，
> 全部采用 **CC0 1.0 Universal（公有领域贡献）**，可自由用于个人、教育及商业用途，
> 无需署名（感谢原作者署名，详见各条）。所有文件均经 PIL 完整解码校验，非 0 字节。
> 原始仓库与完整素材保留在 `assets/sources/`；落地文件位于 `public/assets/pixel/`。
> 生成脚本：`.tmp/assetwork/build/make_assets.py`（临时目录，非运行时依赖）。

## 许可证原文要点

- **CC0 1.0**（https://creativecommons.org/publicdomain/zero/1.0/）：
  "You can copy, modify, distribute and perform the work, even for commercial purposes,
  all without asking permission."（可复制、修改、分发、演绎，包括商业目的，无需额外许可）
- Kenney 各包 LICENSE.txt：`License: (Creative Commons Zero, CC0) ... You can use this
  content for personal, educational, and commercial purposes. Support by crediting
  'Kenney' or 'www.kenney.nl' (this is not a requirement)`
- OGA 496 icons（7Soul1）：页面标注 CC0；作者 Henrique Lazarini (7Soul1)。
- Golden UI（Buch）：OpenGameArt 页面标注 CC0。
- Zelda-like tilesets and sprites（ArMM1998 / LPC）：OpenGameArt 页面标注 CC0。
- Mage City Arcanos（Hyptosis）：OpenGameArt 页面标注 CC0。
- Trees and Bushes（Luis Zuno / @ansimuz）：随包 `license.txt` 原文 CC0（未入选最终 20 张，仅留源）。

## 源仓库列表（全部已下载到 `assets/sources/`，单个 < 30MB）

| 本地目录 | 来源 URL | 说明 |
|---|---|---|
| `kenney-tiny-town` | https://github.com/shorepine/kenney（Kenney 全量镜像，pinned commit） | Kenney Tiny Town，CC0 |
| `kenney-tiny-dungeon` | 同上 | Kenney Tiny Dungeon，CC0 |
| `kenney-tiny-battle` | 同上 | Kenney Tiny Battle，CC0 |
| `kenney-tiny-farm` | 同上 | Kenney Tiny Farm，CC0 |
| `kenney-rts-medieval-pixel` | 同上 | Kenney RTS Medieval (Pixel)，CC0 |
| `kenney-micro-roguelike` | 同上 | Kenney Micro Roguelike，CC0（备用） |
| `kenney-roguelike-city` | 同上 | Kenney Roguelike City Pack，CC0（备用） |
| `oga-zelda-like-tilesets` | https://opengameart.org/content/zelda-like-tilesets-and-sprites | ArMM1998 / LPC，CC0 |
| `oga-496-pixel-art-icons` | https://opengameart.org/content/496-pixel-art-icons-for-medievalfantasy-rpg | 7Soul1 496 图标，CC0 |
| `oga-golden-ui` | https://opengameart.org/content/golden-ui | Buch，CC0 |
| `oga-mage-city-arcanos` | https://opengameart.org/content/mage-city-arcanos | Hyptosis，CC0 |
| `oga-trees-and-bushes` | https://opengameart.org/content/trees-bushes | Luis Zuno，CC0（备用，未入选） |

---
## tiles/ — 地形 / 地标 / 建筑瓦片（16x16 像素瓦片与地标合图，RGBA 透明底）

### `tiles/cave_mountain_shrine.png`

- 尺寸：192x96 px，模式：RGBA，文件大小：2845 字节
- 作者：ArMM1998; Kenney (kenney.nl)
- 许可证：CC0 1.0 — https://creativecommons.org/publicdomain/zero/1.0/
- 来源仓库/页面：https://opengameart.org/content/zelda-like-tilesets-and-sprites; https://github.com/shorepine/kenney -> Tiny Dungeon
- 原始文件/取图范围：Overworld.png cave mouth(186,402,28x33)；stone arch(168,504,48x40)；stone arch(392,504,48x40)；Overworld.png rubble(592,41,32x39)；Tiny Dungeon tile_0000,0001,0002,0040..0044
- 帧布局与用法：4 cols x 2 cell 48x48: row0 cave mouth, sect maze arch, cave arch, rubble; row1 dungeon stone floor/wall/stairs/pillar tiles (16x16 centered in 48 cells)

### `tiles/landmarks_village_sect_town.png`

- 尺寸：320x104 px，模式：RGBA，文件大小：6037 字节
- 作者：ArMM1998
- 许可证：CC0 1.0 — https://creativecommons.org/publicdomain/zero/1.0/
- 来源仓库/页面：https://opengameart.org/content/zelda-like-tilesets-and-sprites
- 原始文件/取图范围：Overworld.png house(99,0,74x80)；Overworld.png temple facade(313,457,62x71)；Overworld.png castle gate(409,361,62x94)；Overworld.png fountain(352,128,48x48)
- 帧布局与用法：4 cols x 1, cell 80x104, sprites bottom-aligned (transparent): 0 village house 74x80, 1 sect white temple 62x71, 2 town castle gate 62x94, 3 plaza fountain 48x48

### `tiles/props_market_banner.png`

- 尺寸：480x88 px，模式：RGBA，文件大小：4797 字节
- 作者：ArMM1998
- 许可证：CC0 1.0 — https://creativecommons.org/publicdomain/zero/1.0/
- 来源仓库/页面：https://opengameart.org/content/zelda-like-tilesets-and-sprites
- 原始文件/取图范围：Overworld.png market stall(288,359,80x85)；bench(451,105,44x21)；crate(564,129,26x31)；pots(528,0,32x28)；banner(54,464,26x55)；rubble(592,41,32x39)
- 帧布局与用法：6 cols x 1, cell 80x88, bottom-aligned: 0 market stall, 1 bench, 2 crate, 3 pots, 4 banner, 5 rubble

### `tiles/sect_interior_16.png`

- 尺寸：448x96 px，模式：RGBA，文件大小：6694 字节
- 作者：ArMM1998
- 许可证：CC0 1.0 — https://creativecommons.org/publicdomain/zero/1.0/
- 来源仓库/页面：https://opengameart.org/content/zelda-like-tilesets-and-sprites
- 原始文件/取图范围：Inner.png (0,16,96x80)；Inner.png (96,16,96x80)；Inner.png (64,96,96x80)；Inner.png (160,96,96x80)
- 帧布局与用法：4 cols x 1, cell 112x96, each block 96x80 (16px tile grid): 0 shelves/jars/table, 1 bed/cabinet, 2 fireplace/forge/altar wall, 3 bookshelves/shelves

### `tiles/spirit_field_16.png`

- 尺寸：64x48 px，模式：RGBA，文件大小：1426 字节
- 作者：Kenney (kenney.nl)
- 许可证：CC0 1.0 — https://creativecommons.org/publicdomain/zero/1.0/
- 来源仓库/页面：https://github.com/shorepine/kenney -> 2d/Tiny Farm/Tiles
- 原始文件/取图范围：tile_0000.png；tile_0048.png；tile_0049.png；tile_0050.png；tile_0052.png；tile_0053.png；tile_0054.png；tile_0020.png；tile_0030.png；tile_0040.png；tile_0066.png；tile_0075.png
- 帧布局与用法：12 tiles 16x16, 4 cols: 0 plowed soil, 1 dark tilled, 2-4 soil edge variants, 5-6 soil corner/road, 7 seed, 8 yellow spirit herb flower, 9 red fruit herb, 10 wheat, 11 wooden crate/planter

### `tiles/terrain_16.png`

- 尺寸：64x64 px，模式：RGBA，文件大小：929 字节
- 作者：Kenney (kenney.nl)
- 许可证：CC0 1.0 — https://creativecommons.org/publicdomain/zero/1.0/
- 来源仓库/页面：https://github.com/shorepine/kenney -> 2d/Tiny Town/Tiles
- 原始文件/取图范围：tile_0000.png；tile_0001.png；tile_0002.png；tile_0039.png；tile_0040.png；tile_0041.png；tile_0042.png；tile_0036.png；tile_0037.png；tile_0038.png；tile_0012.png；tile_0013.png；tile_0014.png
- 帧布局与用法：13 tiles, 16x16, 4 cols x 4 rows (last row 1). Index y*4+x. 0-2 grass variants (plain/tuft/flower); 3-6 grass-to-dirt path corner edges; 7-9 dirt/sand corner blocks; 10-12 sand/dirt road fills

### `tiles/water_16.png`

- 尺寸：64x64 px，模式：RGBA，文件大小：1313 字节
- 作者：Kenney (kenney.nl)
- 许可证：CC0 1.0 — https://creativecommons.org/publicdomain/zero/1.0/
- 来源仓库/页面：https://github.com/shorepine/kenney -> 2d/Tiny Battle/Tiles
- 原始文件/取图范围：tile_0054.png；tile_0055.png；tile_0056.png；tile_0057.png；tile_0090.png；tile_0091.png；tile_0092.png；tile_0093.png；tile_0018.png；tile_0019.png；tile_0020.png；tile_0021.png；tile_0036.png；tile_0037.png；tile_0038.png；tile_0039.png
- 帧布局与用法：16 tiles 16x16, 4 cols x 4 rows: 0-3 grass-shore diagonal/corner (54,55,56,57), 4-7 left/right/bottom shore edges (90,91,92,93), 8-11 curved riverbank corners (18,19,20,21), 12-15 straight bank edges (36,37,38,39). All are bright cyan water; animate by cycling 54<->56 and 90<->92

**Phaser 加载建议**：`this.load.image('terrain','assets/pixel/tiles/terrain_16.png')`，再 `addSprite`/`add.sprite` 或 `add.tileSprite`；或把整张 PNG 注册为 spritesheet 用 `frameWidth:16, frameHeight:16` 按格取帧。地标图 `landmarks_village_sect_town.png` 每格 80x104，按索引 0..3 取图后用 `setScale` 放大 2~3 倍。

## characters/ — 主角 / NPC / 宗门修士（32x32 头像、16x32 四方向行走、32x32 攻击帧）

### `characters/hero_portrait_32.png`

- 尺寸：32x32 px，模式：RGBA，文件大小：472 字节
- 作者：ArMM1998 / LPC (character.png)
- 许可证：CC0 1.0 — https://creativecommons.org/publicdomain/zero/1.0/
- 来源仓库/页面：https://opengameart.org/content/zelda-like-tilesets-and-sprites
- 原始文件/取图范围：character.png frame (0,0,16x24) scaled x2 nearest, cropped to 32x32
- 帧布局与用法：single 32x32 sprite (nearest 2x of 16x24 front-facing hero head+torso); use as TitleScene avatar, HUD portrait, or dialog icon

### `characters/player_attack_4dir.png`

- 尺寸：128x128 px，模式：RGBA，文件大小：3133 字节
- 作者：ArMM1998 / LPC (character.png)
- 许可证：CC0 1.0 — https://creativecommons.org/publicdomain/zero/1.0/
- 来源仓库/页面：https://opengameart.org/content/zelda-like-tilesets-and-sprites
- 原始文件/取图范围：character.png crops x=0,32,64,96; y=128,160,192,224 (32x32)
- 帧布局与用法：32x32 frames, 4 cols x 4 rows = 128x128. Row order: 0 DOWN, 1 UP, 2 LEFT, 3 RIGHT; col 0..3 attack frames

### `characters/player_hero_4dir.png`

- 尺寸：64x128 px，模式：RGBA，文件大小：2231 字节
- 作者：ArMM1998 / LPC (character.png)
- 许可证：CC0 1.0 — https://creativecommons.org/publicdomain/zero/1.0/
- 来源仓库/页面：https://opengameart.org/content/zelda-like-tilesets-and-sprites
- 原始文件/取图范围：character.png crop x=0..63, y=0..127 (walk rows 0-3, frames 0-3)
- 帧布局与用法：16x32 frames, 4 cols x 4 rows = 128x128. Row order top->bottom: 0 DOWN, 1 RIGHT, 2 UP, 3 LEFT; col = walk frame 0..3 (loop 0,1,0,2). frameWidth 16 frameHeight 32. In source original, rows y=0,32,64,96; x=0,16,32,48

### `characters/rts_npc_and_cultivators_16.png`

- 尺寸：128x32 px，模式：RGBA，文件大小：1887 字节
- 作者：Kenney (kenney.nl)
- 许可证：CC0 1.0 — https://creativecommons.org/publicdomain/zero/1.0/
- 来源仓库/页面：https://github.com/shorepine/kenney -> 2d/RTS Medieval (Pixel)/Tiles
- 原始文件/取图范围：tile_0134.png；tile_0135.png；tile_0136.png；tile_0137.png；tile_0150.png；tile_0151.png；tile_0152.png；tile_0153.png；tile_0154.png；tile_0155.png；tile_0156.png；tile_0157.png；tile_0158.png；tile_0159.png；tile_0160.png；tile_0131.png
- 帧布局与用法：16 sprites 16x16, 8 cols x 2 rows (index=row*8+col): 0 green-robe swordsman(134), 1 green town guard(135), 2 armored knight(136), 3 king(137), 4 brown villager(150), 5 grey soldier(151), 6 soldier(152), 7 soldier(153), 8 white-robe healer(154), 9 brown villager(155), 10 brown villager(156), 11 temple guard(157), 12 armored mage(158), 13 armored soldier(159), 14 white king(160), 15 yellow-crown sage(131)

**Phaser 加载建议**：`this.load.spritesheet('hero_walk','assets/pixel/characters/player_hero_4dir.png',{frameWidth:16,frameHeight:32})`；`player_attack_4dir.png` 用 `{frameWidth:32,frameHeight:32}`；`hero_portrait_32.png` 直接 `load.image` 作头像/立绘；`rts_npc_and_cultivators_16.png` 用 `{frameWidth:16,frameHeight:16}` 切开 16 个 NPC 帧（默认 scale 2~4 显示）。

## enemies/ — 妖兽 / 敌对修士（16x16 精灵格）

### `enemies/beasts_16.png`

- 尺寸：64x32 px，模式：RGBA，文件大小：1497 字节
- 作者：Kenney (kenney.nl)
- 许可证：CC0 1.0 — https://creativecommons.org/publicdomain/zero/1.0/
- 来源仓库/页面：https://github.com/shorepine/kenney -> 2d/Tiny Dungeon/Tiles
- 原始文件/取图范围：tile_0120.png；tile_0121.png；tile_0122.png；tile_0123.png；tile_0124.png；tile_0109.png；tile_0110.png；tile_0111.png
- 帧布局与用法：8 sprites 16x16, 4 cols x 2 rows: 0 bat, 1 ghost, 2 spider, 3 dark boar, 4 wolf, 5 stone golem, 6 red crab, 7 hooded shaman

### `enemies/rogue_cultivators_16.png`

- 尺寸：128x32 px，模式：RGBA，文件大小：1965 字节
- 作者：Kenney (kenney.nl)
- 许可证：CC0 1.0 — https://creativecommons.org/publicdomain/zero/1.0/
- 来源仓库/页面：https://github.com/shorepine/kenney -> 2d/RTS Medieval (Pixel)/Tiles
- 原始文件/取图范围：tile_0152.png；tile_0153.png；tile_0151.png；tile_0136.png；tile_0157.png；tile_0158.png；tile_0159.png；tile_0160.png；tile_0135.png；tile_0137.png；tile_0154.png；tile_0150.png；tile_0134.png；tile_0156.png；tile_0155.png；tile_0131.png
- 帧布局与用法：16 hostile cultivator sprites 16x16, 8 cols x 2 rows (bottom-aligned): 0 soldier(152),1 soldier(153),2 grey soldier(151),3 armored knight(136),4 temple guard(157),5 armored mage(158),6 armored soldier(159),7 white king(160),8 green town guard(135),9 king(137),10 white-robe(154),11 brown villager(150),12 green swordsman(134),13 villager(156),14 villager(155),15 yellow-crown(131). Tint red/purple in Phaser for 敌对宗门修士/魔修/散修

**Phaser 加载建议**：`beasts_16.png` 用 spritesheet `{frameWidth:16,frameHeight:16}`，帧序 0 蝙蝠、1 幽灵、2 蜘蛛、3 野猪、4 狼、5 石魔像、6 红蟹、7 兜帽萨满；`rogue_cultivators_16.png` 同样 16x16，可叠加 `setTint(0xff5555)` 表现魔修/敌对宗门修士，`setTint(0xaa88ff)` 表现散修。

## items/ — 丹药 / 功诀图标 / 宝物 / 法宝（每张 272x68，34x34 图标 8 列×2 行）

### `items/pills_elixirs_34.png`

- 尺寸：272x68 px，模式：RGBA，文件大小：4614 字节
- 作者：Henrique Lazarini (7Soul1)
- 许可证：CC0 1.0 — https://creativecommons.org/publicdomain/zero/1.0/
- 来源仓库/页面：https://opengameart.org/content/496-pixel-art-icons-for-medievalfantasy-rpg
- 原始文件 → 格子索引（8列×2行，每格 34x34）：0:P_Green01 → x=0,y=0；1:P_Green02 → x=34,y=0；2:P_Red01 → x=68,y=0；3:P_Red03 → x=102,y=0；4:P_Blue02 → x=136,y=0；5:P_Blue05 → x=170,y=0；6:P_Yellow02 → x=204,y=0；7:P_Yellow05 → x=238,y=0；8:P_Medicine01 → x=0,y=34；9:P_Medicine04 → x=34,y=34；10:P_Medicine07 → x=68,y=34；11:P_Pink02 → x=102,y=34；12:P_Orange02 → x=136,y=34；13:P_White02 → x=170,y=34；14:P_Blue08 → x=204,y=34；15:P_Red07 → x=238,y=34
- 帧布局与用法：16 icons 34x34 in 8 cols x 2 rows, row-major: 0=P_Gre, 1=P_Gre, 2=P_R, 3=P_R, 4=P_Bl, 5=P_Bl, 6=P_Yell, 7=P_Yell, 8=P_Medici, 9=P_Medici, 10=P_Medici, 11=P_Pi, 12=P_Oran, 13=P_Whi, 14=P_Bl, 15=P_R

### `items/spell_icons_34.png`

- 尺寸：272x68 px，模式：RGBA，文件大小：8877 字节
- 作者：Henrique Lazarini (7Soul1)
- 许可证：CC0 1.0 — https://creativecommons.org/publicdomain/zero/1.0/
- 来源仓库/页面：https://opengameart.org/content/496-pixel-art-icons-for-medievalfantasy-rpg
- 原始文件 → 格子索引（8列×2行，每格 34x34）：0:S_Magic01 → x=0,y=0；1:S_Magic03 → x=34,y=0；2:S_Magic05 → x=68,y=0；3:S_Fire02 → x=102,y=0；4:S_Fire04 → x=136,y=0；5:S_Ice03 → x=170,y=0；6:S_Ice05 → x=204,y=0；7:S_Thunder02 → x=238,y=0；8:S_Thunder05 → x=0,y=34；9:S_Wind02 → x=34,y=34；10:S_Holy03 → x=68,y=34；11:S_Holy06 → x=102,y=34；12:S_Shadow04 → x=136,y=34；13:S_Poison03 → x=170,y=34；14:S_Water03 → x=204,y=34；15:S_Earth04 → x=238,y=34
- 帧布局与用法：16 icons 34x34 in 8 cols x 2 rows, row-major: 0=S_Mag, 1=S_Mag, 2=S_Mag, 3=S_Fi, 4=S_Fi, 5=S_I, 6=S_I, 7=S_Thund, 8=S_Thund, 9=S_Wi, 10=S_Ho, 11=S_Ho, 12=S_Shad, 13=S_Pois, 14=S_Wat, 15=S_Ear

### `items/treasures_34.png`

- 尺寸：272x68 px，模式：RGBA，文件大小：7043 字节
- 作者：Henrique Lazarini (7Soul1)
- 许可证：CC0 1.0 — https://creativecommons.org/publicdomain/zero/1.0/
- 来源仓库/页面：https://opengameart.org/content/496-pixel-art-icons-for-medievalfantasy-rpg
- 原始文件 → 格子索引（8列×2行，每格 34x34）：0:I_Crystal01 → x=0,y=0；1:I_Crystal02 → x=34,y=0；2:I_Jade → x=68,y=0；3:I_Ruby → x=102,y=0；4:I_Sapphire → x=136,y=0；5:I_Amethist → x=170,y=0；6:I_Diamond → x=204,y=0；7:I_Opal → x=238,y=0；8:I_Scroll → x=0,y=34；9:I_Scroll02 → x=34,y=34；10:I_Book → x=68,y=34；11:I_Map → x=102,y=34；12:I_GoldCoin → x=136,y=34；13:I_SilverCoin → x=170,y=34；14:I_GoldBar → x=204,y=34；15:I_Key01 → x=238,y=34
- 帧布局与用法：16 icons 34x34 in 8 cols x 2 rows, row-major: 0=I_Cryst, 1=I_Cryst, 2=I_, 3=I_, 4=I_Sapp, 5=I_Amet, 6=I_Dia, 7=I_, 8=I_Sc, 9=I_Scro, 10=I_, 11=I, 12=I_Gold, 13=I_Silver, 14=I_Gol, 15=I_K

### `items/weapons_talismans_34.png`

- 尺寸：272x68 px，模式：RGBA，文件大小：7685 字节
- 作者：Henrique Lazarini (7Soul1)
- 许可证：CC0 1.0 — https://creativecommons.org/publicdomain/zero/1.0/
- 来源仓库/页面：https://opengameart.org/content/496-pixel-art-icons-for-medievalfantasy-rpg
- 原始文件 → 格子索引（8列×2行，每格 34x34）：0:W_Sword004 → x=0,y=0；1:W_Sword008 → x=34,y=0；2:W_Sword014 → x=68,y=0；3:W_Gold_Sword → x=102,y=0；4:W_Staff01 → x=136,y=0；5:W_Staff04 → x=170,y=0；6:W_Gold_Spear → x=204,y=0；7:W_Bow04 → x=238,y=0；8:W_Gold_Bow → x=0,y=34；9:W_Gold_Dagger → x=34,y=34；10:W_Gold_Mace → x=68,y=34；11:W_Book03 → x=102,y=34；12:W_Book05 → x=136,y=34；13:W_Book06 → x=170,y=34；14:I_Mirror → x=204,y=34；15:I_Leaf → x=238,y=34
- 帧布局与用法：16 icons 34x34 in 8 cols x 2 rows, row-major: 0=W_Swor, 1=W_Swor, 2=W_Swor, 3=W_Gold_S, 4=W_Sta, 5=W_Sta, 6=W_Gold_S, 7=W_B, 8=W_Gold, 9=W_Gold_Da, 10=W_Gold_, 11=W_Bo, 12=W_Bo, 13=W_Bo, 14=I_Mi, 15=I_

**Phaser 加载建议**：`this.load.spritesheet('pills','assets/pixel/items/pills_elixirs_34.png',{frameWidth:34,frameHeight:34})`，第 `i` 枚图标帧号 = `i`（0~15），在 UI 槽位里 `setScale(1)` 或缩放；`spell_icons_34.png` 帧 0~2 法术、3~4 火、5~6 冰、7~8 雷、9 风、10~11 神圣/治疗、12 暗影、13 毒、14 水、15 土，可映射为 12 种法诀。

## ui/ — UI 面板 / 边框九宫格

### `ui/panel_dialog_nineslice_320x180.png`

- 尺寸：320x180 px，模式：RGBA，文件大小：1908 字节
- 作者：Buch (Golden UI)
- 许可证：CC0 1.0 — https://creativecommons.org/publicdomain/zero/1.0/
- 来源仓库/页面：https://opengameart.org/content/golden-ui
- 原始文件/取图范围：ui_split.png crop (176,183,296,214) 9-slice margins=(6, 6, 6, 6)
- 帧布局与用法：9-sliced dialog panel 320x180 from dialog strip (margins 6px)

### `ui/panel_inventory_120x172.png`

- 尺寸：120x172 px，模式：RGBA，文件大小：6007 字节
- 作者：Buch (Golden UI, OpenGameArt)
- 许可证：CC0 1.0 — https://creativecommons.org/publicdomain/zero/1.0/
- 来源仓库/页面：https://opengameart.org/content/golden-ui
- 原始文件/取图范围：ui_split.png crop (5, 99, 125, 271)
- 帧布局与用法：inventory panel 120x172 (dark bg, gold frame, 3x4 slot grid + buttons)

**Phaser 加载建议**：`panel_inventory_120x172.png` 直接作为背包面板底图（或九宫格拉伸，边框约 8px）；`panel_dialog_nineslice_320x180.png` 用 nine-slice 思路绘制对话框（四边 6px 边缘保留、中心拉伸），或整体作为对话/标题信息面板。注意这两张来自同一张 Golden UI 切分图，颜色为深底金边，风格统一。

## backgrounds/ — 标题 / 村庄场景背景

### `backgrounds/village_autumn_960.png`

- 尺寸：960x960 px，模式：RGB，文件大小：1271400 字节
- 作者：Hyptosis (Mage City Arcanos)
- 许可证：CC0 1.0 — https://creativecommons.org/publicdomain/zero/1.0/
- 来源仓库/页面：https://opengameart.org/content/mage-city-arcanos
- 原始文件/取图范围：Arkanos_0.png (1280x1280)
- 帧布局与用法：single full-bleed RGB background (Lanczos downscale from 1280x1280), no alpha; use as TitleScene/village map backdrop

**Phaser 加载建议**：`this.load.image('village_bg','assets/pixel/backgrounds/village_autumn_960.png')`，在 TitleScene 中 `add.image(0,0,'village_bg').setOrigin(0)` 并 `setDisplaySize(width,height)` 铺满，或作为 GameScene 的底图加半透明 UI 遮罩。

---

## 快速使用索引（Paths 相对 `public/`，Vite 静态资源根）

| 用途 | 路径 | 尺寸 / 布局 |
|---|---|---|
| 地形瓦片 | `assets/pixel/tiles/terrain_16.png` | 64x64，16x16，4列×4行（13 格有效：草/土路/沙） |
| 水域瓦片 | `assets/pixel/tiles/water_16.png` | 64x64，16x16，4列×4行（岸线/河湾/直岸） |
| 药田/灵草 | `assets/pixel/tiles/spirit_field_16.png` | 64x48，16x16，4列×3行（12 格：犁地/灵草黄/红果/麦/木箱） |
| 宗门内景 | `assets/pixel/tiles/sect_interior_16.png` | 448x96，4 块 96x80（书架/床铺/炉鼎/丹房） |
| 地标 | `assets/pixel/tiles/landmarks_village_sect_town.png` | 320x104，4 格 80x104（村舍/宗门白殿/城镇城堡/广场喷泉） |
| 市集/装饰 | `assets/pixel/tiles/props_market_banner.png` | 480x88，6 格 80x88（摊位/长椅/木箱/陶罐/旗幡/碎石） |
| 洞穴/仙山 | `assets/pixel/tiles/cave_mountain_shrine.png` | 192x96，4列×2行 48x48 格（洞口/宗门石门/石拱/碎石+地牢砖） |
| 主角行走 | `assets/pixel/characters/player_hero_4dir.png` | 64x128，16x32，4列×4行（下/右/上/左） |
| 主角攻击 | `assets/pixel/characters/player_attack_4dir.png` | 128x128，32x32，4列×4行（下/上/左/右） |
| 主角头像 | `assets/pixel/characters/hero_portrait_32.png` | 32x32 单帧 |
| NPC/修士 | `assets/pixel/characters/rts_npc_and_cultivators_16.png` | 128x32，16x16，8列×2行 16 帧 |
| 妖兽 | `assets/pixel/enemies/beasts_16.png` | 64x32，16x16，4列×2行 8 帧 |
| 敌对修士 | `assets/pixel/enemies/rogue_cultivators_16.png` | 128x32，16x16，8列×2行 16 帧 |
| 丹药 | `assets/pixel/items/pills_elixirs_34.png` | 272x68，34x34，8列×2行 16 帧 |
| 法诀 | `assets/pixel/items/spell_icons_34.png` | 272x68，34x34，8列×2行 16 帧 |
| 宝物材料 | `assets/pixel/items/treasures_34.png` | 272x68，34x34，8列×2行 16 帧 |
| 法宝武器 | `assets/pixel/items/weapons_talismans_34.png` | 272x68，34x34，8列×2行 16 帧 |
| 背包面板 | `assets/pixel/ui/panel_inventory_120x172.png` | 120x172 单张 |
| 对话框九宫格 | `assets/pixel/ui/panel_dialog_nineslice_320x180.png` | 320x180 单张（边距 6px） |
| 村庄背景 | `assets/pixel/backgrounds/village_autumn_960.png` | 960x960 RGB |

## 修仙语义映射建议

- 天地图瓦片：草原/林地用 `terrain_16` 帧 0~2；荒野土路/沙地帧 3~12；河流水系用 `water_16` 合图，帧 0↔2、帧 4↔6 交替播放制造水波（对应源 tile_0054↔tile_0056、tile_0090↔tile_0092）。
- 村落：`landmarks` 帧 0（村舍）+ `props` 帧 0（市集）帧 4（旗幡）；药田：`spirit_field_16` 帧 8（黄色灵草）/ 9（红果灵草）/ 10（灵麦）；城镇：`landmarks` 帧 2（城堡）或帧 3（广场喷泉）；宗门：`landmarks` 帧 1（白殿山门）+ `sect_interior_16` 帧 0~3 做丹房/藏经阁/炉鼎；灵脉/秘境：`cave_mountain_shrine` 帧 0（洞口）与帧 1（宗门石门），加 tint/发光表现灵气；荒野：`cave_mountain_shrine` 帧 3（碎石）或 `terrain` 帧 7~12。
- 角色：玩家 = `player_hero_4dir`（行走）+ `player_attack_4dir`（战斗）+ `hero_portrait_32`（HUD 头像）；NPC 用 `rts_npc_and_cultivators_16` 帧 15（黄冠老者/长老）、帧 1（城镇守卫）、帧 0（绿袍修士/散修）、帧 8（白衣医修）。妖兽 = `beasts_16` 帧 0~7（蝙蝠/幽魂/蜘蛛/野猪/狼/石魔像/蟹/萨满），敌对宗门/魔修 = `rogue_cultivators_16` 帧，可用 `setTint` 区分阵营。
- UI：`panel_inventory_120x172` 作背包面板（3×4 槽位对齐），`panel_dialog_nineslice_320x180` 作对话/事件文本底框；TitleScene 用 `village_autumn_960` 全屏背景加二号标题遮罩。
