// 万劫问仙 · 本地设置（音效 / 字号）
import { SETTINGS_KEY } from './constants';

export type FontSizeKey = 'small' | 'normal' | 'large';

export interface GameSettings {
  sound: boolean;
  fontScale: FontSizeKey;
}

export function defaultSettings(): GameSettings {
  return { sound: true, fontScale: 'normal' };
}

function storage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function loadSettings(): GameSettings {
  const base = defaultSettings();
  const st = storage();
  if (!st) return base;
  try {
    const raw = st.getItem(SETTINGS_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      sound: typeof parsed.sound === 'boolean' ? parsed.sound : base.sound,
      fontScale: parsed.fontScale === 'small' || parsed.fontScale === 'large' ? parsed.fontScale : 'normal',
    };
  } catch {
    return base;
  }
}

export function saveSettings(next: GameSettings): void {
  const st = storage();
  if (!st) return;
  try {
    st.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch {
    /* 存储不可用时忽略 */
  }
}
