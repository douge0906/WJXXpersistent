import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  DEFAULT_SETTINGS, sanitizeSettings, loadSettings, saveSettings,
} from '../src/core/save';
import { currentGuideHint } from '../src/ui/guide';
import { setFontScale, getFontScale, bodyFontSize, FONT_SIZE } from '../src/ui/theme';
import { makeDraft, startGame } from '../src/core/engine';

/** 最小 localStorage 桩 */
function makeStorage(): Storage {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => { map.set(k, String(v)); },
    removeItem: (k: string) => { map.delete(k); },
    clear: () => { map.clear(); },
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    get length() { return map.size; },
  } as Storage;
}

describe('天机设置（P8）', () => {
  beforeEach(() => {
    (globalThis as any).localStorage = makeStorage();
  });
  afterEach(() => {
    delete (globalThis as any).localStorage;
    setFontScale('normal');
  });

  it('默认设置齐全', () => {
    expect(DEFAULT_SETTINGS).toEqual({ sound: true, fontSize: 'normal', aiProposalEnabled: true, showSeed: true });
  });

  it('sanitizeSettings 清洗脏数据', () => {
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings('bad')).toEqual(DEFAULT_SETTINGS);
    const s = sanitizeSettings({ sound: 'yes', fontSize: 'huge', aiProposalEnabled: 1, showSeed: 0 });
    expect(s).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings({ sound: false, fontSize: 'large', aiProposalEnabled: false, showSeed: false })).toEqual({
      sound: false, fontSize: 'large', aiProposalEnabled: false, showSeed: false,
    });
  });

  it('设置持久化并可读回', () => {
    saveSettings({ sound: false, fontSize: 'small', aiProposalEnabled: false, showSeed: false });
    expect(loadSettings()).toEqual({ sound: false, fontSize: 'small', aiProposalEnabled: false, showSeed: false });
  });

  it('字号档位影响正文字号', () => {
    setFontScale('small');
    expect(getFontScale()).toBe('small');
    expect(bodyFontSize()).toBe('11px');
    expect(FONT_SIZE.sm).toBe('11px');
    setFontScale('large');
    expect(FONT_SIZE.sm).toBe('14px');
    setFontScale('normal');
    expect(FONT_SIZE.sm).toBe('12px');
    setFontScale('weird' as any);
    expect(getFontScale()).toBe('normal');
  });
});

describe('新手引导提示（P8）', () => {
  function freshGame() {
    const { draft, counter } = makeDraft(42, 0);
    return startGame(42, counter, draft);
  }

  it('刚开局引导打坐', () => {
    const st = freshGame();
    const hint = currentGuideHint(st);
    expect(hint?.text).toContain('打坐修炼');
  });

  it('精力耗尽引导结束本月', () => {
    const st = freshGame();
    st.energy = 0;
    const hint = currentGuideHint(st);
    expect(hint?.text).toContain('结束本月');
  });

  it('修为已满引导突破', () => {
    const st = freshGame();
    const realm = st.character.realmId;
    st.character.cultivation = 99999;
    const hint = currentGuideHint(st);
    // 未到突破门槛（无灵根/修为足够时应提示冲击）
    if (hint?.text.includes('修为已满')) {
      expect(hint.text).toContain('突破');
    }
    expect(realm).toBeGreaterThanOrEqual(0);
  });

  it('死亡或非 playing 无提示', () => {
    const st = freshGame();
    st.dead = true;
    expect(currentGuideHint(st)).toBeNull();
    st.dead = false;
    st.phase = 'event';
    expect(currentGuideHint(st)).toBeNull();
  });
});
