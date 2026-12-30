// 万劫问仙 · 存档（localStorage）
import { META_KEY, SAVE_KEY, SAVE_VERSION } from './constants';
import type { GameState, MetaState } from './types';
import { ensureArts } from './arts';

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

export function saveGame(state: GameState): boolean {
  const st = storage();
  if (!st) return false;
  try {
    st.setItem(SAVE_KEY, JSON.stringify({ ...state, version: SAVE_VERSION }));
    return true;
  } catch {
    return false;
  }
}

export function loadGame(): GameState | null {
  const st = storage();
  if (!st) return null;
  try {
    const raw = st.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isGameState(parsed)) return null;
    // 旧存档补齐背包与百艺字段
    if (!parsed.inventory || typeof parsed.inventory !== 'object') parsed.inventory = {};
    ensureArts(parsed);
    return parsed;
  } catch {
    return null;
  }
}

export function clearSave(): void {
  const st = storage();
  if (!st) return;
  try {
    st.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
}

export function defaultMeta(): MetaState {
  return { version: 1, runs: 0, bestRealm: 0, achievements: [] };
}

export function loadMeta(): MetaState {
  const st = storage();
  if (!st) return defaultMeta();
  try {
    const raw = st.getItem(META_KEY);
    if (!raw) return defaultMeta();
    const parsed = JSON.parse(raw) as Partial<MetaState>;
    return {
      version: 1,
      runs: typeof parsed.runs === 'number' ? parsed.runs : 0,
      bestRealm: typeof parsed.bestRealm === 'number' ? parsed.bestRealm : 0,
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements.map(String) : [],
    };
  } catch {
    return defaultMeta();
  }
}

export function saveMeta(meta: MetaState): void {
  const st = storage();
  if (!st) return;
  try {
    st.setItem(META_KEY, JSON.stringify(meta));
  } catch {
    /* ignore */
  }
}
