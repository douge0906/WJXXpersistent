import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createNewGame, advanceAge, tryBreakthrough } from '../src/core/game';
import { rollCharacter } from '../src/core/character';
import { ACTIVE_SLOT_KEY, AGE_MS_PER_YEAR, REALMS, SAVE_KEY, TRIBULATION_FROM_REALM, lifespanFor } from '../src/core/constants';
import {
  clearSave,
  defaultMeta,
  deleteSaveSlot,
  findFreeSlot,
  getActiveSlot,
  latestSlot,
  listSaveSlots,
  loadGame,
  loadGameFromSlot,
  loadMeta,
  saveGame,
  saveGameToSlot,
  saveMeta,
  setActiveSlot,
} from '../src/core/save';
import {
  CODEX_CATEGORIES,
  CODEX_ENTRIES,
  codexEntry,
  codexIdForInventoryKey,
  codexProgress,
  isCodexKnown,
  recordCodexEntry,
  syncCodexFromState,
} from '../src/core/codex';
import {
  TRIBULATION_GUARD_MP,
  breakthroughStatus,
  completeTribulation,
  createTribulation,
  takeTribulationWave,
  tribulationWaveDamage,
  tribulationWaves,
} from '../src/core/breakthrough';
import {
  LEGACY_TALENTS,
  applyLegacyToState,
  canUnlockTalent,
  hasTalent,
  isLifeEnded,
  legacyForRun,
  legacyTalent,
  recordPastLife,
  unlockTalent,
} from '../src/core/reincarnation';
import { decodeExplored, encodeExplored } from '../src/world/world';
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

function draft(name = '顾长歌'): CharacterDraft {
  const d = rollCharacter(2026);
  d.name = name;
  d.spiritRoot = '伪灵根';
  d.attributes = { physique: 50, comprehension: 50, luck: 50, mind: 50 };
  return d;
}

describe('阶段7 · 多档存档', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('三卷存档各自保存、读取、删除', () => {
    const a = createNewGame(draft('甲'), 11).state;
    const b = createNewGame(draft('乙'), 22).state;
    const c = createNewGame(draft('丙'), 33).state;
    expect(saveGameToSlot(1, a)).toBe(true);
    expect(saveGameToSlot(2, b)).toBe(true);
    expect(saveGameToSlot(3, c)).toBe(true);

    const slots = listSaveSlots();
    expect(slots).toHaveLength(3);
    expect(slots.map((s) => s.exists)).toEqual([true, true, true]);
    expect(slots.map((s) => s.name)).toEqual(['甲', '乙', '丙']);
    expect(loadGameFromSlot(2)?.character.name).toBe('乙');
    expect(loadGameFromSlot(3)?.seed).toBe(33);

    deleteSaveSlot(2);
    expect(listSaveSlots().map((s) => s.exists)).toEqual([true, false, true]);
    expect(loadGameFromSlot(2)).toBeNull();
  });

  it('激活卷决定 saveGame / loadGame，findFreeSlot 与 latestSlot 正确', () => {
    const a = createNewGame(draft('甲'), 11).state;
    const b = createNewGame(draft('乙'), 22).state;
    expect(getActiveSlot()).toBe(1);
    const nowSpy = vi.spyOn(Date, 'now');
    nowSpy.mockReturnValue(1000);
    expect(saveGame(a)).toBe(true);
    expect(findFreeSlot()).toBe(2);
    expect(setActiveSlot(2)).toBe(true);
    nowSpy.mockReturnValue(2000);
    expect(saveGame(b)).toBe(true);
    nowSpy.mockRestore();
    expect(getActiveSlot()).toBe(2);
    expect(loadGame()?.character.name).toBe('乙');
    expect(findFreeSlot()).toBe(3);
    expect(latestSlot()).toBe(2);
    clearSave();
    expect(loadGame()).toBeNull();
    expect(loadGameFromSlot(1)?.character.name).toBe('甲');
  });

  it('旧版单档存档（wjxx.save.v3）自动迁移到第 1 卷', () => {
    const legacy = createNewGame(draft('旧梦'), 77).state;
    localStorage.setItem(SAVE_KEY, JSON.stringify(legacy));
    expect(getActiveSlot()).toBe(1);
    const loaded = loadGameFromSlot(1);
    expect(loaded?.character.name).toBe('旧梦');
    expect(localStorage.getItem('wjxx.save.v3.slot1')).not.toBeNull();
    expect(listSaveSlots()[0].exists).toBe(true);
  });

  it('meta 规范化：损坏或缺失字段回退默认值', () => {
    localStorage.setItem('wjxx.meta.v3', JSON.stringify({ runs: 2, codex: { 'realm:0': 5, bad: 'x' } }));
    const m = loadMeta();
    expect(m.runs).toBe(2);
    expect(m.codex).toEqual({ 'realm:0': 5 });
    expect(m.legacyPoints).toBe(0);
    expect(m.talents).toEqual([]);
    expect(m.pastLives).toEqual([]);
    expect(localStorage.getItem(ACTIVE_SLOT_KEY)).toBeNull();
  });
});

describe('阶段7 · 图鉴', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('条目库覆盖九类，recordCodexEntry 首次返回 true 之后 false', () => {
    expect(CODEX_CATEGORIES).toHaveLength(9);
    expect(CODEX_ENTRIES.length).toBeGreaterThan(30);
    expect(codexEntry('realm:0')?.name).toBe(REALMS[0].name);
    expect(codexEntry('nope')).toBeUndefined();

    const meta = defaultMeta();
    expect(recordCodexEntry(meta, 'realm:0')).toBe(true);
    expect(recordCodexEntry(meta, 'realm:0')).toBe(false);
    expect(recordCodexEntry(meta, 'unknown:id')).toBe(false);
    expect(isCodexKnown(meta, 'realm:0')).toBe(true);
    expect(isCodexKnown(meta, 'realm:1')).toBe(false);
  });

  it('codexProgress 统计总收录与分类收录', () => {
    const meta = defaultMeta();
    recordCodexEntry(meta, 'realm:0');
    recordCodexEntry(meta, 'realm:1');
    recordCodexEntry(meta, 'item:herb_dew');
    const p = codexProgress(meta);
    expect(p.found).toBe(3);
    expect(p.total).toBe(CODEX_ENTRIES.length);
    expect(p.byCategory.realm.found).toBe(2);
    expect(p.byCategory.material.found).toBe(1);
    expect(p.byCategory.beast.found).toBe(0);
  });

  it('背包键换算：丹药按品质后缀归并到同一图鉴条目', () => {
    expect(codexIdForInventoryKey('herb_dew')).toBe('item:herb_dew');
    expect(codexIdForInventoryKey('pill_qi_high')).toBe('pill:pill_qi');
    expect(codexIdForInventoryKey('pill_break_perfect')).toBe('pill:pill_break');
    expect(codexIdForInventoryKey('tali_fire')).toBe('talisman:tali_fire');
    expect(codexIdForInventoryKey('not_a_thing')).toBeNull();
  });

  it('syncCodexFromState 从角色状态同步并跨世保留', () => {
    const { state } = createNewGame(draft(), 5);
    state.inventory = { herb_dew: 2 };
    state.arts.weapon = { id: 'sword_iron', name: '玄铁剑', quality: 'mid', bonus: 6 };
    state.arts.formation = 'ju_ling';
    state.arts.beast = { kind: 'wolf', name: '苍狼', intimacy: 0 };
    const meta = defaultMeta();
    const newly = syncCodexFromState(meta, state);
    expect(newly).toContain('item:herb_dew');
    expect(newly).toContain('weapon:sword_iron');
    expect(newly).toContain('formation:ju_ling');
    expect(newly).toContain('beast:wolf');
    expect(newly).toContain('realm:0');
    // 再同步不重复
    expect(syncCodexFromState(meta, state)).toEqual([]);
    // 跨轮回：保存后重新读取仍在
    saveMeta(meta);
    expect(loadMeta().codex['weapon:sword_iron']).toBeTypeOf('number');
  });
});

describe('阶段7 · 境界突破与天劫', () => {
  it('修为足够且未到天劫门槛时自动突破', () => {
    const { state } = createNewGame(draft(), 3);
    state.character.cultivation = REALMS[0].cultivationNeeded;
    const status = breakthroughStatus(state);
    expect(status.ready).toBe(true);
    expect(status.needsTribulation).toBe(false);
    const realm = tryBreakthrough(state);
    expect(realm).toBe(REALMS[1].name);
    expect(state.character.realmIndex).toBe(1);
    expect(state.character.cultivation).toBe(0);
  });

  it('踏入元婴及以上须渡天劫：tryBreakthrough 不自动突破', () => {
    const { state } = createNewGame(draft(), 4);
    state.character.realmIndex = TRIBULATION_FROM_REALM;
    state.character.cultivation = REALMS[TRIBULATION_FROM_REALM].cultivationNeeded;
    const status = breakthroughStatus(state);
    expect(status.ready).toBe(true);
    expect(status.needsTribulation).toBe(true);
    expect(status.nextRealm).toBe(REALMS[TRIBULATION_FROM_REALM + 1].name);
    expect(tryBreakthrough(state)).toBeNull();
    expect(state.character.realmIndex).toBe(TRIBULATION_FROM_REALM);
  });

  it('渡劫波数随境界增长，运功抵御耗灵力并减半伤害', () => {
    const { state } = createNewGame(draft(), 5);
    state.character.realmIndex = TRIBULATION_FROM_REALM;
    state.character.maxHp = 500;
    state.character.hp = 500;
    state.character.maxMp = 100;
    state.character.mp = 100;
    state.character.cultivation = REALMS[TRIBULATION_FROM_REALM].cultivationNeeded;
    expect(tribulationWaves(3)).toBe(3);
    expect(tribulationWaves(5)).toBe(4);
    expect(tribulationWaves(7)).toBe(5);

    const trib = createTribulation(state);
    expect(trib.waves).toBe(3);
    const base = tribulationWaveDamage(state, 0);
    const step = takeTribulationWave(state, trib, 'guard');
    expect(step.ok).toBe(true);
    expect(trib.mp).toBe(100 - TRIBULATION_GUARD_MP);
    expect(step.damage).toBeLessThanOrEqual(Math.max(1, Math.round(base * 0.5)));
    expect(trib.cleared).toBe(1);
    expect(state.character.realmIndex).toBe(TRIBULATION_FROM_REALM);
  });

  it('渡尽天雷后破境并扣修为', () => {
    const { state } = createNewGame(draft(), 6);
    state.character.realmIndex = TRIBULATION_FROM_REALM;
    state.character.maxHp = 2000;
    state.character.hp = 2000;
    state.character.maxMp = 1000;
    state.character.mp = 1000;
    state.character.cultivation = REALMS[TRIBULATION_FROM_REALM].cultivationNeeded;
    const trib = createTribulation(state);
    while (!trib.finished) takeTribulationWave(state, trib, 'resist');
    expect(trib.success).toBe(true);
    const realm = completeTribulation(state, trib);
    expect(realm).toBe(REALMS[TRIBULATION_FROM_REALM + 1].name);
    expect(state.character.realmIndex).toBe(TRIBULATION_FROM_REALM + 1);
    expect(state.character.cultivation).toBe(0);
  });

  it('气血耗尽则渡劫失败：气血留 1 并散去三成修为', () => {
    const { state } = createNewGame(draft(), 7);
    state.character.realmIndex = TRIBULATION_FROM_REALM;
    state.character.hp = 1;
    state.character.maxHp = 100;
    state.character.cultivation = REALMS[TRIBULATION_FROM_REALM].cultivationNeeded;
    const trib = createTribulation(state);
    const step = takeTribulationWave(state, trib, 'resist');
    expect(step.finished).toBe(true);
    expect(step.success).toBe(false);
    expect(state.character.hp).toBe(1);
    expect(state.character.realmIndex).toBe(TRIBULATION_FROM_REALM);
    const expectedLoss = Math.floor(REALMS[TRIBULATION_FROM_REALM].cultivationNeeded * 0.3);
    expect(state.character.cultivation).toBe(REALMS[TRIBULATION_FROM_REALM].cultivationNeeded - expectedLoss);
    expect(completeTribulation(state, trib)).toBeNull();
  });

  it('传承天赋「雷劫不侵」减免天雷伤害', () => {
    const { state } = createNewGame(draft(), 8);
    state.character.realmIndex = TRIBULATION_FROM_REALM;
    state.character.maxHp = 1000;
    state.character.hp = 1000;
    state.character.maxMp = 1000;
    state.character.mp = 1000;
    const base = tribulationWaveDamage(state, 0);
    const tribA = createTribulation(state);
    const full = takeTribulationWave(state, tribA, 'resist', { talentReduce: 0 });
    const tribB = createTribulation(state);
    const reduced = takeTribulationWave(state, tribB, 'resist', { talentReduce: 0.2 });
    expect(reduced.damage).toBeLessThan(full.damage);
    expect(reduced.damage).toBeLessThanOrEqual(Math.max(1, Math.round(base * 0.8)));
  });
});

describe('阶段7 · 轮回传承与寿元', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('寿元随游玩时间推进，到寿元上限判定终了', () => {
    const { state } = createNewGame(draft(), 9);
    state.character.age = lifespanFor(0) - 1;
    expect(advanceAge(state, AGE_MS_PER_YEAR)).toBe(true);
    expect(state.character.age).toBe(lifespanFor(0));
    expect(isLifeEnded(state)).toBe(true);

    const { state: s2 } = createNewGame(draft(), 10);
    s2.character.age = 20;
    expect(advanceAge(s2, AGE_MS_PER_YEAR * 2 + 5000)).toBe(false);
    expect(s2.character.age).toBe(22);
    expect(s2.flags.ageMs).toBe(5000);
  });

  it('一世终了结算前世、发放传承点并保留前世记录', () => {
    const { state } = createNewGame(draft('前尘子'), 12);
    state.character.realmIndex = 2;
    state.character.age = 210;
    state.discoveredPoiIds = ['p1', 'p2', 'p3', 'p4'];
    const meta = defaultMeta();
    const expected = legacyForRun(state, meta);
    expect(expected).toBe(1 + 2 * 2 + 1);
    const life = recordPastLife(state, meta, '寿元耗尽，坐化归道');
    expect(life.name).toBe('前尘子');
    expect(life.legacy).toBe(expected);
    expect(meta.runs).toBe(1);
    expect(meta.bestRealm).toBe(2);
    expect(meta.legacyPoints).toBe(expected);
    expect(meta.legacyTotal).toBe(expected);
    expect(meta.pastLives).toHaveLength(1);
    expect(meta.pastLives[0].cause).toBe('寿元耗尽，坐化归道');
    expect(loadMeta().pastLives).toHaveLength(1);
  });

  it('传承天赋解锁消耗传承点且不可重复', () => {
    const meta = defaultMeta();
    meta.legacyPoints = 5;
    const t = legacyTalent('talent_stone')!;
    expect(t.cost).toBe(2);
    expect(canUnlockTalent(meta, 'talent_stone')).toBe(true);
    const first = unlockTalent(meta, 'talent_stone');
    expect(first.ok).toBe(true);
    expect(meta.legacyPoints).toBe(3);
    expect(hasTalent(meta, 'talent_stone')).toBe(true);
    const again = unlockTalent(meta, 'talent_stone');
    expect(again.ok).toBe(false);
    const cost3 = LEGACY_TALENTS.find((x) => x.cost === 3)!;
    expect(unlockTalent(meta, cost3.id).ok).toBe(true);
    expect(meta.legacyPoints).toBe(0);
    expect(unlockTalent(meta, 'talent_precognition').ok).toBe(false);
  });

  it('新一世继承传承天赋效果', () => {
    const meta = defaultMeta();
    meta.talents = ['talent_stone', 'talent_precognition', 'talent_vitality', 'talent_sword_bone'];
    const { state } = createNewGame(draft(), 13);
    const stones = state.character.spiritStones;
    const comp = state.character.attributes.comprehension;
    const phys = state.character.attributes.physique;
    const maxHp = state.character.maxHp;
    const notes = applyLegacyToState(state, meta);
    expect(notes.length).toBe(4);
    expect(state.character.spiritStones).toBe(stones + 80);
    expect(state.character.attributes.comprehension).toBe(comp + 4);
    expect(state.character.attributes.physique).toBe(phys + 3);
    expect(state.character.maxHp).toBe(Math.round(maxHp * 1.15));
    expect(state.character.hp).toBe(state.character.maxHp);
    expect(typeof state.flags.legacyApplied).toBe('string');
    expect(state.journal.some((j) => j.title === '轮回传承')).toBe(true);
  });
});

describe('阶段7 · 世界探索状态持久化', () => {
  it('encodeExplored / decodeExplored 往返一致', () => {
    const { world } = createNewGame(draft(), 14);
    for (let i = 0; i < 40; i++) world.explored[i] = 1;
    world.explored[100] = 1;
    const mask = encodeExplored(world);
    expect(mask.length).toBe(world.explored.length);
    const { world: fresh } = createNewGame(draft(), 15);
    expect(decodeExplored(fresh, mask)).toBe(true);
    expect(fresh.explored[0]).toBe(1);
    expect(fresh.explored[100]).toBe(1);
    expect(fresh.explored[200]).toBe(0);
    expect(decodeExplored(fresh, '01')).toBe(false);
  });
});
