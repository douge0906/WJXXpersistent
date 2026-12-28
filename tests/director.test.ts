import { describe, it, expect } from 'vitest';
import {
  FENCE_CONSTANTS,
  openForeshadow,
  settleForeshadow,
  tickForeshadow,
  getForeshadows,
  isBreatheWindow,
  directorCandidates,
  directorPickCandidates,
  planBeat,
  chainSummaryForDirector,
  hasEscapeOption,
  hasActiveForeshadowFor,
  type ForeshadowThread,
} from '../src/core/director';
import { weightedCandidates, severityOf } from '../src/core/storyteller';
import { EVENT_TEMPLATES, getTemplate } from '../src/content/events';
import { PAYOFF_TARGETS } from '../src/content/foreshadow-hints';
import { makeDraft, startGame, resolveEventOption, advanceMonth } from '../src/core/engine';

function freshGame(seed = 2026) {
  const { draft, counter } = makeDraft(seed, 0);
  return startGame(seed, counter, draft);
}

function enterEvent(s: ReturnType<typeof freshGame>, templateId: string) {
  s.phase = 'event';
  s.pendingEvent = { templateId, year: s.year, month: s.month };
  return s;
}

describe('director · 硬约束', () => {
  it('常量化：冷却≥6 月、连 calm 上限 2、伏笔加权 ×3、并发上限 6', () => {
    expect(FENCE_CONSTANTS.TEMPLATE_COOLDOWN).toBeGreaterThanOrEqual(6);
    expect(FENCE_CONSTANTS.CALM_STREAK_LIMIT).toBe(2);
    expect(FENCE_CONSTANTS.PAYOFF_WEIGHT_MULT).toBe(3);
    expect(FENCE_CONSTANTS.MAX_FORESHADOWS).toBe(6);
    expect(FENCE_CONSTANTS.FORESHADOW_LIFE_MONTHS).toBeGreaterThan(0);
  });

  it('连续 calm ≥2 后导演候选中排除 calm', () => {
    const s = freshGame();
    s.calmStreak = 2;
    s.lastSeverity = 'calm';
    s.lastEventTurn = s.turn;
    s.tension = 20;
    const cands = directorCandidates(s);
    expect(cands.length).toBeGreaterThan(0);
    expect(cands.every((c) => severityOf(c.template.category) !== 'calm')).toBe(true);
    expect(planBeat(s).tone).toBe('stir');
    expect(planBeat(s).forced).toBeTruthy();
  });

  it('storm 后 3 月内进入 breathe 窗口并排除 storm', () => {
    const s = freshGame();
    s.lastSeverity = 'storm';
    s.lastEventTurn = s.turn;
    s.tension = 60;
    expect(isBreatheWindow(s)).toBe(true);
    const cands = directorCandidates(s);
    expect(cands.length).toBeGreaterThan(0);
    expect(cands.every((c) => severityOf(c.template.category) !== 'storm')).toBe(true);
    expect(planBeat(s).tone).toBe('breathe');
    // 超过 3 月窗口后恢复
    s.lastEventTurn = s.turn - 4;
    expect(isBreatheWindow(s)).toBe(false);
  });

  it('同一模板冷却 ≥6 月：近期抽过的模板不再出现在候选', () => {
    const s = freshGame();
    const tpl = EVENT_TEMPLATES.find((t) => !t.once && t.category === 'daily')!;
    s.templateLastTurn[tpl.id] = s.turn - 2;
    const ids = directorCandidates(s).map((c) => c.template.id);
    expect(ids).not.toContain(tpl.id);
    s.templateLastTurn[tpl.id] = s.turn - 7;
    expect(directorCandidates(s).map((c) => c.template.id)).toContain(tpl.id);
  });

  it('致死事件必有逃生选项（安全阀）', () => {
    const lethal = EVENT_TEMPLATES.filter((t) => t.options.some((o) => o.success?.death || o.failure?.death));
    for (const t of lethal) {
      expect(hasEscapeOption(t), t.id).toBe(true);
    }
  });
});

describe('director · 伏笔闭环', () => {
  it('openForeshadow 埋下伏笔后，payoff 模板权重 ×3；到期窗内 ≥ ×3', () => {
    const s = freshGame();
    // 让链章节激活：adv_ruins → chain_tomb_1
    const source = 'adv_ruins';
    expect(PAYOFF_TARGETS[source]).toBe('chain_tomb_1');
    const thread = openForeshadow(s, source, s.turn);
    expect(thread).not.toBeNull();
    expect(thread!.payoffTemplateId).toBe('chain_tomb_1');
    expect(getForeshadows(s).length).toBe(1);
    expect(hasActiveForeshadowFor(s, 'chain_tomb_1')).toBe(true);

    const base = weightedCandidates(s);
    const baseWeight = base.find((it) => it.t.id === 'chain_tomb_1')?.weight ?? 0;
    expect(baseWeight).toBeGreaterThan(0);
    const dir = directorCandidates(s);
    const dirWeight = dir.find((c) => c.template.id === 'chain_tomb_1')?.weight ?? 0;
    expect(dirWeight).toBeGreaterThanOrEqual(baseWeight * FENCE_CONSTANTS.PAYOFF_WEIGHT_MULT - 1e-6);

    // 到期窗内（dist ≤ FORESHADOW_DUE_WINDOW）再 ×1.2
    s.turn = thread!.dueTurn - 1;
    const near = directorCandidates(s).find((c) => c.template.id === 'chain_tomb_1')!;
    expect(near.weight).toBeGreaterThan(dirWeight);
    expect(near.reason).toContain('伏笔');
  });

  it('同一 payoff 不重复开伏笔；并发上限 6', () => {
    const s = freshGame();
    expect(openForeshadow(s, 'adv_ruins', 1)).not.toBeNull();
    expect(openForeshadow(s, 'adv_ruins', 2)).toBeNull();
    // 造 6 条占位，再开新的一条应失败
    const threads: ForeshadowThread[] = [];
    for (let i = 0; i < FENCE_CONSTANTS.MAX_FORESHADOWS; i++) {
      threads.push({
        id: `x-${i}`, sourceTemplateId: 'adv_ruins', payoffTemplateId: `fake_${i}`, hint: 'h', openedTurn: 1, dueTurn: 11,
      });
    }
    s.foreshadows = threads;
    expect(openForeshadow(s, 'adv_merchant', 3)).toBeNull();
  });

  it('结算后标记 resolved，不再对同一模板加权；正常事件结算链路自动埋/收伏笔', () => {
    const s = freshGame();
    openForeshadow(s, 'adv_ruins', s.turn);
    const settled = settleForeshadow(s, 'chain_tomb_1', s.turn + 5);
    expect(settled).not.toBeNull();
    expect(settled!.hint.length).toBeGreaterThan(0);
    expect(getForeshadows(s)[0].outcome).toBe('resolved');
    expect(getForeshadows(s)[0].resolvedTurn).toBe(s.turn + 5);
    // 再次结算幂等
    expect(settleForeshadow(s, 'chain_tomb_1', s.turn + 6)).toBeNull();
    // 已 resolved 的伏笔不再触发加权
    const w = directorCandidates(s).find((c) => c.template.id === 'chain_tomb_1');
    if (w) expect(w.fromForeshadow).toBeFalsy();

    // 引擎链路：解决 adv_ruins 事件后自动开伏笔，解决 chain_tomb_1 后自动兑现
    const s2 = freshGame(777);
    enterEvent(s2, 'adv_ruins');
    const opt = getTemplate('adv_ruins')!.options[0];
    const after = resolveEventOption(s2, opt.id);
    expect(getForeshadows(after).some((f) => f.payoffTemplateId === 'chain_tomb_1')).toBe(true);
    enterEvent(after, 'chain_tomb_1');
    const after2 = resolveEventOption(after, getTemplate('chain_tomb_1')!.options[0].id);
    expect(getForeshadows(after2).some((f) => f.payoffTemplateId === 'chain_tomb_1' && f.outcome === 'resolved')).toBe(true);
    expect(after2.lastResolution?.lines.some((l) => l.length > 0)).toBe(true);
  });

  it('过期伏笔：宽限期后 tickForeshadow 标记 expired，不再加权', () => {
    const s = freshGame();
    const t = openForeshadow(s, 'adv_ruins', s.turn)!;
    s.turn = t.dueTurn + FENCE_CONSTANTS.FORESHADOW_DUE_WINDOW + 4;
    tickForeshadow(s);
    expect(getForeshadows(s)[0].outcome).toBe('expired');
    expect(hasActiveForeshadowFor(s, 'chain_tomb_1')).toBe(false);
    const w = directorCandidates(s).find((c) => c.template.id === 'chain_tomb_1');
    if (w) expect(w.fromForeshadow).toBeFalsy();
  });
});

describe('director · 计划与摘要', () => {
  it('planBeat 返回激活伏笔提示与到期标记', () => {
    const s = freshGame();
    const t = openForeshadow(s, 'adv_ruins', s.turn)!;
    const beat = planBeat(s);
    expect(beat.foreshadowHints).toContain(t.hint);
    expect(beat.turn).toBe(s.turn);
    s.turn = t.dueTurn;
    const beat2 = planBeat(s);
    expect(beat2.duePayoffs).toContain('chain_tomb_1');
  });

  it('chainSummaryForDirector 反映三条链进度', () => {
    const s = freshGame();
    const sum = chainSummaryForDirector(s.character.flags);
    expect(sum.length).toBeGreaterThanOrEqual(3);
    for (const c of sum) {
      expect(c.total).toBeGreaterThanOrEqual(3);
      expect(c.chapterIndex).toBeGreaterThanOrEqual(0);
    }
  });

  it('directorPickCandidates 与 weightedCandidates 同结构且不空', () => {
    const s = freshGame();
    const a = directorPickCandidates(s);
    expect(a.length).toBeGreaterThan(0);
    expect(typeof a[0].weight).toBe('number');
    expect(a[0].t.id).toBeTruthy();
  });

  it('tickForeshadow 通过 advanceMonth 自动推进', () => {
    const s = freshGame();
    const t = openForeshadow(s, 'adv_ruins', s.turn)!;
    s.turn = t.dueTurn + FENCE_CONSTANTS.FORESHADOW_DUE_WINDOW + 5;
    advanceMonth(s);
    expect(getForeshadows(s)[0].outcome).toBe('expired');
  });
});
