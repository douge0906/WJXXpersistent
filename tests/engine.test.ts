import { describe, it, expect } from 'vitest';
import {
  makeDraft,
  startGame,
  doAction,
  endMonth,
  retreat,
  resolveEventOption,
  attemptBreakthrough,
  reincarnate,
  cultivationRate,
  breakthroughChance,
  canBreakthrough,
} from '../src/core/engine';
import { getRealm, ENERGY_MAX, ENERGY_PER_MONTH, MONTHS_PER_YEAR, SAVE_VERSION } from '../src/core/constants';
import { EVENT_TEMPLATES, getTemplate } from '../src/content/events';
import { serializeSave, parseSave, migrateV1 } from '../src/core/save';

function freshGame(seed = 12345) {
  const { draft, counter } = makeDraft(seed, 0);
  return startGame(seed, counter, draft);
}

describe('character', () => {
  it('生成草稿确定性且字段合理', () => {
    const a = makeDraft(99, 0);
    const b = makeDraft(99, 0);
    expect(a.draft.name).toBe(b.draft.name);
    expect(a.draft.name.length).toBeGreaterThanOrEqual(2);
    expect(a.draft.attributes.comprehension).toBeGreaterThanOrEqual(1);
    expect(a.draft.spiritRoot.speed).toBeGreaterThan(0);
  });
});

describe('engine · 月历与精力', () => {
  it('开局状态完整（16 岁、凡人、第 1 月、满精力）', () => {
    const s = freshGame();
    expect(s.phase).toBe('playing');
    expect(s.character.age).toBe(16);
    expect(s.character.realmId).toBe(0);
    expect(s.character.lifespan).toBe(80);
    expect(s.month).toBe(1);
    expect(s.energy).toBe(ENERGY_PER_MONTH);
  });

  it('修炼耗 1 精力并增加修为；精力耗尽自动过月', () => {
    const s = freshGame();
    const s1 = doAction(s, 'cultivate');
    expect(s1.energy).toBe(2);
    expect(s1.character.cultivation).toBeGreaterThan(0);
    expect(s1.character.age).toBe(16);
    const s2 = doAction(s1, 'cultivate');
    expect(s2.energy).toBe(1);
    const s3 = doAction(s2, 'cultivate');
    // 第 3 次耗尽精力 → 自动进入下一月，并回复 3 点
    expect(s3.month).toBe(2);
    expect(s3.energy).toBe(ENERGY_PER_MONTH);
    expect(s3.character.age).toBe(16);
  });

  it('连续 12 个月后年龄 +1', () => {
    let s = freshGame();
    for (let i = 0; i < MONTHS_PER_YEAR; i++) s = endMonth(s);
    expect(s.month).toBe(1);
    expect(s.character.age).toBe(17);
  });

  it('精力未用完可结转，上限 5', () => {
    let s = freshGame();
    s = endMonth(s); // 3+3=6 → 5
    expect(s.energy).toBe(ENERGY_MAX);
    s = endMonth(s);
    expect(s.energy).toBe(ENERGY_MAX);
  });

  it('精力不足时行动无效', () => {
    const s = freshGame();
    s.energy = 0;
    const s2 = doAction(s, 'cultivate');
    expect(s2.character.cultivation).toBe(s.character.cultivation);
  });

  it('静养恢复心境、心魔', () => {
    const s = freshGame();
    s.character.heartDemon = 20;
    s.character.attributes.mood = 40;
    const s2 = doAction(s, 'rest');
    expect(s2.character.heartDemon).toBe(17);
    expect(s2.character.attributes.mood).toBe(43);
    expect(s2.energy).toBe(2);
  });

  it('游历可能触发事件进入 event 阶段', () => {
    let s = freshGame(777);
    let triggered = false;
    for (let i = 0; i < 40 && !s.dead; i++) {
      s = doAction(s, 'wander');
      if (s.phase === 'event') {
        triggered = true;
        expect(s.pendingEvent).not.toBeNull();
        break;
      }
      if (s.energy <= 0) s = endMonth(s);
    }
    expect(triggered).toBe(true);
  });

  it('事件选项结算后回到 playing 并记录掷骰', () => {
    let s = freshGame(777);
    for (let i = 0; i < 60 && s.phase !== 'event'; i++) {
      s = doAction(s, 'wander');
      if (s.energy <= 0 && s.phase !== 'event') s = endMonth(s);
    }
    expect(s.phase).toBe('event');
    const tpl = getTemplate(s.pendingEvent!.templateId)!;
    const opt = tpl.options.find((o) => !o.requires) ?? tpl.options[0];
    const s2 = resolveEventOption(s, opt.id);
    expect(s2.phase).toBe('playing');
    expect(s2.pendingEvent).toBeNull();
    expect(s2.stats.eventsResolved).toBe(1);
    if (opt.check) expect(s2.lastRoll).not.toBeNull();
  });

  it('修为满后可突破并提升境界与寿元', () => {
    const s = freshGame();
    s.character.cultivation = getRealm(0).cultivationNeeded;
    expect(canBreakthrough(s)).toBe(true);
    expect(breakthroughChance(s)).toBeGreaterThan(0.5);
    let ok = false;
    for (let seed = 1; seed < 40 && !ok; seed++) {
      const g = freshGame(seed);
      g.character.cultivation = getRealm(0).cultivationNeeded;
      g.character.spiritRoot.breakthroughBonus = 50;
      const g2 = attemptBreakthrough(g);
      if (g2.character.realmId === 1) {
        ok = true;
        expect(g2.character.lifespan).toBe(getRealm(1).lifespan);
        expect(g2.breakthroughFlash).not.toBeNull();
        expect(g2.energy).toBe(2);
      }
    }
    expect(ok).toBe(true);
  });

  it('寿元耗尽后死亡并进入 dead 阶段', () => {
    let g = freshGame();
    g.character.age = 80;
    for (let i = 0; i < MONTHS_PER_YEAR && !g.dead; i++) g = endMonth(g);
    expect(g.character.age).toBe(81);
    expect(g.dead).toBe(true);
    expect(g.phase).toBe('dead');
    expect(g.deathReason).toContain('寿元');
    expect(g.legacyPoints).toBeGreaterThanOrEqual(0);
  });

  it('心魔满 100 死亡', () => {
    const s = freshGame();
    s.character.heartDemon = 100;
    const s2 = doAction(s, 'cultivate');
    expect(s2.dead).toBe(true);
  });

  it('闭关 1 年按 85% 效率增长修为并消耗寿元', () => {
    const s = freshGame();
    s.character.realmId = 1;
    s.character.lifespan = 120;
    const s2 = retreat(s, 1);
    expect(s2.character.age).toBe(17);
    expect(s2.character.cultivation).toBeGreaterThan(0);
    expect(s2.retreatYears).toBe(1);
    expect(s2.energy).toBe(ENERGY_MAX);
  });

  it('闭关在修为满时提前出关', () => {
    const s = freshGame();
    const s2 = retreat(s, 10);
    expect(s2.character.age).toBeLessThan(26);
    expect(s2.character.cultivation).toBe(getRealm(0).cultivationNeeded);
  });

  it('轮回保留传承点并开启新一世', () => {
    const s = freshGame();
    s.character.age = 81;
    s.energy = 1;
    let dead = doAction(s, 'cultivate');
    if (!dead.dead) dead = endMonth(dead);
    expect(dead.dead).toBe(true);
    const next = reincarnate(dead);
    expect(next.dead).toBe(false);
    expect(next.character.age).toBe(16);
    expect(next.phase).toBe('playing');
  });

  it('存档序列化往返一致', () => {
    const s = freshGame();
    const raw = serializeSave(s);
    const back = parseSave(raw);
    expect(back).not.toBeNull();
    expect(back!.character.name).toBe(s.character.name);
    expect(back!.seed).toBe(s.seed);
    expect(back!.month).toBe(s.month);
    expect(back!.energy).toBe(s.energy);
  });

  it('v1 存档迁移为 v2', () => {
    const legacy = {
      version: 1,
      seed: 42,
      rngCounter: 3,
      phase: 'playing',
      character: {
        name: '旧人', origin: '耕读农家', age: 18, realmId: 0, stage: 1, cultivation: 50,
        attributes: { comprehension: 50, physique: 50, luck: 50, mood: 50 },
        spiritRoot: { name: '四灵根', grade: 5, speed: 1.05, breakthroughBonus: 2 },
        lifespan: 80, spiritStones: 10, heartDemon: 0, karma: 0, hp: 100, maxHp: 100,
        techniques: [], treasures: [], spiritBeast: null, sectId: null, sectContribution: 0, sectRank: 0, flags: {},
      },
      year: 2, pendingEvent: null, usedTemplates: [], templateLastTurn: {}, turn: 2,
      lastRoll: null, lastResolution: null, breakthroughFlash: null, logs: [], dead: false, deathReason: '',
      stats: { eventsResolved: 0, breakthroughs: 0, combats: 0, tribulations: 0 }, legacyPoints: 0, endingId: null,
    };
    const migrated = migrateV1(legacy);
    expect(migrated.version).toBe(SAVE_VERSION);
    expect(migrated.month).toBe(1);
    expect(migrated.energy).toBe(ENERGY_PER_MONTH);
    expect(migrated.character.age).toBe(18);
    expect(migrated.character.cultivation).toBeLessThan(getRealm(0).cultivationNeeded);
  });

  it('事件池模板结构合法', () => {
    expect(EVENT_TEMPLATES.length).toBeGreaterThanOrEqual(10);
    for (const t of EVENT_TEMPLATES) {
      expect(t.options.length).toBeGreaterThanOrEqual(2);
      for (const o of t.options) {
        expect(o.label.length).toBeGreaterThan(0);
        if (o.check) {
          expect(o.check.dc).toBeGreaterThan(0);
          expect(o.success).toBeDefined();
          expect(o.failure).toBeDefined();
        }
      }
    }
  });

  it('同事件冷却生效', () => {
    const s = freshGame(2024);
    s.turn = 10;
    s.templateLastTurn['daily_herbs'] = 10;
    let g = s;
    let hit = false;
    for (let i = 0; i < 60; i++) {
      g = doAction(g, 'wander');
      if (g.phase === 'event') {
        hit = true;
        expect(g.pendingEvent!.templateId).not.toBe('daily_herbs');
        break;
      }
      if (g.energy <= 0) g = endMonth(g);
    }
    expect(hit).toBe(true);
  });

  it('cultivationRate 随属性变化', () => {
    const s = freshGame();
    const r1 = cultivationRate(s);
    s.character.attributes.comprehension = 100;
    const r2 = cultivationRate(s);
    expect(r2).toBeGreaterThan(r1);
  });
});
