import type { RealmInfo, SpiritRootName } from './types';

/** 境界表 */
export const REALMS: RealmInfo[] = [
  { id: 0, name: '凡人', lifespan: 80, breakthroughBase: 0.9, stages: 1, cultivationNeeded: 100, tribulation: null, tribulationDC: 0 },
  { id: 1, name: '炼气', lifespan: 120, breakthroughBase: 0.7, stages: 13, cultivationNeeded: 160, tribulation: null, tribulationDC: 0 },
  { id: 2, name: '筑基', lifespan: 200, breakthroughBase: 0.55, stages: 4, cultivationNeeded: 500, tribulation: '心魔劫', tribulationDC: 45 },
  { id: 3, name: '结丹', lifespan: 350, breakthroughBase: 0.42, stages: 4, cultivationNeeded: 1300, tribulation: '风火劫', tribulationDC: 55 },
  { id: 4, name: '元婴', lifespan: 600, breakthroughBase: 0.32, stages: 4, cultivationNeeded: 3200, tribulation: '雷劫', tribulationDC: 65 },
  { id: 5, name: '化神', lifespan: 1000, breakthroughBase: 0.24, stages: 4, cultivationNeeded: 7000, tribulation: '因果劫', tribulationDC: 72 },
  { id: 6, name: '炼虚', lifespan: 1600, breakthroughBase: 0.18, stages: 4, cultivationNeeded: 15000, tribulation: '心魔劫', tribulationDC: 78 },
  { id: 7, name: '合体', lifespan: 2500, breakthroughBase: 0.12, stages: 4, cultivationNeeded: 30000, tribulation: '雷劫', tribulationDC: 84 },
  { id: 8, name: '大乘', lifespan: 4000, breakthroughBase: 0.08, stages: 4, cultivationNeeded: 60000, tribulation: '天人五衰', tribulationDC: 90 },
  { id: 9, name: '渡劫', lifespan: 9999, breakthroughBase: 0.05, stages: 4, cultivationNeeded: 120000, tribulation: '飞升之劫', tribulationDC: 95 },
];

export function getRealm(id: number): RealmInfo {
  return REALMS[Math.max(0, Math.min(REALMS.length - 1, id))];
}

/** 灵根配置 */
export const SPIRIT_ROOTS: Record<SpiritRootName, { grade: number; speed: number; breakthroughBonus: number; weight: number }> = {
  天灵根: { grade: 9, speed: 1.8, breakthroughBonus: 12, weight: 2 },
  变异灵根: { grade: 8, speed: 1.55, breakthroughBonus: 9, weight: 5 },
  双灵根: { grade: 7, speed: 1.35, breakthroughBonus: 6, weight: 12 },
  三灵根: { grade: 6, speed: 1.18, breakthroughBonus: 4, weight: 20 },
  四灵根: { grade: 5, speed: 1.05, breakthroughBonus: 2, weight: 26 },
  五灵根: { grade: 4, speed: 0.95, breakthroughBonus: 0, weight: 25 },
  伪灵根: { grade: 3, speed: 0.82, breakthroughBonus: -2, weight: 10 },
};

/** 姓名素材 */
export const SURNAMES = ['林', '苏', '陈', '顾', '沈', '陆', '叶', '江', '白', '萧', '云', '秦', '洛', '温', '谢', '宋', '楚', '韩', '周', '许', '方', '孟', '裴', '柳', '宁'];
export const GIVEN_NAMES = ['青玄', '长歌', '无忌', '若尘', '清和', '归远', '疏影', '知微', '景行', '怀瑾', '雪见', '明烛', '听雨', '孤舟', '寒山', '问渠', '观澜', '不器', '无咎', '临渊', '止水', '星河', '扶摇', '拾光', '见山'];

/** 属性初始范围 */
export const ATTR_RANGES = {
  comprehension: [30, 85] as [number, number],
  physique: [30, 85] as [number, number],
  luck: [25, 85] as [number, number],
  mood: [35, 85] as [number, number],
};

export const SAVE_VERSION = 1;
export const SAVE_KEY = 'wanjie-save-v1';
export const SETTINGS_KEY = 'wanjie-settings-v1';

/** 每年基础寿元消耗 */
export const YEARS_PER_STEP = 1;

/** 修为满后突破需要的最小进度 */
export const CULTIVATION_MAX = 100;

/** 心魔阈值 */
export const HEART_DEMON_EVENT_THRESHOLD = 60;
export const HEART_DEMON_DEATH_THRESHOLD = 100;

/** 境界突破时寿元上限提升（取 REALMS 中的 lifespan 作为新上限） */
export function breakthroughSuccessChance(base: number, spiritRootBonus: number, mood: number, heartDemon: number, extraBonus = 0): number {
  const moodBonus = (mood - 50) * 0.3;
  const demonPenalty = heartDemon * 0.4;
  return Math.max(0.05, Math.min(0.98, base + spiritRootBonus / 100 + moodBonus / 100 - demonPenalty / 100 + extraBonus / 100));
}
