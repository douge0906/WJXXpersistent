import type { EventTemplate } from '../core/types';

/** 事件卡视觉主题（像素底纹、图标与配色），纯表现层，不参与数值与指纹 */
export interface EventCardTheme {
  key: 'sect' | 'adventure' | 'combat' | 'crisis' | 'cultivation' | 'daily' | 'tribulation' | 'karma' | 'heart_demon' | 'faction' | 'echo';
  label: string;
  accent: number;
  accentHex: string;
  /** px_icons 帧索引（0 卷轴 1 书 2 地图 3 水晶 4 徽章 5 眼 6 火 7 金币 8 宝箱 9 药瓶 10 剑 11 钥匙 12 紫晶 13 望远镜 14 四叶草 15 火把 16 钻石 17 石头 18 金条 19 眼睛） */
  icon: number;
  /** 背景色调与蒙版透明度 */
  wash: number;
  washAlpha: number;
  /** 可选装饰纹理 key（来自 assets.ts 派生纹理或原图集） */
  texture?: string;
  textureFrame?: string;
  textureAlpha?: number;
}

const THEME_BY_CATEGORY: Record<string, EventCardTheme> = {
  sect: { key: 'sect', label: '宗门', accent: 0x9ecbff, accentHex: '#9ecbff', icon: 4, wash: 0x3a2a18, washAlpha: 0.55, texture: 'px_landmarks', textureFrame: 'lm_1', textureAlpha: 0.16 },
  adventure: { key: 'adventure', label: '奇遇', accent: 0x7fe3d8, accentHex: '#7fe3d8', icon: 2, wash: 0x2e3a2a, washAlpha: 0.55, texture: 'px_cave', textureFrame: 'cave_1', textureAlpha: 0.16 },
  crisis: { key: 'crisis', label: '危机', accent: 0xe07a5f, accentHex: '#e07a5f', icon: 10, wash: 0x4a2418, washAlpha: 0.55, texture: 'px_weapons', textureFrame: 'weapon_0', textureAlpha: 0.14 },
  combat: { key: 'combat', label: '争斗', accent: 0xe07a5f, accentHex: '#e07a5f', icon: 10, wash: 0x4a2418, washAlpha: 0.55, texture: 'px_weapons', textureFrame: 'weapon_0', textureAlpha: 0.14 },
  tribulation: { key: 'tribulation', label: '天劫', accent: 0xf2c14e, accentHex: '#f2c14e', icon: 16, wash: 0x40301a, washAlpha: 0.55, texture: 'px_spells', textureFrame: 'spell_4', textureAlpha: 0.14 },
  karma: { key: 'karma', label: '因果', accent: 0xb48ce0, accentHex: '#b48ce0', icon: 11, wash: 0x3a2a40, washAlpha: 0.55, texture: 'px_treasures', textureFrame: 'treasure_3', textureAlpha: 0.14 },
  heart_demon: { key: 'heart_demon', label: '心魔', accent: 0xc86ad8, accentHex: '#c86ad8', icon: 19, wash: 0x3a2430, washAlpha: 0.6, texture: 'px_spells', textureFrame: 'spell_1', textureAlpha: 0.14 },
  faction: { key: 'faction', label: '势力', accent: 0xd9b06a, accentHex: '#d9b06a', icon: 4, wash: 0x40301e, washAlpha: 0.55, texture: 'px_props', textureFrame: 'prop_4', textureAlpha: 0.14 },
  echo: { key: 'echo', label: '回响', accent: 0x8fb2ff, accentHex: '#8fb2ff', icon: 12, wash: 0x322a3c, washAlpha: 0.55, texture: 'px_icons', textureFrame: 'icon_4', textureAlpha: 0.28 },
  daily: { key: 'daily', label: '日常', accent: 0xb9c3d6, accentHex: '#b9c3d6', icon: 0, wash: 0x30261a, washAlpha: 0.5, texture: 'px_icons', textureFrame: 'icon_1', textureAlpha: 0.28 },
};

/** 根据模板推导事件卡主题：优先标签，其次链名/模板 id，确保每张卡都有可用像素主题 */
export function eventCardThemeFor(tpl: Pick<EventTemplate, 'id' | 'category' | 'tags'>): EventCardTheme {
  const tags = tpl.tags ?? [];
  if (tpl.id.startsWith('ai_')) return THEME_BY_CATEGORY.daily;
  if (tpl.id.startsWith('chain_sect') || tags.includes('sect')) return THEME_BY_CATEGORY.sect;
  if (tpl.id.startsWith('chain_star')) return THEME_BY_CATEGORY.adventure;
  if (tpl.id.startsWith('chain_tomb') || tpl.id.startsWith('chain_caravan')) return THEME_BY_CATEGORY.adventure;
  if (tpl.id.startsWith('chain_heart')) return THEME_BY_CATEGORY.heart_demon;
  if (tpl.id.startsWith('chain_ferry')) return THEME_BY_CATEGORY.adventure;
  if (tpl.id.startsWith('chain_gate')) return THEME_BY_CATEGORY.adventure;
  if (tags.includes('combat')) return THEME_BY_CATEGORY.combat;
  if (tags.includes('tribulation')) return THEME_BY_CATEGORY.tribulation;
  if (tags.includes('karma')) return THEME_BY_CATEGORY.karma;
  if (tags.includes('heart_demon')) return THEME_BY_CATEGORY.heart_demon;
  if (tags.includes('faction')) return THEME_BY_CATEGORY.faction;
  if (tags.includes('echo')) return THEME_BY_CATEGORY.echo;
  if (tags.includes('daily') || tpl.id.startsWith('daily_')) return THEME_BY_CATEGORY.daily;
  const cat = tpl.category ? THEME_BY_CATEGORY[tpl.category] : undefined;
  return cat ?? THEME_BY_CATEGORY.daily;
}

/** 事件选项的效果预览标签（仅文案），供卡片在选项左侧绘制徽记 */
export function optionAccent(opt: { check?: unknown; combat?: unknown; cost?: unknown }): number {
  if (opt.combat) return 0xe07a5f;
  if (opt.check) return 0xf2c14e;
  if (opt.cost) return 0xb48ce0;
  return 0x7fe3d8;
}

/** 事件插画映射：按模板 id/标签落到原创修仙像素插画 key（缺图时回退主题色） */
export function eventIllustrationFor(tpl: Pick<EventTemplate, 'id' | 'category' | 'tags'>, themeKey: string): string {
  const id = tpl.id;
  const tags = tpl.tags ?? [];
  if (id.includes('alchemy') || id.includes('pill') || id.includes('dan')) return 'xx_ev_alchemy_cauldron';
  if (id.includes('market') || id.includes('shop') || id.includes('merchant')) return 'xx_ev_cloud_market';
  if (id.includes('caravan')) return 'xx_ev_caravan_road';
  if (id.includes('tomb') || id.includes('ruin') || id.includes('abode')) return 'xx_ev_tomb_ruin';
  if (id.includes('star') || id.includes('gate')) return 'xx_ev_star_ruin';
  if (id.includes('spring') || id.includes('water') || id.includes('ferry')) return 'xx_ev_spirit_spring';
  if (id.includes('beast') || id.includes('wolf') || id.includes('tiger')) return 'xx_ev_beast_tide';
  if (id.includes('sword') || id.includes('blade')) return 'xx_ev_sword_mound';
  if (id.includes('thunder') || id.includes('tril') || id.includes('tribulation')) return 'xx_ev_thunder_tril';
  if (id.includes('heart') || id.includes('demon')) return 'xx_ev_heart_demon';
  if (id.includes('rift') || id.includes('void')) return 'xx_ev_demon_rift';
  if (id.includes('bandit') || id.includes('ambush') || tags.includes('crisis') || tags.includes('combat')) return 'xx_ev_sword_mound';
  if (id.includes('sect') || tags.includes('sect')) return 'xx_ev_sect_hall';
  if (id.includes('field') || id.includes('farm')) return 'xx_ev_spirit_field';
  const byCat: Record<string, string> = {
    sect: 'xx_ev_sect_hall',
    adventure: 'xx_ev_tomb_ruin',
    crisis: 'xx_ev_sword_mound',
    combat: 'xx_ev_sword_mound',
    tribulation: 'xx_ev_thunder_tril',
    karma: 'xx_ev_star_ruin',
    heart_demon: 'xx_ev_heart_demon',
    faction: 'xx_ev_cloud_market',
  };
  return byCat[themeKey] ?? 'xx_ev_spirit_field';
}
