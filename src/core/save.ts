import { SAVE_KEY, SETTINGS_KEY, SAVE_VERSION, ENERGY_PER_MONTH, getRealm } from './constants';
import { generateWorld, startPos } from './world';
import type { GameSettings, GameState } from './types';

export const DEFAULT_SETTINGS: GameSettings = {
  sound: true,
  fontSize: 'normal',
  aiProposalEnabled: true,
  showSeed: true,
};

export interface SaveEnvelope {
  version: number;
  savedAt: number;
  state: GameState;
}

export function serializeSave(state: GameState): string {
  const env: SaveEnvelope = { version: SAVE_VERSION, savedAt: Date.now(), state };
  return JSON.stringify(env);
}

/** 把 v1 存档（1 回合 = 1 年）迁移到 v2（1 回合 = 1 月） */
export function migrateV1(old: any): GameState {
  const c = old.character ?? {};
  const oldRealm = getRealm(c.realmId ?? 0);
  // v1 修为上限是 100，按比例折算到新境界需求
  const ratio = Math.max(0, Math.min(1, (c.cultivation ?? 0) / 100));
  const newCultivation = Math.floor(ratio * oldRealm.cultivationNeeded);
  const yearMonths = (old.year ?? 0) * 12;
  return {
    ...old,
    version: SAVE_VERSION,
    year: yearMonths,
    month: (yearMonths % 12) + 1,
    energy: ENERGY_PER_MONTH,
    retreatYears: 0,
    character: {
      ...c,
      month: yearMonths % 12,
      cultivation: newCultivation,
    },
    templateLastTurn: {},
    logs: [],
  } as GameState;
}

export function parseSave(raw: string): GameState | null {
  try {
    const env = JSON.parse(raw) as SaveEnvelope;
    if (!env || typeof env !== 'object' || !env.state) return null;
    const s = env.state as any;
    if (!s.character || typeof s.seed !== 'number') return null;
    if (env.version === 1) return migrateV1(s);
    if (env.version === 2) return migrateV2(s);
    if (env.version !== SAVE_VERSION) return null;
    if (typeof s.month !== 'number') s.month = ((s.year ?? 0) % 12) + 1;
    if (typeof s.energy !== 'number') s.energy = ENERGY_PER_MONTH;
    if (typeof s.retreatYears !== 'number') s.retreatYears = 0;
    if (typeof s.character.month !== 'number') s.character.month = (s.month - 1) % 12;
    if (!Array.isArray(s.world) || s.world.length === 0) {
      s.world = generateWorld(s.seed);
      s.pos = startPos(s.world);
    }
    if (typeof s.pos !== 'number') s.pos = startPos(s.world);
    return s as GameState;
  } catch {
    return null;
  }
}

/** 把 v2 存档（无世界地图）迁移到 v3：按 seed 重新生成地图并放到出生格 */
export function migrateV2(old: any): GameState {
  const world = generateWorld(old.seed ?? 0);
  return {
    ...old,
    version: SAVE_VERSION,
    world,
    pos: startPos(world),
  } as GameState;
}

/** localStorage 封装（Node 测试环境下静默降级） */
function storage(): Storage | null {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    /* ignore */
  }
  return null;
}

export function saveGame(state: GameState): boolean {
  const st = storage();
  if (!st) return false;
  try {
    st.setItem(SAVE_KEY, serializeSave(state));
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
    if (raw) {
      const s = parseSave(raw);
      if (s) return s;
    }
    // 兼容 v1 旧键
    const legacyRaw = st.getItem('wanjie-save-v1');
    if (legacyRaw) {
      const legacy = parseSave(legacyRaw);
      if (legacy) return legacy;
    }
    const v2Raw = st.getItem('wanjie-save-v2');
    if (v2Raw) {
      const v2 = parseSave(v2Raw);
      if (v2) return v2;
    }
    return null;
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

export function hasSave(): boolean {
  return loadGame() !== null;
}

export function loadSettings(): GameSettings {
  const st = storage();
  if (!st) return { ...DEFAULT_SETTINGS };
  try {
    const raw = st.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<GameSettings>) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  const st = storage();
  if (!st) return;
  try {
    st.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
}
