// 万劫问仙 · 存档（localStorage，多档 + 旧单档迁移 + 全局元数据）
import {
  ACTIVE_SLOT_KEY,
  META_KEY,
  SAVE_KEY,
  SAVE_SLOT_COUNT,
  SAVE_SLOT_PREFIX,
  SAVE_VERSION,
  realmName,
} from './constants';
import type { GameState, MetaState, PastLife } from './types';
import { ensureArts } from './arts';
import { ensureSect } from './sect';
import { ensureTechniques } from './techniques';
import { normalizeDifficulty } from './difficulty';

function storage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function isGameState(v: unknown): v is GameState {
  if (!v || typeof v !== 'object') return false;
  const s = v as Partial<GameState>;
  return (
    typeof s.version === 'number' &&
    typeof s.seed === 'number' &&
    !!s.character &&
    typeof s.character.name === 'string' &&
    typeof s.character.realmIndex === 'number' &&
    !!s.position &&
    typeof s.position.x === 'number' &&
    typeof s.position.y === 'number' &&
    !!s.world &&
    typeof s.world.width === 'number'
  );
}

// ---------- 多档存档 ----------

export function saveSlotKey(slot: number): string {
  return `${SAVE_SLOT_PREFIX}${slot}`;
}

export function clampSlot(slot: number): number {
  const n = Math.floor(Number(slot));
  if (!Number.isFinite(n)) return 1;
  return Math.max(1, Math.min(SAVE_SLOT_COUNT, n));
}

/** 当前激活的存档卷（1..SAVE_SLOT_COUNT），默认 1 */
export function getActiveSlot(): number {
  const st = storage();
  if (!st) return 1;
  try {
    const raw = st.getItem(ACTIVE_SLOT_KEY);
    return raw ? clampSlot(Number(raw)) : 1;
  } catch {
    return 1;
  }
}

export function setActiveSlot(slot: number): boolean {
  const st = storage();
  if (!st) return false;
  try {
    st.setItem(ACTIVE_SLOT_KEY, String(clampSlot(slot)));
    return true;
  } catch {
    return false;
  }
}

function parseSave(raw: string | null): GameState | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isGameState(parsed)) return null;
    // 旧存档补齐背包与百艺字段
    if (!parsed.inventory || typeof parsed.inventory !== 'object') parsed.inventory = {};
    ensureArts(parsed);
    ensureSect(parsed);
    ensureTechniques(parsed);
    parsed.difficulty = normalizeDifficulty(parsed.difficulty);
    return parsed;
  } catch {
    return null;
  }
}

export function loadGameFromSlot(slot: number): GameState | null {
  const st = storage();
  if (!st) return null;
  const s = clampSlot(slot);
  try {
    let raw = st.getItem(saveSlotKey(s));
    if (!raw && s === 1 && st.getItem(ACTIVE_SLOT_KEY) === null) {
      // 旧版单档存档迁移到第 1 卷
      raw = st.getItem(SAVE_KEY);
      if (raw) st.setItem(saveSlotKey(1), raw);
    }
    return parseSave(raw);
  } catch {
    return null;
  }
}

export function saveGameToSlot(slot: number, state: GameState): boolean {
  const st = storage();
  if (!st) return false;
  const s = clampSlot(slot);
  try {
    const payload = JSON.stringify({ ...state, version: SAVE_VERSION, updatedAt: Date.now() });
    st.setItem(saveSlotKey(s), payload);
    if (st.getItem(ACTIVE_SLOT_KEY) === null) st.setItem(ACTIVE_SLOT_KEY, String(s));
    if (s === getActiveSlot()) st.setItem(SAVE_KEY, payload);
    return true;
  } catch {
    return false;
  }
}

export function deleteSaveSlot(slot: number): void {
  const st = storage();
  if (!st) return;
  const s = clampSlot(slot);
  try {
    st.removeItem(saveSlotKey(s));
    if (s === getActiveSlot()) st.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
}

export interface SaveSlotSummary {
  slot: number;
  exists: boolean;
  name: string;
  realmIndex: number;
  realm: string;
  discovered: number;
  playTimeMs: number;
  updatedAt: number;
}

/** 列出所有存档卷概要（空卷 exists=false） */
export function listSaveSlots(): SaveSlotSummary[] {
  const out: SaveSlotSummary[] = [];
  for (let s = 1; s <= SAVE_SLOT_COUNT; s++) {
    const g = loadGameFromSlot(s);
    if (g) {
      out.push({
        slot: s,
        exists: true,
        name: g.character.name,
        realmIndex: g.character.realmIndex,
        realm: realmName(g.character.realmIndex),
        discovered: g.discoveredPoiIds.length,
        playTimeMs: g.playTimeMs,
        updatedAt: g.updatedAt ?? g.createdAt,
      });
    } else {
      out.push({
        slot: s,
        exists: false,
        name: '',
        realmIndex: 0,
        realm: '',
        discovered: 0,
        playTimeMs: 0,
        updatedAt: 0,
      });
    }
  }
  return out;
}

/** 第一个空卷；若全满则返回当前激活卷（覆盖） */
export function findFreeSlot(): number {
  for (const s of listSaveSlots()) {
    if (!s.exists) return s.slot;
  }
  return getActiveSlot();
}

/** 最近更新的存档卷（全是空则返回 null） */
export function latestSlot(): number | null {
  let best: SaveSlotSummary | null = null;
  for (const s of listSaveSlots()) {
    if (!s.exists) continue;
    if (!best || s.updatedAt > best.updatedAt) best = s;
  }
  return best ? best.slot : null;
}

// ---------- 当前卷的快捷读写（保持旧接口） ----------

export function saveGame(state: GameState): boolean {
  return saveGameToSlot(getActiveSlot(), state);
}

export function loadGame(): GameState | null {
  return loadGameFromSlot(getActiveSlot());
}

export function clearSave(): void {
  const st = storage();
  if (!st) return;
  try {
    st.removeItem(saveSlotKey(getActiveSlot()));
    st.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
}

// ---------- 全局元数据（轮回传承 + 图鉴） ----------

export function defaultMeta(): MetaState {
  return {
    version: 1,
    runs: 0,
    bestRealm: 0,
    achievements: [],
    legacyPoints: 0,
    legacyTotal: 0,
    talents: [],
    reincarnationShop: {},
    pastLives: [],
    codex: {},
  };
}

function normalizePastLife(v: unknown): PastLife | null {
  if (!v || typeof v !== 'object') return null;
  const p = v as Partial<PastLife>;
  if (typeof p.name !== 'string' || typeof p.realmIndex !== 'number') return null;
  return {
    id: typeof p.id === 'string' ? p.id : `pl_${Math.floor(Math.random() * 1e9).toString(36)}`,
    name: p.name,
    realmIndex: Math.max(0, Math.floor(p.realmIndex)),
    age: typeof p.age === 'number' ? p.age : 0,
    discoverCount: typeof p.discoverCount === 'number' ? p.discoverCount : 0,
    endedAt: typeof p.endedAt === 'number' ? p.endedAt : 0,
    cause: typeof p.cause === 'string' ? p.cause : '坐化',
    legacy: typeof p.legacy === 'number' ? p.legacy : 0,
  };
}

/** 规范化轮回商铺等级表（只保留正整数等级） */
function normalizeShopMap(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (v && typeof v === 'object') {
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (typeof val === 'number' && Number.isFinite(val) && val > 0) out[k] = Math.floor(val);
    }
  }
  return out;
}

/** 把任意来源的元数据规范化（补齐缺失字段、过滤非法值） */
export function normalizeMeta(parsed: unknown): MetaState {
  const base = defaultMeta();
  if (!parsed || typeof parsed !== 'object') return base;
  const p = parsed as Partial<MetaState>;
  const codex: Record<string, number> = {};
  if (p.codex && typeof p.codex === 'object') {
    for (const [k, v] of Object.entries(p.codex)) {
      if (typeof v === 'number' && Number.isFinite(v)) codex[k] = v;
    }
  }
  return {
    version: 1,
    runs: typeof p.runs === 'number' ? p.runs : base.runs,
    bestRealm: typeof p.bestRealm === 'number' ? p.bestRealm : base.bestRealm,
    achievements: Array.isArray(p.achievements) ? p.achievements.map(String) : [],
    legacyPoints: typeof p.legacyPoints === 'number' ? p.legacyPoints : 0,
    legacyTotal: typeof p.legacyTotal === 'number' ? p.legacyTotal : 0,
    talents: Array.isArray(p.talents) ? p.talents.map(String) : [],
    reincarnationShop: normalizeShopMap(p.reincarnationShop),
    pastLives: Array.isArray(p.pastLives)
      ? p.pastLives.map(normalizePastLife).filter((x): x is PastLife => x !== null)
      : [],
    codex,
  };
}

export function loadMeta(): MetaState {
  const st = storage();
  if (!st) return defaultMeta();
  try {
    const raw = st.getItem(META_KEY);
    if (!raw) return defaultMeta();
    return normalizeMeta(JSON.parse(raw));
  } catch {
    return defaultMeta();
  }
}

export function saveMeta(meta: MetaState): void {
  const st = storage();
  if (!st) return;
  try {
    st.setItem(META_KEY, JSON.stringify(normalizeMeta(meta)));
  } catch {
    /* ignore */
  }
}
