// 万劫问仙 · 规则常量（境界、灵根、五行、属性）

export type Element = 'metal' | 'wood' | 'water' | 'fire' | 'earth';

export interface ElementDef {
  id: Element;
  name: string;
  color: string;
  /** 克制的最低限：五行相生相克循环中的下标差 */
  beats: Element;
}

export const ELEMENTS: Record<Element, ElementDef> = {
  metal: { id: 'metal', name: '金', color: '#e8d27a', beats: 'wood' },
  wood: { id: 'wood', name: '木', color: '#7fbf6a', beats: 'earth' },
  water: { id: 'water', name: '水', color: '#6ab4e0', beats: 'fire' },
  fire: { id: 'fire', name: '火', color: '#e8744a', beats: 'metal' },
  earth: { id: 'earth', name: '土', color: '#c49a5a', beats: 'water' },
};

export const ELEMENT_ORDER: Element[] = ['metal', 'wood', 'water', 'fire', 'earth'];

export interface RealmDef {
  name: string;
  lifespan: number;
  cultivationNeeded: number;
  color: string;
}

export const REALMS: RealmDef[] = [
  { name: '凡人', lifespan: 80, cultivationNeeded: 60, color: '#8a8578' },
  { name: '炼气', lifespan: 120, cultivationNeeded: 150, color: '#6fae6a' },
  { name: '筑基', lifespan: 200, cultivationNeeded: 320, color: '#4f9fd0' },
  { name: '结丹', lifespan: 350, cultivationNeeded: 600, color: '#c9a227' },
  { name: '元婴', lifespan: 600, cultivationNeeded: 1100, color: '#b46fd6' },
  { name: '化神', lifespan: 1000, cultivationNeeded: 2000, color: '#e07040' },
  { name: '炼虚', lifespan: 1600, cultivationNeeded: 3600, color: '#e0c060' },
  { name: '合体', lifespan: 2500, cultivationNeeded: 6400, color: '#f0a0a0' },
  { name: '大乘', lifespan: 4000, cultivationNeeded: 11000, color: '#f5f5f5' },
  { name: '渡劫', lifespan: 9999, cultivationNeeded: 20000, color: '#f5d27a' },
];

export interface SpiritRootDef {
  name: string;
  bonus: number;
  desc: string;
}

export const SPIRIT_ROOTS: SpiritRootDef[] = [
  { name: '天灵根', bonus: 0.3, desc: '天生灵窍通透，吐纳如潮。' },
  { name: '地灵根', bonus: 0.2, desc: '地脉亲厚，修行顺遂。' },
  { name: '玄灵根', bonus: 0.12, desc: '玄机暗藏，悟道有缘。' },
  { name: '真灵根', bonus: 0.06, desc: '根基扎实，步步为营。' },
  { name: '伪灵根', bonus: 0, desc: '资质平平，唯凭心志。' },
];

export type AttrKey = 'physique' | 'comprehension' | 'luck' | 'mind';

export const ATTR_KEYS: AttrKey[] = ['physique', 'comprehension', 'luck', 'mind'];

export const ATTR_LABELS: Record<AttrKey, string> = {
  physique: '根骨',
  comprehension: '悟性',
  luck: '气运',
  mind: '心境',
};

export const ATTR_DESC: Record<AttrKey, string> = {
  physique: '气血上限与近战威力。',
  comprehension: '术法威力与领悟新法的概率。',
  luck: '奇遇、闪避与掉落。',
  mind: '灵力上限与心魔抗性。',
};

/** 开局随机金手指（阶段16 大世界重构）：每种开启完全不同的玩法路线 */
export interface GoldenFingerDef {
  id: string;
  name: string;
  desc: string;
  /** 被动效果说明（规则层结算见 core/golden） */
  passive: string;
}

export const GOLDEN_FINGERS: GoldenFingerDef[] = [
  { id: 'elder', name: '戒指老爷爷', desc: '开局随机得一枚古朴戒指，戒中残魂『墨尘子』时时指点迷津。', passive: '修为获取 +15%；可随时「请教」获得修为与点拨。' },
  { id: 'signin', name: '签到系统', desc: '脑海中一块仅你可见的面板，每日签到便有资源入手。', passive: '每日可签到一次，连签奖励递增，第七日有大奖。' },
  { id: 'bottle', name: '小绿瓶', desc: '袖中一只不起眼的小绿瓶，瓶中灵液能让灵草疯长。', passive: '采集 +1 株；可「催熟」得珍稀灵草；开局自带阳炎草 ×1。' },
  { id: 'space', name: '随身空间', desc: '一方三畦灵田的随身小世界，时间流速与外界不同。', passive: '可在空间内播种灵草，过时三倍收获；采集 +1 株。' },
  { id: 'system', name: '系统面板', desc: '叮——系统任务面板浮现，完成任务即得系统奖励。', passive: '采集 / 探索 / 赚取灵石积累任务进度，达标领取奖励。' },
  { id: 'pig', name: '扮猪吃虎', desc: '天生收敛气息之法，人前示弱人后雷霆一击。', passive: '可藏锋示弱：战斗伤害 +30%，敌人看不出你的底细。' },
];

export function goldenFingerDef(id?: string): GoldenFingerDef | undefined {
  return GOLDEN_FINGERS.find((f) => f.id === id);
}

export const ATTR_RANGES: Record<AttrKey, [number, number]> = {
  physique: [20, 80],
  comprehension: [20, 80],
  luck: [20, 80],
  mind: [20, 80],
};

export const SURNAMES = ['林', '苏', '顾', '沈', '陆', '叶', '江', '楚', '萧', '姜', '白', '温', '秦', '谢', '云', '裴'];
export const GIVEN_NAMES = ['青玄', '长夜', '听雪', '归尘', '无咎', '云舟', '知微', '景行', '若水', '怀瑾', '一朝', '拾月', '苍梧', '明远', '鹤鸣', '惊蛰'];

export const SAVE_KEY = 'wjxx.save.v3';
export const SAVE_SLOT_PREFIX = 'wjxx.save.v3.slot';
export const SAVE_SLOT_COUNT = 3;
export const ACTIVE_SLOT_KEY = 'wjxx.save.active';
export const META_KEY = 'wjxx.meta.v3';
export const SAVE_VERSION = 1;
export const SETTINGS_KEY = 'wjxx.settings.v2';
export const AI_CONFIG_KEY = 'wjxx.ai.config.v3';
export const GUIDE_SEEN_KEY = 'wjxx.guide.seen';
/** 从该境界起，突破到下一境界须渡天劫（即踏入元婴及以上） */
export const TRIBULATION_FROM_REALM = 3;
/** 每多少毫秒现实游玩时间增长一岁 */
export const AGE_MS_PER_YEAR = 120000;

/** 境界对应的寿元上限 */
export function lifespanFor(realmIndex: number): number {
  return REALMS[Math.min(realmIndex, REALMS.length - 1)]?.lifespan ?? 80;
}

export function realmName(realmIndex: number): string {
  return REALMS[Math.min(realmIndex, REALMS.length - 1)]?.name ?? '凡人';
}
