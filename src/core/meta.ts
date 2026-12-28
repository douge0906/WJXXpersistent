// 万劫问仙 · 轮回元进度与传承点消费（P7）
// 独立 localStorage 键保存结局图鉴与轮回进度；Node 测试环境静默降级。
import { META_KEY } from './constants';
import type { MetaProgress } from './types';
import { ACHIEVEMENTS } from './achievements';

export interface ReincarnationAllocation {
  comprehension?: number;
  physique?: number;
  luck?: number;
  mood?: number;
  /** 以传承点换灵石的次数（1 点 = 2 灵石） */
  stones?: number;
}

/** 属性点每点消耗 1 传承点；灵石每点消耗 1 传承点、换 2 灵石 */
export const ALLOCATION_COST_PER_POINT = 1;
export const STONES_PER_LEGACY_POINT = 2;
/** 灵石兑换上限（每次转世最多 20 点 = 40 灵石），防止灵石膨胀 */
export const MAX_STONES_POINTS = 20;
/** 前世回响灵石上限 */
export const ECHO_STONES_CAP = 30;
/** 转世重掷天赋消耗 */
export const REROLL_TALENT_COST = 3;

export function defaultMeta(): MetaProgress {
  return {
    lives: 0,
    endings: [],
    endingLives: {},
    bestRealm: 0,
    totalEvents: 0,
    legacyPoints: 0,
    prevRealm: 0,
    prevEndingId: null,
    achievements: [],
    achievementProgress: {},
  };
}

/** 兜底补全任意来源的 meta 对象 */
export function normalizeMeta(raw: any): MetaProgress {
  const base = defaultMeta();
  if (!raw || typeof raw !== 'object') return base;
  const endings = Array.isArray(raw.endings) ? raw.endings.filter((x: unknown) => typeof x === 'string') : [];
  const endingLives: Record<string, number> = {};
  if (raw.endingLives && typeof raw.endingLives === 'object') {
    for (const [k, v] of Object.entries(raw.endingLives)) {
      if (typeof v === 'number' && Number.isFinite(v)) endingLives[k] = v;
    }
  }
  const knownAchievements = new Set(ACHIEVEMENTS.map((a) => a.id));
  const achievements: string[] = Array.isArray(raw.achievements)
    ? Array.from(new Set(raw.achievements.filter((x: unknown): x is string => typeof x === 'string' && knownAchievements.has(x))))
    : [];
  const achievementProgress: Record<string, number> = {};
  if (raw.achievementProgress && typeof raw.achievementProgress === 'object') {
    for (const [k, v] of Object.entries(raw.achievementProgress)) {
      if (typeof v === 'number' && Number.isFinite(v)) achievementProgress[k] = Math.max(0, Math.floor(v));
    }
  }
  for (const id of achievements) achievementProgress[id] = Math.max(1, achievementProgress[id] ?? 1);
  return {
    lives: typeof raw.lives === 'number' && Number.isFinite(raw.lives) ? Math.max(0, Math.floor(raw.lives)) : 0,
    endings: Array.from(new Set(endings)),
    endingLives,
    bestRealm: typeof raw.bestRealm === 'number' ? Math.max(0, Math.floor(raw.bestRealm)) : 0,
    totalEvents: typeof raw.totalEvents === 'number' ? Math.max(0, Math.floor(raw.totalEvents)) : 0,
    legacyPoints: typeof raw.legacyPoints === 'number' ? Math.max(0, Math.floor(raw.legacyPoints)) : 0,
    prevRealm: typeof raw.prevRealm === 'number' ? Math.max(0, Math.floor(raw.prevRealm)) : 0,
    prevEndingId: typeof raw.prevEndingId === 'string' ? raw.prevEndingId : null,
    achievements,
    achievementProgress,
  };
}

/** 合并两份 meta：标量以 primary 为准，结局图鉴取并集（保留最早达成世数） */
export function mergeMeta(primary: any, secondary: any): MetaProgress {
  const x = normalizeMeta(primary);
  const y = normalizeMeta(secondary);
  const endings = Array.from(new Set([...x.endings, ...y.endings]));
  const endingLives: Record<string, number> = { ...y.endingLives, ...x.endingLives };
  for (const id of endings) {
    const vx = x.endingLives[id];
    const vy = y.endingLives[id];
    const a = typeof vx === 'number' ? vx : Number.MAX_SAFE_INTEGER;
    const b = typeof vy === 'number' ? vy : Number.MAX_SAFE_INTEGER;
    endingLives[id] = Math.min(a, b);
  }
  const achievements = Array.from(new Set([...x.achievements, ...y.achievements]));
  const achievementProgress: Record<string, number> = { ...y.achievementProgress };
  for (const [k, v] of Object.entries(x.achievementProgress)) {
    achievementProgress[k] = Math.max(achievementProgress[k] ?? 0, v);
  }
  for (const id of achievements) achievementProgress[id] = Math.max(1, achievementProgress[id] ?? 1);
  return {
    lives: x.lives,
    endings,
    endingLives,
    bestRealm: Math.max(x.bestRealm, y.bestRealm),
    totalEvents: Math.max(x.totalEvents, y.totalEvents),
    legacyPoints: x.legacyPoints,
    prevRealm: x.prevRealm,
    prevEndingId: x.prevEndingId ?? y.prevEndingId,
    achievements,
    achievementProgress,
  };
}

/** 解锁一个结局（幂等），记录首次达成世数 */
export function unlockEnding(meta: MetaProgress, endingId: string | null | undefined, life: number): MetaProgress {
  const m = normalizeMeta(meta);
  if (!endingId) return m;
  if (!m.endings.includes(endingId)) {
    m.endings.push(endingId);
    m.endingLives[endingId] = Math.max(1, Math.floor(life || 1));
  } else if (m.endingLives[endingId] === undefined) {
    m.endingLives[endingId] = Math.max(1, Math.floor(life || 1));
  }
  return m;
}

/** 分配方案总花费（非法值按 0 处理） */
export function allocationCost(a: ReincarnationAllocation | undefined): number {
  if (!a) return 0;
  const n = (v: number | undefined) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
  const attr = n(a.comprehension) + n(a.physique) + n(a.luck) + n(a.mood);
  const stones = Math.min(MAX_STONES_POINTS, n(a.stones));
  return (attr + stones) * ALLOCATION_COST_PER_POINT;
}

/** 校验分配方案是否合法（余额足够、灵石不超上限） */
export function validateAllocation(
  available: number,
  a: ReincarnationAllocation | undefined,
): { ok: boolean; cost: number; reason: string } {
  if (!a) return { ok: true, cost: 0, reason: '' };
  const n = (v: number | undefined) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
  if (n(a.stones) > MAX_STONES_POINTS) {
    return { ok: false, cost: allocationCost(a), reason: `灵石兑换最多 ${MAX_STONES_POINTS} 点` };
  }
  const cost = allocationCost(a);
  if (cost > Math.max(0, Math.floor(available))) {
    return { ok: false, cost, reason: '传承点不足' };
  }
  return { ok: true, cost, reason: '' };
}

/** 应用分配方案到草稿属性/灵石（返回新对象，不改原 draft 的引用） */
export function applyAllocationToDraft<T extends { attributes: { comprehension: number; physique: number; luck: number; mood: number }; spiritStones: number }>(
  draft: T,
  a: ReincarnationAllocation | undefined,
): T {
  if (!a) return draft;
  const n = (v: number | undefined) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
  const clamp = (v: number) => Math.max(1, Math.min(100, v));
  const out: T = {
    ...draft,
    attributes: {
      comprehension: clamp(draft.attributes.comprehension + n(a.comprehension)),
      physique: clamp(draft.attributes.physique + n(a.physique)),
      luck: clamp(draft.attributes.luck + n(a.luck)),
      mood: clamp(draft.attributes.mood + n(a.mood)),
    },
    spiritStones: draft.spiritStones + Math.min(MAX_STONES_POINTS, n(a.stones)) * STONES_PER_LEGACY_POINT,
  };
  return out;
}

/** 前世回响：按上一世最高境界给少量灵石（第 2 世起） */
export function echoStonesFor(prevRealm: number): number {
  if (prevRealm <= 0) return 0;
  return Math.min(ECHO_STONES_CAP, prevRealm * 5);
}

// ── 持久化 ────────────────────────────────────────────────

function storage(): Storage | null {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    /* ignore */
  }
  return null;
}

export function serializeMeta(meta: MetaProgress): string {
  return JSON.stringify(normalizeMeta(meta));
}

export function parseMeta(raw: string | null | undefined): MetaProgress | null {
  if (!raw) return null;
  try {
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== 'object') return null;
    return normalizeMeta(obj);
  } catch {
    return null;
  }
}

export function loadMeta(): MetaProgress {
  const st = storage();
  if (!st) return defaultMeta();
  try {
    const raw = st.getItem(META_KEY);
    return parseMeta(raw) ?? defaultMeta();
  } catch {
    return defaultMeta();
  }
}

export function saveMeta(meta: MetaProgress): boolean {
  const st = storage();
  if (!st) return false;
  try {
    st.setItem(META_KEY, serializeMeta(meta));
    return true;
  } catch {
    return false;
  }
}

export function clearMeta(): void {
  const st = storage();
  if (!st) return;
  try {
    st.removeItem(META_KEY);
  } catch {
    /* ignore */
  }
}
