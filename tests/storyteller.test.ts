import { describe, it, expect } from 'vitest';
import {
  severityOf,
  decayTension,
  registerEventOutcome,
  shouldGuaranteeEvent,
  filterCandidates,
  weightedCandidates,
  hasDueKarma,
} from '../src/core/storyteller';
import { EVENT_TEMPLATES } from '../src/content/events';
import { makeDraft, startGame } from '../src/core/engine';
import { CALM_GUARANTEE_MONTHS, TENSION_DECAY_PER_MONTH, EVENT_COOLDOWN, SAVE_VERSION } from '../src/core/constants';
import { serializeSave, parseSave, migrateV4 } from '../src/core/save';
import { resolveEnding, getEnding, ENDINGS } from '../src/content/endings';

function freshGame(seed = 12345) {
  const { draft, counter } = makeDraft(seed, 0);
  return startGame(seed, counter, draft);
}

describe('storyteller · 严重度与紧张度', () => {
  it('事件类别映射到三档严重度', () => {
    expect(severityOf('daily')).toBe('calm');
    expect(severityOf('adventure')).toBe('stir');
    expect(severityOf('sect')).toBe('stir');
    expect(severityOf('crisis')).toBe('storm');
    expect(severityOf('heart_demon')).toBe('storm');
    expect(severityOf('tribulation')).toBe('storm');
  });

  it('紧张度按严重度推进、夹在 0–100、每月自然衰减', () => {
    const s = freshGame();
    const calm = EVENT_TEMPLATES.find((t) => t.category === 'daily')!;
    const storm = EVENT_TEMPLATES.find((t) => t.category === 'crisis')!;
    s.tension = 0;
    registerEventOutcome(s, calm);
    expect(s.tension).toBe(0);
    expect(s.lastSeverity).toBe('calm');
    expect(s.calmStreak).toBe(1);
    registerEventOutcome(s, storm);
    expect(s.tension).toBeGreaterThan(0);
    expect(s.lastSeverity).toBe('storm');
    expect(s.calmStreak).toBe(0);
    s.tension = 99;
    registerEventOutcome(s, storm);
    expect(s.tension).toBe(100);
    decayTension(s);
    expect(s.tension).toBe(100 - TENSION_DECAY_PER_MONTH);
  });
});

describe('storyteller · 节奏硬规则', () => {
  it('连续 calm 后排除 calm 模板', () => {
    const s = freshGame();
    s.calmStreak = 2;
    const cands = filterCandidates(s);
    expect(cands.length).toBeGreaterThan(0);
    expect(cands.every((t) => severityOf(t.category) !== 'calm')).toBe(true);
  });

  it('上一事件是 storm 时排除 storm 模板', () => {
    const s = freshGame();
    s.lastSeverity = 'storm';
    const cands = filterCandidates(s);
    expect(cands.length).toBeGreaterThan(0);
    expect(cands.every((t) => severityOf(t.category) !== 'storm')).toBe(true);
  });

  it('同模板冷却期内不再进入候选', () => {
    const s = freshGame();
    const t = EVENT_TEMPLATES.find((x) => !x.once && !x.minRealm && !x.requiresFlag)!;
    s.templateLastTurn[t.id] = s.turn;
    expect(filterCandidates(s).some((x) => x.id === t.id)).toBe(false);
    s.turn += EVENT_COOLDOWN;
    expect(filterCandidates(s).some((x) => x.id === t.id)).toBe(true);
  });

  it('距上次事件达到保底月数时触发保底', () => {
    const s = freshGame();
    s.lastEventTurn = s.turn;
    expect(shouldGuaranteeEvent(s)).toBe(false);
    s.turn += CALM_GUARANTEE_MONTHS;
    expect(shouldGuaranteeEvent(s)).toBe(true);
  });

  it('紧张度高时 storm 权重上升、calm 权重被压制', () => {
    const s = freshGame();
    const storm = EVENT_TEMPLATES.find((t) => t.category === 'crisis')!;
    const calm = EVENT_TEMPLATES.find((t) => t.category === 'daily')!;
    s.tension = 0;
    const w0 = weightedCandidates(s);
    const storm0 = w0.find((x) => x.t.id === storm.id)?.weight ?? 0;
    const calm0 = w0.find((x) => x.t.id === calm.id)?.weight ?? 0;
    s.tension = 100;
    const w1 = weightedCandidates(s);
    const storm1 = w1.find((x) => x.t.id === storm.id)?.weight ?? 0;
    const calm1 = w1.find((x) => x.t.id === calm.id)?.weight ?? 0;
    expect(storm1).toBeGreaterThan(storm0);
    expect(calm1).toBeLessThan(calm0);
  });

  it('有到期未兑现因果时 karma 标签模板权重上升', () => {
    const s = freshGame();
    s.character.realmId = 1;
    const karmaTpl = EVENT_TEMPLATES.find((t) => t.tags?.includes('karma'))!;
    expect(karmaTpl).toBeDefined();
    s.karma = [];
    expect(hasDueKarma(s)).toBe(false);
    const w0 = weightedCandidates(s).find((x) => x.t.id === karmaTpl.id)?.weight ?? 0;
    s.karma = [{
      id: 'k1', kind: 'debt', fromId: 1, toId: 2, label: '欠丹', turnCreated: 0, dueTurn: s.turn - 1,
      resolved: false, failed: false,
    } as never];
    expect(hasDueKarma(s)).toBe(true);
    const w1 = weightedCandidates(s).find((x) => x.t.id === karmaTpl.id)?.weight ?? 0;
    expect(w1).toBeGreaterThan(w0);
  });
});

describe('storyteller · 内容约束与存档', () => {
  it('至少 30 个模板，每个模板 ≥2 个选项且 hint 齐全', () => {
    expect(EVENT_TEMPLATES.length).toBeGreaterThanOrEqual(30);
    for (const t of EVENT_TEMPLATES) {
      expect(t.options.length, t.id).toBeGreaterThanOrEqual(2);
      for (const o of t.options) {
        expect(o.hint, `${t.id}.${o.id}`).toBeTruthy();
      }
    }
  });

  it('致死模板至少保留一个不致死选项', () => {
    for (const t of EVENT_TEMPLATES) {
      const hasDeath = t.options.some((o) => o.success?.death || o.failure?.death);
      if (!hasDeath) continue;
      const safe = t.options.some((o) => !o.success?.death && !o.failure?.death);
      expect(safe, t.id).toBe(true);
    }
  });

  it('存档版本不低于 v5，v4 存档可迁移补全导演字段', () => {
    expect(SAVE_VERSION).toBeGreaterThanOrEqual(5);
    const s = freshGame();
    s.tension = 42;
    s.lastSeverity = 'storm';
    s.recentEvents = ['daily_herbs'];
    s.calmStreak = 1;
    s.lastEventTurn = 7;
    const raw = serializeSave(s);
    const back = parseSave(raw)!;
    expect(back.tension).toBe(42);
    expect(back.lastSeverity).toBe('storm');
    expect(back.recentEvents).toEqual(['daily_herbs']);
    expect(back.calmStreak).toBe(1);
    expect(back.lastEventTurn).toBe(7);

    const old = { ...s, version: 4 } as any;
    delete old.tension;
    delete old.lastSeverity;
    delete old.recentEvents;
    delete old.calmStreak;
    delete old.lastEventTurn;
    const migrated = migrateV4(old);
    expect(migrated.tension).toBe(0);
    expect(migrated.lastSeverity).toBeNull();
    expect(migrated.recentEvents).toEqual([]);
    expect(migrated.calmStreak).toBe(0);
    expect(migrated.lastEventTurn).toBe(s.turn);
  });
});

describe('endings · 结局判定', () => {
  it('至少 10 个结局且 id 唯一', () => {
    expect(ENDINGS.length).toBeGreaterThanOrEqual(10);
    expect(new Set(ENDINGS.map((e) => e.id)).size).toBe(ENDINGS.length);
    for (const e of ENDINGS) {
      expect(e.title, e.id).toBeTruthy();
      expect(e.description, e.id).toBeTruthy();
    }
  });

  it('按境界给出对应结局：凡人/炼气/筑基/结丹/元婴/化神+/飞升', () => {
    const s = freshGame();
    s.character.realmId = 0;
    expect(resolveEnding(s).id).toBe('mortal');
    s.character.realmId = 1;
    expect(resolveEnding(s).id).toBe('qi');
    s.character.realmId = 2;
    expect(resolveEnding(s).id).toBe('foundation');
    s.character.realmId = 3;
    expect(resolveEnding(s).id).toBe('core');
    s.character.realmId = 4;
    expect(resolveEnding(s).id).toBe('nascent');
    s.character.realmId = 5;
    expect(resolveEnding(s).id).toBe('grandmaster');
    s.character.realmId = 7;
    expect(resolveEnding(s).id).toBe('immortal');
    s.character.realmId = 9;
    expect(resolveEnding(s).id).toBe('ascended');
  });

  it('心魔死因优先于心魔值判定为心魔反噬', () => {
    const s = freshGame();
    s.deathReason = '心魔反噬，走火入魔';
    s.character.realmId = 3;
    expect(resolveEnding(s).id).toBe('demon');
    s.deathReason = '寿元耗尽，坐化而终';
    s.character.heartDemon = 90;
    expect(resolveEnding(s).id).toBe('slayer');
  });

  it('getEnding 按 id 取回结局，未知 id 返回 undefined', () => {
    expect(getEnding('ascended')?.title).toBe('白日飞升');
    expect(getEnding('nope')).toBeUndefined();
    expect(getEnding(null)).toBeUndefined();
  });
});
