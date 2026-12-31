// 万劫问仙 · 洞府经营：品阶晋升、灵田播种收获、聚灵阵修为加成与丹房炼丹加成（纯规则层）
import type { GameState } from './types';
import { itemCount, removeItem, addItem, ITEM_DEFS } from './arts';
import { addJournal } from './game';

export interface CavePlot {
  crop: string | null;
  plantedAt: number;
}

export interface CaveState {
  level: number;
  plots: CavePlot[];
}

export interface CaveResult {
  ok: boolean;
  msg: string;
}

export interface CaveLevelDef {
  name: string;
  stones: number;
  materials: Record<string, number>;
  plots: number;
  arrayMult: number;
  alchemyBonus: number;
  desc: string;
}

export const CAVE_LEVELS: CaveLevelDef[] = [
  { name: '简陋草庐', stones: 0, materials: {}, plots: 1, arrayMult: 1, alchemyBonus: 0, desc: '一庐一席，聊避风雨。' },
  { name: '清修洞府', stones: 150, materials: { herb_dew: 2 }, plots: 2, arrayMult: 1.06, alchemyBonus: 8, desc: '引得清泉入户，灵气初聚。' },
  { name: '灵秀福地', stones: 400, materials: { crystal: 2, herb_fire: 2 }, plots: 3, arrayMult: 1.12, alchemyBonus: 15, desc: '地脉温润，草木逾疾。' },
  { name: '紫府仙宫', stones: 900, materials: { crystal: 5, herb_sun: 3, core: 1 }, plots: 4, arrayMult: 1.2, alchemyBonus: 22, desc: '紫气东来，丹香满堂。' },
];

/** 灵田成熟所需游戏时间（毫秒） */
export const CAVE_GROW_MS = 120000;

/** 可播种的灵草 */
export const CAVE_CROPS = ['herb_dew', 'herb_fire', 'herb_ice', 'herb_sun'] as const;

function labelOf(key: string): string {
  return (ITEM_DEFS as Record<string, { name: string }>)[key]?.name ?? key;
}

/** 幂等补齐洞府状态（旧档缺失时按简陋草庐）；灵田畦数随品阶 */
export function ensureCave(state: GameState): CaveState {
  const cur = state.cave;
  const level = cur && Number.isFinite(cur.level)
    ? Math.min(CAVE_LEVELS.length - 1, Math.max(0, Math.floor(cur.level)))
    : 0;
  const want = CAVE_LEVELS[level].plots;
  if (!cur) {
    const cave: CaveState = { level, plots: Array.from({ length: want }, () => ({ crop: null, plantedAt: 0 })) };
    state.cave = cave;
    return cave;
  }
  // 就地归一化：保持对象身份，避免嵌套调用 ensureCave 后上层引用被替换（收获清畦丢失）
  cur.level = level;
  if (!Array.isArray(cur.plots)) cur.plots = [];
  for (let i = 0; i < want; i++) {
    const plot = cur.plots[i];
    if (!plot || typeof plot !== 'object') {
      cur.plots[i] = { crop: null, plantedAt: 0 };
    } else {
      plot.crop = typeof plot.crop === 'string' && plot.crop ? plot.crop : null;
      plot.plantedAt = Number(plot.plantedAt) || 0;
    }
  }
  cur.plots.length = want;
  return cur;
}

export function caveDef(state: GameState): CaveLevelDef {
  return CAVE_LEVELS[ensureCave(state).level];
}

/** 聚灵阵修为倍率（applyEffects 结算时读取，未建洞府返回 1） */
export function caveCultivationMult(state: GameState): number {
  const c = state.cave;
  return c ? CAVE_LEVELS[Math.min(c.level, CAVE_LEVELS.length - 1)].arrayMult : 1;
}

/** 丹房炼丹品质提升概率（百分比） */
export function caveAlchemyBonus(state: GameState): number {
  const c = state.cave;
  return c ? CAVE_LEVELS[Math.min(c.level, CAVE_LEVELS.length - 1)].alchemyBonus : 0;
}

export function caveYield(state: GameState): number {
  return ensureCave(state).level >= 3 ? 3 : 2;
}

/** 晋升下一品阶洞府：扣灵石与材料，灵田畦数随之增加 */
export function upgradeCave(state: GameState): CaveResult {
  const cave = ensureCave(state);
  if (cave.level >= CAVE_LEVELS.length - 1) return { ok: false, msg: '洞府已臻紫府仙宫之境，无可再晋。' };
  const next = CAVE_LEVELS[cave.level + 1];
  if (state.character.spiritStones < next.stones) return { ok: false, msg: `灵石不足：晋升需 ${next.stones}，现有 ${state.character.spiritStones}。` };
  for (const [k, n] of Object.entries(next.materials)) {
    if (itemCount(state, k) < n) return { ok: false, msg: `${labelOf(k)}不足：需 ×${n}，现有 ${itemCount(state, k)}。` };
  }
  state.character.spiritStones -= next.stones;
  for (const [k, n] of Object.entries(next.materials)) removeItem(state, k, n);
  cave.level += 1;
  while (cave.plots.length < next.plots) cave.plots.push({ crop: null, plantedAt: 0 });
  cave.plots.length = next.plots;
  const msg = `洞府晋升：「${next.name}」落成！${next.desc}（灵田 ${next.plots} 畦，聚灵阵修为 ×${next.arrayMult}）`;
  addJournal(state, '洞府晋升', msg, 'explore');
  return { ok: true, msg };
}

export function cavePlant(state: GameState, plotIndex: number, crop: string): CaveResult {
  const cave = ensureCave(state);
  const plot = cave.plots[plotIndex];
  if (!plot) return { ok: false, msg: '并无此畦灵田。' };
  if (plot.crop) return { ok: false, msg: '此畦已有灵草在长。' };
  if (!(CAVE_CROPS as readonly string[]).includes(crop)) return { ok: false, msg: '只能播种灵草。' };
  if (itemCount(state, crop) < 1) return { ok: false, msg: `行囊并无${labelOf(crop)}，先去采集或于坊市购得。` };
  removeItem(state, crop, 1);
  plot.crop = crop;
  plot.plantedAt = state.playTimeMs;
  return { ok: true, msg: `于灵田播下${labelOf(crop)}，静候灵气成熟。` };
}

/** 距离成熟还剩毫秒（空畦为 0） */
export function caveMatureIn(state: GameState, plot: CavePlot): number {
  if (!plot.crop) return 0;
  return Math.max(0, plot.plantedAt + CAVE_GROW_MS - state.playTimeMs);
}

export function caveHarvest(state: GameState, plotIndex: number): CaveResult {
  const cave = ensureCave(state);
  const plot = cave.plots[plotIndex];
  if (!plot) return { ok: false, msg: '并无此畦灵田。' };
  if (!plot.crop) return { ok: false, msg: '此畦空无一物。' };
  const remain = caveMatureIn(state, plot);
  if (remain > 0) return { ok: false, msg: `尚未成熟，还需 ${Math.ceil(remain / 1000)} 秒。` };
  const crop = plot.crop;
  const n = caveYield(state);
  addItem(state, crop, n);
  plot.crop = null;
  plot.plantedAt = 0;
  return { ok: true, msg: `收获${labelOf(crop)} ×${n}。` };
}

/** 晋升下一阶的代价文案（供 UI 展示） */
export function caveNextCostText(state: GameState): string {
  const cave = ensureCave(state);
  if (cave.level >= CAVE_LEVELS.length - 1) return '已臻极境';
  const next = CAVE_LEVELS[cave.level + 1];
  const mats = Object.entries(next.materials).map(([k, n]) => `${labelOf(k)}×${n}`).join('、');
  return `灵石 ${next.stones}${mats ? ` + ${mats}` : ''} → 「${next.name}」`;
}
