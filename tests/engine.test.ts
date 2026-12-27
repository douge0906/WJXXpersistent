import { describe, it, expect } from 'vitest';
import {
  makeDraft,
  startGame,
  doAction,
  resolveEventOption,
  attemptBreakthrough,
  reincarnate,
  cultivationRate,
  breakthroughChance,
  canBreakthrough,
} from '../src/core/engine';
import { getRealm } from '../src/core/constants';
import { EVENT_TEMPLATES, getTemplate } from '../src/content/events';
import { serializeSave, parseSave } from '../src/core/save';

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

describe('engine', () => {
  it('开局状态完整', () => {
    const s = freshGame();
    expect(s.phase).toBe('playing');
    expect(s.character.age).toBe(16);
    expect(s.character.realmId).toBe(0);
    expect(s.character.lifespan).toBe(80);
  });

  it('闭关增加修为并消耗一年', () => {
    const s = freshGame();
    const s2 = doAction(s, 'cultivate');
    expect(s2.character.age).toBe(17);
    expect(s2.character.cultivation).toBeGreaterThan(0);
  });

  it('静养恢复心境、心魔', () => {
    const s = freshGame();
    s.character.heartDemon = 20;
    s.character.attributes.mood = 40;
    const s2 = doAction(s, 'rest');
    expect(s2.character.heartDemon).toBe(17);
    expect(s2.character.attributes.mood).toBe(43);
  });

  it('游历可能触发事件进入 event 阶段', () => {
    let s = freshGame(777);
    let triggered = false;
    for (let i = 0; i < 30 && !s.dead; i++) {
      s = doAction(s, 'wander');
      if (s.phase === 'event') {
        triggered = true;
        expect(s.pendingEvent).not.toBeNull();
        break;
      }
    }
    expect(triggered).toBe(true);
  });

  it('事件选项结算后回到 playing 并记录掷骰', () => {
    let s = freshGame(777);
    for (let i = 0; i < 30 && s.phase !== 'event'; i++) s = doAction(s, 'wander');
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
    s.character.cultivation = 100;
    expect(canBreakthrough(s)).toBe(true);
    expect(breakthroughChance(s)).toBeGreaterThan(0.5);
    let ok = false;
    for (let seed = 1; seed < 40 && !ok; seed++) {
      const g = freshGame(seed);
      g.character.cultivation = 100;
      g.character.spiritRoot.breakthroughBonus = 50;
      const g2 = attemptBreakthrough(g);
      if (g2.character.realmId === 1) {
        ok = true;
        expect(g2.character.lifespan).toBe(getRealm(1).lifespan);
        expect(g2.breakthroughFlash).not.toBeNull();
      }
    }
    expect(ok).toBe(true);
  });

  it('寿元耗尽后死亡并进入 dead 阶段', () => {
    const s = freshGame();
    s.character.age = 80;
    const s2 = doAction(s, 'cultivate');
    expect(s2.character.age).toBe(81);
    expect(s2.dead).toBe(true);
    expect(s2.phase).toBe('dead');
    expect(s2.deathReason).toContain('寿元');
    expect(s2.legacyPoints).toBeGreaterThanOrEqual(0);
  });

  it('心魔满 100 死亡', () => {
    const s = freshGame();
    s.character.heartDemon = 100;
    s.character.age = 50;
    const s2 = doAction(s, 'rest');
    // rest 先减心魔再检查，所以不会死；用 cultivate 检查
    const s3 = freshGame();
    s3.character.heartDemon = 100;
    const s4 = doAction(s3, 'cultivate');
    expect(s4.dead).toBe(true);
    expect(s2.dead).toBe(false);
  });

  it('轮回保留传承点并开启新一世', () => {
    const s = freshGame();
    s.character.age = 81;
    const dead = doAction(s, 'cultivate');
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
    // 事件池仍然可用（有其它模板）
    const s2 = doAction(s, 'wander');
    if (s2.phase === 'event') {
      expect(s2.pendingEvent!.templateId).not.toBe('daily_herbs');
    }
  });

  it('cultivationRate 随属性变化', () => {
    const s = freshGame();
    const r1 = cultivationRate(s);
    s.character.attributes.comprehension = 100;
    const r2 = cultivationRate(s);
    expect(r2).toBeGreaterThan(r1);
  });
});
