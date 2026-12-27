// 万劫问仙 · 宗门定义（P6）
// 5 个可加入宗门，对应世界中的 5 个势力；玩家一次只能拜入一个宗门。
import type { Attributes, CheckSpec, TileType } from '../core/types';

export interface SectJoinRequirement {
  minRealm?: number;
  minAttr?: Partial<Attributes>;
  minStones?: number;
}

export interface SectExchangeEntry {
  id: string;
  kind: 'technique' | 'treasure' | 'pill' | 'stones';
  /** 兑换所需贡献（已含职位折扣前的基础值） */
  cost: number;
  /** 物品 id（stones 时为灵石数量描述用） */
  itemId?: string;
  /** 灵石兑换数量（kind='stones'） */
  stones?: number;
  /** 每次兑换所需最低职位索引 */
  minRank?: number;
}

export interface SectDef {
  id: string;
  name: string;
  description: string;
  /** 入门 / 晋升时的山门地格类型（用于提示） */
  hallTiles: TileType[];
  ranks: string[];
  /** 晋升到下一级（ranks[i+1]）所需累计贡献，长度 = ranks.length - 1 */
  rankRequirements: number[];
  joinRequirement: SectJoinRequirement;
  /** 入门时获得的功法/物品 */
  starterReward?: { technique?: string; stones?: number };
  /** 每月供奉（贡献自动 +n，仅当职位 >= 1） */
  monthlyStipend?: number;
  /** 贡献兑换表 */
  exchange: SectExchangeEntry[];
}

export const SECT_RANKS = ['记名弟子', '外门弟子', '内门弟子', '核心弟子', '长老', '掌门'] as const;

export const SECTS: SectDef[] = [
  {
    id: 'qingyun',
    name: '青云宗',
    description: '正道名门，讲究循序渐进、以悟性见长。山门气度森严，藏经阁藏书万卷。',
    hallTiles: ['sect'],
    ranks: [...SECT_RANKS],
    rankRequirements: [0, 30, 90, 200, 420],
    joinRequirement: { minRealm: 1, minAttr: { comprehension: 40 } },
    starterReward: { technique: 'tech_sword_qi', stones: 10 },
    monthlyStipend: 1,
    exchange: [
      { id: 'qy_pill_gather', kind: 'pill', itemId: 'pill_gather', cost: 20 },
      { id: 'qy_pill_break', kind: 'pill', itemId: 'pill_breakthrough', cost: 70 },
      { id: 'qy_tech_flame', kind: 'technique', itemId: 'tech_flame_palm', cost: 60 },
      { id: 'qy_tech_ice', kind: 'technique', itemId: 'tech_ice_heart', cost: 150, minRank: 2 },
      { id: 'qy_tre_jade', kind: 'treasure', itemId: 'tre_jade_pendant', cost: 45 },
      { id: 'qy_stones', kind: 'stones', stones: 30, cost: 25 },
    ],
  },
  {
    id: 'xuantian',
    name: '玄天剑宗',
    description: '剑修圣地，重根骨与杀伐。门人常年在剑坪磨砺，以战养战。',
    hallTiles: ['sect'],
    ranks: [...SECT_RANKS],
    rankRequirements: [0, 30, 90, 200, 420],
    joinRequirement: { minRealm: 1, minAttr: { physique: 45 } },
    starterReward: { technique: 'tech_iron_body', stones: 10 },
    monthlyStipend: 1,
    exchange: [
      { id: 'xt_pill_heal', kind: 'pill', itemId: 'pill_heal', cost: 15 },
      { id: 'xt_pill_dragon', kind: 'pill', itemId: 'pill_dragon_blood', cost: 80 },
      { id: 'xt_tech_wind', kind: 'technique', itemId: 'tech_wind_step', cost: 55 },
      { id: 'xt_tech_thunder', kind: 'technique', itemId: 'tech_thunder_script', cost: 160, minRank: 2 },
      { id: 'xt_tre_ring', kind: 'treasure', itemId: 'tre_iron_ring', cost: 40 },
      { id: 'xt_stones', kind: 'stones', stones: 30, cost: 25 },
    ],
  },
  {
    id: 'xuehe',
    name: '血河魔教',
    description: '魔道巨擘，来者不拒。进境极快，却易受心魔侵扰；教中只认实力与贡献。',
    hallTiles: ['sect'],
    ranks: [...SECT_RANKS],
    rankRequirements: [0, 20, 60, 150, 320],
    joinRequirement: {},
    starterReward: { technique: 'tech_flame_palm', stones: 5 },
    monthlyStipend: 1,
    exchange: [
      { id: 'xh_pill_calm', kind: 'pill', itemId: 'pill_calm', cost: 20 },
      { id: 'xh_pill_break', kind: 'pill', itemId: 'pill_breakthrough', cost: 55 },
      { id: 'xh_tech_flame', kind: 'technique', itemId: 'tech_flame_palm', cost: 40 },
      { id: 'xh_tech_thunder', kind: 'technique', itemId: 'tech_thunder_script', cost: 120, minRank: 2 },
      { id: 'xh_tre_pearl', kind: 'treasure', itemId: 'tre_flame_pearl', cost: 70 },
      { id: 'xh_stones', kind: 'stones', stones: 25, cost: 20 },
    ],
  },
  {
    id: 'wanbao',
    name: '万宝商盟',
    description: '商盟不是门派，胜似门派。以灵石开路，供奉越多，地位越稳。',
    hallTiles: ['town'],
    ranks: [...SECT_RANKS],
    rankRequirements: [0, 20, 60, 140, 300],
    joinRequirement: { minStones: 50 },
    starterReward: { stones: 20 },
    monthlyStipend: 2,
    exchange: [
      { id: 'wb_pill_gather', kind: 'pill', itemId: 'pill_gather', cost: 18 },
      { id: 'wb_pill_dragon', kind: 'pill', itemId: 'pill_dragon_blood', cost: 60 },
      { id: 'wb_tre_bell', kind: 'treasure', itemId: 'tre_spirit_bell', cost: 50 },
      { id: 'wb_tre_turtle', kind: 'treasure', itemId: 'tre_turtle_shell', cost: 90, minRank: 2 },
      { id: 'wb_stones', kind: 'stones', stones: 40, cost: 30 },
    ],
  },
  {
    id: 'sanxiu',
    name: '散修联盟',
    description: '散修互助之所，入门门槛最低。没有靠山，就自己抱团取暖。',
    hallTiles: ['town', 'village', 'sect'],
    ranks: [...SECT_RANKS],
    rankRequirements: [0, 15, 45, 110, 240],
    joinRequirement: {},
    starterReward: { stones: 5 },
    monthlyStipend: 1,
    exchange: [
      { id: 'sx_pill_heal', kind: 'pill', itemId: 'pill_heal', cost: 10 },
      { id: 'sx_pill_calm', kind: 'pill', itemId: 'pill_calm', cost: 25 },
      { id: 'sx_tech_sword', kind: 'technique', itemId: 'tech_sword_qi', cost: 35 },
      { id: 'sx_tre_pendant', kind: 'treasure', itemId: 'tre_jade_pendant', cost: 45 },
      { id: 'sx_stones', kind: 'stones', stones: 20, cost: 18 },
    ],
  },
];

export const SECT_BY_ID: Record<string, SectDef> = Object.fromEntries(SECTS.map((s) => [s.id, s]));

export interface SectTaskDef {
  id: string;
  name: string;
  description: string;
  /** 所需最低职位 */
  minRank: number;
  kind: 'check' | 'combat' | 'donate';
  check?: CheckSpec;
  /** combat 任务敌人 */
  enemy?: string;
  enemyRealmOffset?: number;
  /** 捐献任务所需灵石 */
  stonesCost?: number;
  success: { contribution: number; stones?: number; cultivation?: number; attrs?: Partial<Attributes>; mood?: number };
  failure: { contribution: number; hp?: number; mood?: number };
}

export const SECT_TASKS: SectTaskDef[] = [
  {
    id: 'task_herbs',
    name: '日常采药',
    description: '为丹房采一篓灵草，山路湿滑，需些体力。',
    minRank: 0,
    kind: 'check',
    check: { attr: 'physique', dc: 40, label: '采药' },
    success: { contribution: 12, stones: 5 },
    failure: { contribution: 4 },
  },
  {
    id: 'task_transcribe',
    name: '藏经抄录',
    description: '在藏经阁抄录一册旧典，考校悟性与耐心。',
    minRank: 0,
    kind: 'check',
    check: { attr: 'comprehension', dc: 45, label: '抄录' },
    success: { contribution: 10, cultivation: 8 },
    failure: { contribution: 3 },
  },
  {
    id: 'task_patrol',
    name: '巡山除妖',
    description: '山门外妖狼出没，执事命你走一趟。',
    minRank: 0,
    kind: 'combat',
    enemy: 'enemy_wolf',
    enemyRealmOffset: 0,
    success: { contribution: 20, stones: 10, cultivation: 12 },
    failure: { contribution: 2, hp: -6 },
  },
  {
    id: 'task_errand',
    name: '替长老跑腿',
    description: '送一封信去山下坊市，来回奔波，倒也清闲。',
    minRank: 0,
    kind: 'check',
    check: { attr: 'luck', dc: 35, label: '跑腿' },
    success: { contribution: 8, stones: 6, attrs: { mood: 2 } },
    failure: { contribution: 3 },
  },
  {
    id: 'task_guard',
    name: '护法值守',
    description: '替内门师兄守一夜丹炉，需沉得住气。',
    minRank: 2,
    kind: 'check',
    check: { attr: 'mood', dc: 55, label: '值守' },
    success: { contribution: 28, stones: 25 },
    failure: { contribution: 6, mood: -2 },
  },
  {
    id: 'task_hunt',
    name: '清剿劫修',
    description: '山道上有劫修盘踞，宗门悬赏清剿。',
    minRank: 1,
    kind: 'combat',
    enemy: 'enemy_rogue',
    enemyRealmOffset: 0,
    success: { contribution: 26, stones: 20, cultivation: 15 },
    failure: { contribution: 3, hp: -8 },
  },
  {
    id: 'task_donate',
    name: '捐献灵石',
    description: '宗门修缮山门，捐献 20 灵石可记贡献。',
    minRank: 0,
    kind: 'donate',
    stonesCost: 20,
    success: { contribution: 15 },
    failure: { contribution: 0 },
  },
];

export const SECT_TASK_BY_ID: Record<string, SectTaskDef> = Object.fromEntries(SECT_TASKS.map((t) => [t.id, t]));

/** 大比配置 */
export const GRAND_EXAM = {
  /** 每隔多少年一次 */
  intervalYears: 10,
  /** 报名消耗精力 */
  energyCost: 1,
  /** 对手模板 */
  enemy: 'enemy_cultivator',
  /** 胜利奖励 */
  winContribution: 30,
  winStones: 30,
  /** 失败安慰贡献 */
  loseContribution: 5,
} as const;
