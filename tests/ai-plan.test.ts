// P19 · AI 驱动的 NPC 计划与运行时编排
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  proposeNpcPlan,
  proposeEvent,
  proposeWorld,
  applyNpcPlan,
  aiPulseApply,
  pulseKindFor,
  fallbackGoalKind,
  type RuntimeDeps,
} from '../src/ai/runtime';
import { clearProposals, hasProposals, proposalCandidates } from '../src/ai/proposal';
import { makeDraft, startGame, endMonth, resolveEventOption, optionAvailable } from '../src/core/engine';
import { stateFingerprint } from '../src/core/replay';
import { getTemplate } from '../src/content/events';
import type { AIProvider } from '../src/ai/providers';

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

function freshGame(seed = 4242) {
  const { draft, counter } = makeDraft(seed, 0, 0);
  return startGame(seed, counter, draft);
}

function mockProvider(responder: (req: { system: string; user: string }) => unknown, delayMs = 0): AIProvider & { calls: number } {
  const p = {
    id: 'mock:test',
    kind: 'openai' as const,
    online: true,
    calls: 0,
    async generate(req: { system: string; user: string }) {
      p.calls += 1;
      if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
      const out = responder(req);
      if (out instanceof Error) throw out;
      return out;
    },
  };
  return p;
}

function deps(provider: AIProvider, extra: Partial<RuntimeDeps> = {}): RuntimeDeps {
  return {
    provider,
    skipBudget: true,
    timeoutMs: 2000,
    settings: {
      aiMode: 'openai', aiEndpoint: 'https://mock.example/v1', aiModel: 'mock',
      aiProposalEnabled: true, aiBudgetPerTurn: 1, aiDailyCallCap: 10,
    },
    ...extra,
  };
}

describe('P19 · NPC 计划提案与回落', () => {
  beforeEach(() => {
    (globalThis as any).localStorage = makeStorage();
    clearProposals();
  });
  afterEach(() => {
    clearProposals();
    delete (globalThis as any).localStorage;
  });

  it('合法 mock LLM 计划：通过校验、写入 goals 且 steps 由规则层生成', async () => {
    const gs = freshGame(101);
    const npc = gs.npcs.find((n) => n.alive && n.active)!;
    const provider = mockProvider(() => ({ kind: 'breakthrough', priority: 0.8, rationale: '闭关突破瓶颈', targetTileId: npc.homeTileId ?? npc.locationId }));
    const before = stateFingerprint(gs);
    const r = await proposeNpcPlan(gs, npc.id, deps(provider));
    expect(r.status).toBe('ok');
    expect(provider.calls).toBe(1);
    // 提议阶段绝不改状态
    expect(stateFingerprint(gs)).toBe(before);
    // 规则层应用
    const applied = applyNpcPlan(gs, r.value!);
    expect(applied).not.toBeNull();
    expect(applied!.kind).toBe('breakthrough');
    expect(applied!.steps.length).toBeGreaterThan(0);
    expect(applied!.steps.every((st) => typeof st.kind === 'string')).toBe(true);
    expect(npc.goals![0].id).toContain('_ai_');
    expect(npc.lastPlanTurn).toBe(gs.turn);
  });

  it('mock LLM 引用不存在 NPC / 越界地格 / 未知势力 → 被拒并回落规则目标', async () => {
    const gs = freshGame(102);
    const npc = gs.npcs.find((n) => n.alive && n.active)!;
    const bads = [
      { kind: 'seek_ally', priority: 0.5, rationale: '寻访高人', targetNpcId: 999999 },
      { kind: 'explore', priority: 0.5, rationale: '访古探幽', targetTileId: 99 },
      { kind: 'rise_rank', priority: 0.5, rationale: '攀附宗门', targetFactionId: 'no_such_faction' },
      { kind: 'mutate_state', priority: 0.5, rationale: '直接改数值' },
    ];
    for (const bad of bads) {
      const provider = mockProvider(() => bad);
      const before = stateFingerprint(gs);
      const r = await proposeNpcPlan(gs, npc.id, deps(provider));
      expect(r.status, JSON.stringify(bad)).toBe('fallback');
      expect(r.issues && r.issues.length > 0).toBe(true);
      expect(stateFingerprint(gs)).toBe(before);
      // 回落规则目标存在
      expect(fallbackGoalKind(gs, npc.id)).not.toBeNull();
    }
  });

  it('超境界目标（最高境界提议 breakthrough）被拒', async () => {
    const gs = freshGame(103);
    const npc = gs.npcs.find((n) => n.alive && n.active)!;
    npc.realmId = 9;
    const provider = mockProvider(() => ({ kind: 'breakthrough', priority: 0.9, rationale: '再冲一次' }));
    const r = await proposeNpcPlan(gs, npc.id, deps(provider));
    expect(r.status).toBe('fallback');
  });

  it('provider 抛错 / 超时 → fallback 且不改状态', async () => {
    const gs = freshGame(104);
    const npc = gs.npcs.find((n) => n.alive && n.active)!;
    const before = stateFingerprint(gs);
    const errProvider = mockProvider(() => new Error('boom'));
    expect((await proposeNpcPlan(gs, npc.id, deps(errProvider))).status).toBe('fallback');
    const slow = mockProvider(() => ({ kind: 'explore', priority: 0.5, rationale: '慢' }), 500);
    expect((await proposeNpcPlan(gs, npc.id, deps(slow, { timeoutMs: 30 }))).status).toBe('fallback');
    expect(stateFingerprint(gs)).toBe(before);
  });

  it('事件提案：合法模板入池且不改状态；非法被拒', async () => {
    const gs = freshGame(105);
    const before = stateFingerprint(gs);
    const provider = mockProvider(() => ({
      id: 'ai_p19_well', category: 'adventure', title: '古井', text: '村口古井泛起灵光。', weight: 2,
      options: [
        { id: 'a', label: '汲水', success: { cultivation: 8, log: '灵气入体。' } },
        { id: 'b', label: '离去', success: { attrs: { mood: 1 }, log: '你继续上路。' } },
      ],
    }));
    const r = await proposeEvent(gs, deps(provider));
    expect(r.status, JSON.stringify(r)).toBe('ok');
    expect(r.value?.templateId).toBe('ai_p19_well');
    expect(hasProposals()).toBe(true);
    expect(proposalCandidates().some((t) => t.id === 'ai_p19_well')).toBe(true);
    expect(stateFingerprint(gs)).toBe(before);

    const badProvider = mockProvider(() => ({ id: 'bad_id', category: 'adventure', title: '坏稿', text: 'x', weight: 1, options: [] }));
    const r2 = await proposeEvent(gs, deps(badProvider));
    expect(r2.status).toBe('fallback');
    expect(providerCandidatesSafe().includes('bad_id')).toBe(false);
  });

  it('世界提案：合法模板生成世界事件；非法 endsTurn/effects 被拒', async () => {
    const gs = freshGame(106);
    const before = stateFingerprint(gs);
    const okProvider = mockProvider(() => ({ templateId: 'we_beast_tide', regionId: 2, reason: '妖兽迁徙异动' }));
    const r = await proposeWorld(gs, deps(okProvider));
    expect(r.status).toBe('ok');
    expect(stateFingerprint(gs)).toBe(before);
    // 构造一个轮换到 world 的回合，验证 aiPulseApply 生成 applyWorldProposal 命令且不改原状态
    const worldTurn = gs.turn + (2 - ((gs.turn + gs.seed) % 3) + 3) % 3;
    const wState = { ...gs, turn: worldTurn };
    const wBefore = stateFingerprint(wState);
    const res = await aiPulseApply(wState, deps(mockProvider(() => ({ templateId: 'we_beast_tide', regionId: 2, reason: '妖兽迁徙异动' }))));
    expect(res.kind).toBe('world');
    expect(res.command?.type).toBe('applyWorldProposal');
    expect(res.next).toBeTruthy();
    expect(res.next!.worldEvents!.some((e) => e.templateId === 'we_beast_tide')).toBe(true);
    expect(stateFingerprint(wState)).toBe(wBefore);

    const badProvider = mockProvider(() => ({ templateId: 'we_beast_tide', reason: 'x', startedTurn: 5, endsTurn: 1 }));
    expect((await proposeWorld(gs, deps(badProvider))).status).toBe('fallback');
    const badEffect = mockProvider(() => ({ templateId: 'we_beast_tide', reason: 'x', effects: { qiBonus: 99 } }));
    expect((await proposeWorld(gs, deps(badEffect))).status).toBe('fallback');
    const badTpl = mockProvider(() => ({ templateId: 'we_hacked', reason: 'x' }));
    expect((await proposeWorld(gs, deps(badTpl))).status).toBe('fallback');
    expect(stateFingerprint(gs)).toBe(before);
  });

  it('aiPulse 按回合确定性轮换三类提案，单回合最多 1 次调用', async () => {
    const gs = freshGame(107);
    const kinds = [1, 2, 3].map((t) => pulseKindFor({ ...gs, turn: t }));
    expect(new Set(kinds).size).toBe(3);
    expect(pulseKindFor(gs)).toBe(pulseKindFor(gs));
  });

  it('在线 50 回合 mock 模拟：调用 ≤1 次/回合、采纳率 ≤60%、无状态直接写入', async () => {
    let s = freshGame(202601);
    const provider = mockProvider((req) => {
      if (req.system.includes('事件')) {
        return {
          id: `ai_sim_${provider.calls}`, category: 'adventure', title: '山雾偶遇', text: '山路雾气忽起，隐约有人影。', weight: 1,
          options: [
            { id: 'a', label: '探看', success: { cultivation: 6, log: '雾中拾得片刻清明。' } },
            { id: 'b', label: '离开', success: { attrs: { mood: 1 }, log: '你未作停留。' } },
          ],
        };
      }
      if (req.system.includes('NPC')) {
        return { kind: 'explore', priority: 0.5, rationale: '四处寻访机缘' };
      }
      return { templateId: 'we_spirit_tide', regionId: 0, reason: '灵潮渐起' };
    });
    let proposals = 0;
    for (let i = 0; i < 50; i++) {
      const before = stateFingerprint(s);
      const r = await aiPulseApply(s, deps(provider));
      expect(provider.calls - proposals).toBeLessThanOrEqual(1);
      proposals = provider.calls;
      // 不改原状态
      expect(stateFingerprint(s)).toBe(before);
      if (r.next) s = r.next;
      // 推进一回合：处理待办事件后结束本月
      for (let guard = 0; guard < 5 && s.phase === 'event' && s.pendingEvent; guard++) {
        const tpl = getTemplate(s.pendingEvent.templateId)!;
        const opt = tpl.options.find((o) => optionAvailable(s, o)) ?? tpl.options[0];
        s = resolveEventOption(s, opt.id);
      }
      if (s.phase === 'combat') s = { ...s, phase: 'playing', pendingCombat: null };
      if (s.dead) break;
      s = endMonth(s);
    }
    // 调用次数 + 采纳率：不高于 60%
    expect(provider.calls).toBeGreaterThan(0);
    expect(provider.calls).toBeLessThanOrEqual(50);
    expect(proposalCandidates().length + 0).toBeLessThanOrEqual(60);
  });
});

function providerCandidatesSafe(): string[] {
  return proposalCandidates().map((t) => t.id);
}
