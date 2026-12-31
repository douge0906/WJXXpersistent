import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearSave, defaultMeta, isGameState, loadGame, loadMeta, saveGame, saveMeta } from '../src/core/save';
import { createNewGame } from '../src/core/game';
import { createCharacter, rollCharacter } from '../src/core/character';
import type { CharacterDraft } from '../src/core/types';

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => Array.from(data.keys())[i] ?? null,
    removeItem: (k) => {
      data.delete(k);
    },
    setItem: (k, v) => {
      data.set(k, v);
    },
  };
}

function draft(): CharacterDraft {
  const d = rollCharacter(99);
  d.name = '沈清霜';
  return d;
}

describe('save · 本地存档', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('isGameState 校验必要结构', () => {
    expect(isGameState(null)).toBe(false);
    expect(isGameState({})).toBe(false);
    expect(isGameState({ version: 1, seed: 1 })).toBe(false);
    const { state } = createNewGame(draft(), 4242);
    expect(isGameState(state)).toBe(true);
    expect(isGameState({ ...state, position: { x: 'bad' } })).toBe(false);
  });

  it('saveGame / loadGame / clearSave 往返一致', () => {
    const { state } = createNewGame(draft(), 4242);
    state.journal.push({ id: 'j1', title: '初入江湖', text: '山门之外。', at: 1, kind: 'story' });
    expect(saveGame(state)).toBe(true);
    const loaded = loadGame();
    expect(loaded).not.toBeNull();
    expect(loaded?.character.name).toBe('沈清霜');
    expect(loaded?.seed).toBe(4242);
    expect(loaded?.journal[0].title).toBe('初入江湖');
    expect(loaded?.character.appearance).toEqual(state.character.appearance);
    clearSave();
    expect(loadGame()).toBeNull();
  });

  it('损坏的存档返回 null 而不是抛异常', () => {
    localStorage.setItem('wjxx.save.v3', '{not valid json');
    expect(loadGame()).toBeNull();
    localStorage.setItem('wjxx.save.v3', JSON.stringify({ version: 1, seed: 1 }));
    expect(loadGame()).toBeNull();
  });

  it('meta 默认值与读写', () => {
    expect(loadMeta()).toEqual(defaultMeta());
    saveMeta({
      version: 1,
      runs: 3,
      bestRealm: 2,
      achievements: ['a', 'b'],
      legacyPoints: 1,
      legacyTotal: 2,
      talents: ['talent_stone'],
      pastLives: [],
      codex: {},
    });
    const m = loadMeta();
    expect(m.runs).toBe(3);
    expect(m.bestRealm).toBe(2);
    expect(m.achievements).toEqual(['a', 'b']);
    localStorage.setItem('wjxx.meta.v3', 'broken');
    expect(loadMeta()).toEqual(defaultMeta());
  });

  it('无 localStorage 时安全降级', () => {
    vi.stubGlobal('localStorage', undefined);
    const { state } = createNewGame(draft(), 7);
    expect(saveGame(state)).toBe(false);
    expect(loadGame()).toBeNull();
    expect(loadMeta()).toEqual(defaultMeta());
    const c = createCharacter(draft());
    expect(c.name).toBe('沈清霜');
  });
});
