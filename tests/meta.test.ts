import { describe, it, expect } from 'vitest';
import {
  makeDraft,
  startGame,
  doAction,
  endMonth,
  reincarnate,
  previewReincarnate,
  cultivationRate,
  breakthroughChance,
  rollTalentIds,
} from '../src/core/engine';
import {
  TALENTS,
  TALENT_BY_ID,
  aggregateTalentEffects,
  rollTalents,
  talentSummary,
  isTalentId,
} from '../src/core/talents';
import {
  defaultMeta,
  normalizeMeta,
  mergeMeta,
  unlockEnding,
  allocationCost,
  validateAllocation,
  applyAllocationToDraft,
  echoStonesFor,
  serializeMeta,
  parseMeta,
  loadMeta,
  saveMeta,
  clearMeta,
  ALLOCATION_COST_PER_POINT,
  STONES_PER_LEGACY_POINT,
  MAX_STONES_POINTS,
  ECHO_STONES_CAP,
  REROLL_TALENT_COST,
} from '../src/core/meta';
import { serializeSave, parseSave, migrateV7 } from '../src/core/save';
import { resolveEventOption } from '../src/core/engine';
import { EVENT_TEMPLATES } from '../src/content/events';
import { SAVE_VERSION, META_KEY, HEART_DEMON_DEATH_THRESHOLD } from '../src/core/constants';
import { ENDINGS } from '../src/content/endings';
import type { GameState, MetaProgress } from '../src/core/types';

function freshGame(seed = 12345): GameState {
  const { draft, counter } = makeDraft(seed, 0);
  return startGame(seed, counter, draft);
}

/** 构造 localStorage 替身（Node 测试环境无 localStorage） */
function installStorage() {
  const store = new Map<string, string>();
  const stub = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() {
      return store.size;
    },
  };
  (globalThis as any).localStorage = stub;
  return { store, stub };
}

function uninstallStorage() {
  try {
    delete (globalThis as any).localStorage;
  } catch {
    /* ignore */
  }
}

describe('天赋系统', () => {
  it('天赋池为 10 个且 id 唯一、效果字段合法', () => {
    expect(TALENTS.length).toBe(10);
    const ids = new Set(TALENTS.map((t) => t.id));
    expect(ids.size).toBe(TALENTS.length);
    for (const t of TALENTS) {
      expect(t.name.length).toBeGreaterThan(0);
      expect(t.description.length).toBeGreaterThan(0);
      expect(t.weight).toBeGreaterThan(0);
      expect(isTalentId(t.id)).toBe(true);
      expect(TALENT_BY_ID[t.id]).toBe(t);
    }
    expect(ids.has('tian_cong')).toBe(true);
    expect(ids.has('tian_li')).toBe(true);
    expect(ids.has('tian_jue')).toBe(true);
  });

  it('aggregateTalentEffects 正确叠加：乘区相乘、加区相加、取最大', () => {
    const none = aggregateTalentEffects([]);
    expect(none.cultivationMult).toBe(1);
    expect(none.deathSave).toBe(0);
    expect(none.lateBloomAge).toBe(0);

    const one = aggregateTalentEffects(['tian_cong']);
    expect(one.cultivationMult).toBeCloseTo(1.08);

    const multi = aggregateTalentEffects(['tian_cong', 'tian_shuang']);
    expect(multi.cultivationMult).toBeCloseTo(1.08);
    expect(multi.rootSpeedMult).toBeCloseTo(1.1);

    const sum = aggregateTalentEffects(['tian_yun', 'tian_xin', 'tian_zai']);
    expect(sum.luck).toBe(0); // +8 -8
    expect(sum.mood).toBe(8);
    expect(sum.breakthroughBonus).toBe(5);
    expect(sum.failCultivation).toBe(3);

    const hp = aggregateTalentEffects(['tian_ti', 'tian_jian']);
    expect(hp.maxHpMult).toBeCloseTo(1.15);
    expect(hp.physique).toBe(5);
    expect(hp.attackMult).toBeCloseTo(1.1);

    const unknown = aggregateTalentEffects(['not_a_talent', 'tian_cong']);
    expect(unknown.cultivationMult).toBeCloseTo(1.08);
  });

  it('rollTalents 确定性且不重复，数量受上限约束', () => {
    const a = rollTalents(() => 0.42, 2);
    const b = rollTalents(() => 0.42, 2);
    expect(a).toEqual(b);
    expect(a.length).toBe(2);
    expect(new Set(a).size).toBe(2);
    const all = rollTalents(() => 0.5, 50);
    expect(new Set(all).size).toBe(TALENTS.length);
    expect(rollTalents(() => 0.5, 0)).toEqual([]);
  });

  it('rollTalentIds 与 makeDraft 确定性：同种子同结果，首世 1 个/二世 2 个', () => {
    const r1 = rollTalentIds(777, 10, 1);
    const r2 = rollTalentIds(777, 10, 1);
    expect(r1).toEqual(r2);
    expect(r1.talents.length).toBe(1);
    expect(rollTalentIds(777, 10, 2).talents.length).toBe(2);
    const d1 = makeDraft(777, 0, 1);
    const d2 = makeDraft(777, 0, 1);
    expect(d1.draft.talents).toEqual(d2.draft.talents);
    expect(d1.draft.talents!.length).toBe(1);
    expect(makeDraft(777, 0, 2).draft.talents!.length).toBe(2);
  });

  it('talentSummary 输出中文名', () => {
    expect(talentSummary([])).toBe('无');
    expect(talentSummary(['tian_cong', 'tian_li'])).toBe('天生聪慧、天生灵体');
    expect(talentSummary(['unknown'])).toBe('unknown');
  });

  it('天赋效果实际影响开局属性与修炼速率（天生聪慧 / 福星高照 / 天生神力）', () => {
    const baseDraft = makeDraft(2468, 0, 0).draft;
    const base = startGame(2468, 0, baseDraft);
    const bonDraft = makeDraft(2468, 0, 0).draft;
    bonDraft.talents = ['tian_cong'];
    const bon = startGame(2468, 0, bonDraft);
    expect(cultivationRate(bon)).toBeGreaterThan(cultivationRate(base) * 1.05);

    const yunDraft = makeDraft(2468, 0, 0).draft;
    yunDraft.talents = ['tian_yun'];
    const yun = startGame(2468, 0, yunDraft);
    expect(yun.character.attributes.luck).toBe(Math.min(100, base.character.attributes.luck + 8));
  });
});

describe('传承点与轮回分配', () => {
  it('allocationCost 按属性点与灵石点计费', () => {
    expect(allocationCost(undefined)).toBe(0);
    expect(allocationCost({})).toBe(0);
    expect(allocationCost({ comprehension: 3, physique: 2 })).toBe((3 + 2) * ALLOCATION_COST_PER_POINT);
    expect(allocationCost({ stones: 2 })).toBe(2 * ALLOCATION_COST_PER_POINT);
    expect(allocationCost({ stones: 999 })).toBe(MAX_STONES_POINTS * ALLOCATION_COST_PER_POINT);
  });

  it('validateAllocation 校验余额与灵石上限', () => {
    expect(validateAllocation(10, undefined).ok).toBe(true);
    expect(validateAllocation(10, { comprehension: 10 }).ok).toBe(true);
    const over = validateAllocation(5, { comprehension: 6 });
    expect(over.ok).toBe(false);
    expect(over.reason).toContain('传承点不足');
    const stonesOver = validateAllocation(100, { stones: MAX_STONES_POINTS + 1 });
    expect(stonesOver.ok).toBe(false);
    expect(stonesOver.reason).toContain('灵石兑换最多');
    expect(validateAllocation(0, { luck: 1 }).ok).toBe(false);
  });

  it('applyAllocationToDraft 应用属性与灵石并夹紧 1..100 上限，不改原对象', () => {
    const draft = {
      attributes: { comprehension: 95, physique: 50, luck: 50, mood: 50 },
      spiritStones: 0,
    };
    const out = applyAllocationToDraft(draft, { comprehension: 20, luck: 5, stones: 3 });
    expect(out.attributes.comprehension).toBe(100);
    expect(out.attributes.luck).toBe(55);
    expect(out.spiritStones).toBe(3 * STONES_PER_LEGACY_POINT);
    expect(draft.attributes.comprehension).toBe(95);
    expect(draft.spiritStones).toBe(0);
    expect(applyAllocationToDraft(draft, undefined)).toBe(draft);
  });

  it('echoStonesFor 按前世境界给灵石并封顶', () => {
    expect(echoStonesFor(0)).toBe(0);
    expect(echoStonesFor(1)).toBe(5);
    expect(echoStonesFor(3)).toBe(15);
    expect(echoStonesFor(99)).toBe(ECHO_STONES_CAP);
  });

  it('previewReincarnate 返回余额、花费、合法性与前世回响', () => {
    const s = freshGame(4321);
    s.meta = { ...defaultMeta(), lives: 2, legacyPoints: 12, prevRealm: 2, bestRealm: 2 };
    const p = previewReincarnate(s, { comprehension: 5, stones: 2 });
    expect(p.available).toBe(12);
    expect(p.cost).toBe(7);
    expect(p.ok).toBe(true);
    expect(p.echoStones).toBe(10);
    expect(p.talentCount).toBe(2);
    const bad = previewReincarnate(s, { comprehension: 20 });
    expect(bad.ok).toBe(false);
  });

  it('reincarnate 消费传承点、生成 2 个天赋、发放前世回响灵石并保留余额', () => {
    const base = freshGame(4321);
    base.phase = 'dead';
    base.dead = true;
    base.endingId = 'foundation';
    base.character.realmId = 2;
    base.meta = { ...defaultMeta(), lives: 1, legacyPoints: 20, prevRealm: 2, bestRealm: 2 };

    const beforeComp = base.character.attributes.comprehension;
    const s = reincarnate(base, { comprehension: 3, stones: 2 });
    const plain = reincarnate({ ...base, meta: { ...base.meta } });
    expect(s.dead).toBe(false);
    expect(s.phase).toBe('playing');
    expect(s.character.age).toBe(16);
    expect(s.character.talents!.length).toBe(2); // 第 2 世起
    expect(s.meta.lives).toBe(2);
    expect(s.meta.legacyPoints).toBe(20 - (3 + 2)); // 剩 15
    expect(plain.meta.legacyPoints).toBe(20); // 未分配不扣点
    expect(s.character.flags['past_life_echo']).toBe(true);
    // 相对无分配基线：分配 2 点换 4 灵石（前世回响两份基线已含）
    expect(s.character.spiritStones).toBe(plain.character.spiritStones + 4);
    // 分配 3 点悟性相对基线 +3（受 100 上限夹紧）
    expect(s.character.attributes.comprehension).toBe(Math.min(100, plain.character.attributes.comprehension + 3));
    // 继承图鉴与最高境界
    expect(s.meta.bestRealm).toBe(2);
    expect(s.meta.endings.length).toBe(0);
    expect(beforeComp).toBeGreaterThan(0);
  });

  it('前世回响灵石总量封顶 60，不随境界无上限膨胀', () => {
    const base = freshGame(999);
    base.phase = 'dead';
    base.dead = true;
    base.character.realmId = 8;
    base.meta = { ...defaultMeta(), lives: 3, legacyPoints: 60, prevRealm: 8, bestRealm: 8 };
    const plain = reincarnate({ ...base, meta: { ...base.meta } });
    // 无分配时：前世回响不令总灵石超过 60
    expect(plain.character.spiritStones).toBeLessThanOrEqual(60);
    // 分配 20 点灵石（+40）：分配灵石先计入，回响按剩余空间补足，不重复结算
    const s = reincarnate(base, { stones: 20 });
    expect(s.character.talents!.length).toBe(2);
    expect(s.character.spiritStones).toBeGreaterThanOrEqual(40);
    expect(s.character.spiritStones).toBeLessThanOrEqual(100);
    expect(s.meta.lives).toBe(4);
    expect(s.meta.legacyPoints).toBe(40);
  });

  it('非法分配方案回退为不分配（不扣传承点）', () => {
    const base = freshGame(555);
    base.phase = 'dead';
    base.dead = true;
    base.meta = { ...defaultMeta(), lives: 1, legacyPoints: 3, prevRealm: 1, bestRealm: 1 };
    const s = reincarnate(base, { comprehension: 99 });
    expect(s.meta.legacyPoints).toBe(3);
  });

  it('传承点分配可叠加不溢出：单次最多 20 点灵石', () => {
    const base = freshGame(676);
    base.phase = 'dead';
    base.dead = true;
    base.meta = { ...defaultMeta(), lives: 1, legacyPoints: 50, prevRealm: 0, bestRealm: 0 };
    const s = reincarnate(base, { stones: 20 });
    const plain = reincarnate({ ...base, meta: { ...base.meta } });
    expect(s.character.spiritStones).toBe(plain.character.spiritStones + 40);
    expect(s.meta.legacyPoints).toBe(30);
  });
});

describe('轮回元进度与结局图鉴', () => {
  it('normalizeMeta 兜底任意异常输入', () => {
    const m = normalizeMeta(null);
    expect(m).toEqual(defaultMeta());
    const parsedRaw = normalizeMeta({
      lives: 2.9,
      endings: ['a', 'b', 'a', 5],
      endingLives: { a: 3, b: 'x' },
      bestRealm: -4,
      totalEvents: 'abc',
      legacyPoints: 12.7,
      prevRealm: 3,
      prevEndingId: 'qi',
    });
    expect(parsedRaw.lives).toBe(2);
    expect(parsedRaw.endings).toEqual(['a', 'b']);
    expect(parsedRaw.endingLives).toEqual({ a: 3 });
    expect(parsedRaw.bestRealm).toBe(0);
    expect(parsedRaw.totalEvents).toBe(0);
    expect(parsedRaw.legacyPoints).toBe(12);
    expect(parsedRaw.prevEndingId).toBe('qi');
  });

  it('unlockEnding 幂等并记录最早达成世数，可解锁全部 11 个结局', () => {
    let m: MetaProgress = defaultMeta();
    m = unlockEnding(m, 'qi', 2);
    expect(m.endings).toEqual(['qi']);
    expect(m.endingLives.qi).toBe(2);
    m = unlockEnding(m, 'qi', 7);
    expect(m.endings).toEqual(['qi']);
    expect(m.endingLives.qi).toBe(2);
    expect(unlockEnding(m, null, 3).endings).toEqual(['qi']);
    for (const e of ENDINGS) m = unlockEnding(m, e.id, 1);
    expect(m.endings.length).toBe(ENDINGS.length);
    expect(new Set(m.endings).size).toBe(ENDINGS.length);
  });

  it('mergeMeta 合并两份进度：图鉴并集、取最早世数、标量以主份为准', () => {
    const a = { ...defaultMeta(), lives: 3, legacyPoints: 8, bestRealm: 2, endings: ['qi'], endingLives: { qi: 4 } };
    const b = { ...defaultMeta(), lives: 5, legacyPoints: 99, bestRealm: 4, endings: ['qi', 'core'], endingLives: { qi: 2, core: 5 } };
    const m = mergeMeta(a, b);
    expect(m.lives).toBe(3);
    expect(m.legacyPoints).toBe(8);
    expect(m.bestRealm).toBe(4);
    expect(m.endings.sort()).toEqual(['core', 'qi']);
    expect(m.endingLives.qi).toBe(2);
    expect(m.endingLives.core).toBe(5);
  });

  it('serializeMeta / parseMeta 往返一致，异常 JSON 返回 null', () => {
    const meta = { ...defaultMeta(), lives: 4, endings: ['qi', 'core'], endingLives: { qi: 2, core: 4 }, legacyPoints: 33 };
    const str = serializeMeta(meta);
    expect(parseMeta(str)).toEqual(meta);
    expect(parseMeta('not json')).toBeNull();
    expect(parseMeta('null')).toBeNull();
    expect(parseMeta('')).toBeNull();
    expect(parseMeta(undefined)).toBeNull();
  });

  it('loadMeta / saveMeta / clearMeta 使用独立键 wanjie-meta-v1（localStorage 替身）', () => {
    const { store } = installStorage();
    try {
      expect(loadMeta()).toEqual(defaultMeta());
      const meta = { ...defaultMeta(), lives: 2, endings: ['qi'], endingLives: { qi: 1 }, legacyPoints: 15, bestRealm: 1 };
      expect(saveMeta(meta)).toBe(true);
      expect(store.has(META_KEY)).toBe(true);
      expect(loadMeta()).toEqual(meta);
      clearMeta();
      expect(loadMeta()).toEqual(defaultMeta());
      // 损坏数据兜底
      store.set(META_KEY, '{broken');
      expect(loadMeta()).toEqual(defaultMeta());
    } finally {
      uninstallStorage();
    }
  });

  it('无 localStorage 时静默降级，不抛异常', () => {
    uninstallStorage();
    expect(loadMeta()).toEqual(defaultMeta());
    expect(saveMeta(defaultMeta())).toBe(false);
    expect(() => clearMeta()).not.toThrow();
  });
});

describe('存档 v8 与 v7 迁移', () => {
  it('v8 存档序列化/解析保留天赋、免死与 meta', () => {
    const s = freshGame(888);
    s.character.talents = ['tian_cong', 'tian_li'];
    s.character.deathSaves = 1;
    s.meta = {
      ...defaultMeta(),
      lives: 3,
      endings: ['qi', 'core'],
      endingLives: { qi: 1, core: 3 },
      legacyPoints: 27,
      prevRealm: 2,
      prevEndingId: 'core',
    };
    const raw = serializeSave(s);
    const parsed = parseSave(raw)!;
    expect(parsed).not.toBeNull();
    expect(parsed.version).toBe(SAVE_VERSION);
    expect(parsed.character.talents).toEqual(['tian_cong', 'tian_li']);
    expect(parsed.character.deathSaves).toBe(1);
    expect(parsed.meta.lives).toBe(3);
    expect(parsed.meta.legacyPoints).toBe(27);
    expect(parsed.meta.endings.sort()).toEqual(['core', 'qi']);
    expect(parsed.meta.endingLives.core).toBe(3);
  });

  it('v7 存档迁移到 v8：补 meta、talents、deathSaves 并置版本号', () => {
    const s = freshGame(777);
    const old: any = JSON.parse(JSON.stringify(s));
    delete old.meta;
    delete old.character.talents;
    delete old.character.deathSaves;
    old.version = 7;
    const migrated = migrateV7(old);
    expect(migrated.version).toBe(SAVE_VERSION);
    expect(migrated.meta).toEqual(defaultMeta());
    expect(migrated.character.talents).toEqual([]);
    expect(migrated.character.deathSaves).toBe(0);
    // 经由 parseSave（envelope version 7）也能走迁移
    const env = { version: 7, savedAt: Date.now(), state: old };
    const parsed = parseSave(JSON.stringify(env));
    expect(parsed).not.toBeNull();
    expect(parsed!.version).toBe(SAVE_VERSION);
    expect(parsed!.meta.lives).toBe(0);
  });

  it('parseSave 对非法内容返回 null', () => {
    expect(parseSave('')).toBeNull();
    expect(parseSave('{oops')).toBeNull();
    expect(parseSave(JSON.stringify({ version: 8, state: {} }))).toBeNull();
    expect(parseSave(JSON.stringify({ version: 999, state: freshGame(1) }))).toBeNull();
  });

  it('死亡触发免死天赋：寿元耗尽被保住、消耗 1 次免死、寿元 +5', () => {
    const s = freshGame(246);
    s.character.deathSaves = 1;
    s.character.age = s.character.lifespan + 1;
    const next = endMonth(s);
    expect(next.dead).toBe(false);
    expect(next.phase).toBe('playing');
    expect(next.character.deathSaves).toBe(0);
    expect(next.character.lifespan).toBeGreaterThanOrEqual(s.character.age + 5);
  });

  it('心魔致死后进入 dead 并结算 meta：累计传承点、记录结局、解锁图鉴', () => {
    installStorage();
    try {
      const s = freshGame(357);
      s.character.heartDemon = HEART_DEMON_DEATH_THRESHOLD;
      s.character.realmId = 2;
      s.meta = defaultMeta();
      const next = endMonth(s);
      expect(next.dead).toBe(true);
      expect(next.phase).toBe('dead');
      expect(next.endingId).toBeTruthy();
      expect(next.legacyPoints).toBeGreaterThan(0);
      expect(next.meta.lives).toBe(1);
      expect(next.meta.legacyPoints).toBe(next.legacyPoints);
      expect(next.meta.prevRealm).toBe(2);
      expect(next.meta.endings).toContain(next.endingId!);
      expect(next.meta.prevEndingId).toBe(next.endingId);
    } finally {
      uninstallStorage();
    }
  });
});

describe('天赋规则挂钩（P7）', () => {
  it('大器晚成：40 岁前不生效、40 岁后修炼效率 ×1.15', () => {
    const baseDraft = makeDraft(4321, 0, 0).draft;
    const base = startGame(4321, 0, baseDraft);
    const jDraft = makeDraft(4321, 0, 0).draft;
    jDraft.talents = ['tian_jue'];
    const j = startGame(4321, 0, jDraft);
    const young = cultivationRate(j);
    expect(young).toBeCloseTo(cultivationRate(base), 5);
    base.character.age = 40;
    j.character.age = 40;
    expect(cultivationRate(j)).toBeCloseTo(cultivationRate(base) * 1.15, 4);
  });

  it('心境通明：突破成功率 +5 个百分点，且不随其他天赋重复叠加', () => {
    const baseDraft = makeDraft(4321, 0, 0).draft;
    baseDraft.talents = [];
    const base = startGame(4321, 0, baseDraft);
    base.character.attributes.mood = 50;
    base.character.heartDemon = 20;
    base.character.spiritRoot.breakthroughBonus = 0;
    const xDraft = makeDraft(4321, 0, 0).draft;
    xDraft.talents = ['tian_xin'];
    const x = startGame(4321, 0, xDraft);
    // 对齐非天赋属性，仅保留天赋突破加成（tian_xin 的 mood+8 已在建角时生效，这里覆盖对齐）
    x.character.attributes.mood = 50;
    x.character.heartDemon = 20;
    x.character.spiritRoot.breakthroughBonus = 0;
    const diff = breakthroughChance(x) - breakthroughChance(base);
    expect(diff).toBeCloseTo(0.05, 6);
    const before = breakthroughChance(x);
    x.character.talents = ['tian_xin', 'tian_cong'];
    expect(breakthroughChance(x)).toBeCloseTo(before, 6);
    x.character.talents = [];
    expect(breakthroughChance(x)).toBeCloseTo(breakthroughChance(base), 6);
  });

  it('灾星入命：检定失败补偿 3 点修为并写入结算行', () => {
    const draft = makeDraft(999, 0, 0).draft;
    draft.talents = ['tian_zai'];
    const s = startGame(999, 0, draft);
    s.character.attributes.comprehension = 1; // 让 DC50 检定必然失败（除非大成功 96+）
    s.character.cultivation = 0;
    s.pendingEvent = { templateId: 'past_life_echo', year: s.year, month: s.month };
    s.phase = 'event';
    const next = resolveEventOption(s, 'chase');
    if (next.lastRoll && !next.lastRoll.success) {
      expect(next.character.cultivation).toBeGreaterThanOrEqual(3);
      expect(next.lastResolution?.lines.join('')).toContain('灾星入命');
    } else {
      // 极小概率大成功：仍应正常结算
      expect(next.stats.eventsResolved).toBe(s.stats.eventsResolved + 1);
    }
  });

  it('重掷天赋消耗 3 点（REROLL_TALENT_COST）且结果确定', () => {
    expect(REROLL_TALENT_COST).toBe(3);
    const r1 = rollTalentIds(1234, 7, 2);
    const r2 = rollTalentIds(1234, 7, 2);
    expect(r1.talents).toEqual(r2.talents);
    expect(r1.talents.length).toBe(2);
  });

  it('检查用 doAction 也能驱动天赋修炼速率', () => {
    const draft = makeDraft(555, 0, 0).draft;
    draft.talents = ['tian_cong'];
    const s = startGame(555, 0, draft);
    const s2 = doAction(s, 'cultivate');
    expect(s2.character.cultivation).toBeGreaterThan(0);
    expect(s2.energy).toBe(s.energy - 1);
  });

  it('部世起才带前世回响事件（requiresFlag 与模板存在）', () => {
    const draft = makeDraft(66, 0, 0).draft;
    const s = startGame(66, 0, draft);
    expect(s.character.flags['past_life_echo']).toBeUndefined();
    // 模板存在且 once
    const tpl = EVENT_TEMPLATES.find((t) => t.id === 'past_life_echo');
    expect(tpl).toBeTruthy();
    if (!tpl) throw new Error('缺少 past_life_echo 模板');
    expect(tpl.requiresFlag).toBe('past_life_echo');
    expect(tpl.once).toBe(true);
  });
});
