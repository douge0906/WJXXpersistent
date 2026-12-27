import { SAVE_KEY, SETTINGS_KEY, SAVE_VERSION } from './constants';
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

export function parseSave(raw: string): GameState | null {
  try {
    const env = JSON.parse(raw) as SaveEnvelope;
    if (!env || typeof env !== 'object' || !env.state) return null;
    if (env.version !== SAVE_VERSION) return null;
    const s = env.state;
    if (!s.character || typeof s.seed !== 'number') return null;
    return s;
  } catch {
    return null;
  }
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
    if (!raw) return null;
    return parseSave(raw);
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
