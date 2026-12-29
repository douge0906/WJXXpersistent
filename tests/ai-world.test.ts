// P19 · AI 提案池持久化、回放一致性与预算闸门
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  appendCommand,
  checkpointLedger,
  createLedger,
  replayLedger,
  stateFingerprint,
  applyReplayCommand,
  normalizeLedger,
} from '../src/core/replay';
import {
  clearProposals,
  hasProposals,
  hydrateProposals,
  loadProposalsFromStorage,
  proposalCandidates,
  registerProposal,
  PROPOSAL_STORAGE_KEY,
} from '../src/ai/proposal';
import { proposeEvent } from '../src/ai/runtime';
import { makeDraft, startGame, doAction, endMonth, resolveEventOption, optionAvailable, autoCombat } from '../src/core/engine';
import { defaultMeta } from '../src/core/meta';
import { getTemplate } from '../src/content/events';
import { checkBudget, resetBudget, recordBudgetCall } from '../src/ai/budget';
import type { AIProvider } from '../src/ai/providers';
import type { GameState } from '../src/core/types';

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

const legalProposal = {
  id: 'ai_replay_spring',
  category: 'adventure',
  title: '山泉偶遇',
  text: '山路旁有一眼清泉，水面浮着淡淡灵光，似有前人留下的痕迹。',
  weight: 2,
  minRealm: 0,
  tags: ['ai'],
  options: [
    { id: 'drink', label: '掬水而饮', check: { attr: 'physique', dc: 45 }, success: { cultivation: 12, log: '泉水入喉，一股暖流游走四肢。' }, failure: { hp: -3, log: '泉水冰凉刺骨，你打了个寒颤。' } },
    { id: 'leave', label: '取水离去', success: { spiritStones: 3, log: '你在泉边拾到一枚散落灵石。' } },
  ],
};

function freshGameWithLedger(seed: number) {
  const { draft, counter } = makeDraft(seed, 0, 0);
  const meta = defaultMeta();
  const state = startGame(seed, counter, draft, meta);
  const ledger = createLedger(seed, counter, draft, meta, state);
  return { state, ledger };
}

function mockProvider(responder: (req: { system: string; user: string }) => unknown): AIProvider & { calls: number } {
  const p = {
    id: 'mock:test', kind: 'openai' as const, online: true, calls: 0,
    async generate(req: { system: string; user: string }) {
      p.calls += 1;
      return responder(req);
    },
  };
  return p;
}

describe('P19 · 提案池持久化与回放', () => {
  beforeEach(() => {
    (globalThis as any).localStorage = makeStorage();
    clearProposals();
    resetBudget(0);
  });
  afterEach(() => {
    clearProposals();
    delete (globalThis as any).localStorage;
  });

  it('提案登记后写入存储，清空后可重新载入并保持来源 meta', () => {
    registerProposal(legalProposal, { source: 'ai', createdTurn: 7 });
    const raw = (globalThis as any).localStorage.getItem(PROPOSAL_STORAGE_KEY);
    expect(raw).toContain('ai_replay_spring');
    clearProposals();
    expect(hasProposals()).toBe(false);
    // 恢复到存储（模拟重开游戏/读档后载回持久化提案池）
    (globalThis as any).localStorage.setItem(PROPOSAL_STORAGE_KEY, raw);
    expect(hydrateProposals()).toBe(1);
    expect(proposalCandidates().map((t) => t.id)).toEqual(['ai_replay_spring']);
  });

  it('存储中损坏的提案被丢弃，合法提案保留', () => {
    (globalThis as any).localStorage.setItem(PROPOSAL_STORAGE_KEY, JSON.stringify([
      { raw: legalProposal, meta: { source: 'ai', createdTurn: 1 } },
      { raw: { id: 'bad', category: 'daily', title: 'x', text: 'x', options: [] }, meta: { source: 'ai', createdTurn: 1 } },
      { raw: null },
    ]));
    expect(loadProposalsFromStorage()).toBe(1);
    expect(proposalCandidates().map((t) => t.id)).toEqual(['ai_replay_spring']);
  });

  it('AI 提案对局：命令账本可重放，且同池重放一致', () => {
    registerProposal(legalProposal, { source: 'ai', createdTurn: 0 });
    let { state, ledger } = freshGameWithLedger(202601);
    let rng = 0;
    const maxSteps = 120;
    for (let i = 0; i < maxSteps && !state.dead; i++) {
      const before = state;
      const fp = stateFingerprint(before);
      let next: GameState;
      let type: string;
      let arg: any;
      if (state.phase === 'event' && state.pendingEvent) {
        const tpl = getTemplate(state.pendingEvent.templateId);
        if (!tpl) break;
        const opt = tpl.options.find((o) => optionAvailable(state, o)) ?? tpl.options[0];
        type = 'resolveEventOption';
        arg = opt.id;
        next = resolveEventOption(state, opt.id);
        if (next === before) break;
        if (next.phase === 'combat') {
          // 走真实自动战斗路径（同样记账）
          const fp2 = stateFingerprint(next);
          const fought = autoCombat(next);
          if (fought === next) break;
          ledger = checkpointLedger(appendCommand(ledger, fp, type, arg), fp2);
          ledger = checkpointLedger(appendCommand(ledger, fp2, 'autoCombat'), stateFingerprint(fought));
          state = fought;
          continue;
        }
      } else if (state.energy <= 0) {
        type = 'endMonth';
        arg = undefined;
        next = endMonth(state);
      } else {
        type = 'doAction';
        arg = rng % 2 === 0 ? 'cultivate' : 'wander';
        rng += 1;
        next = doAction(state, arg);
      }
      if (next === before) break;
      ledger = checkpointLedger(appendCommand(ledger, fp, type, arg), stateFingerprint(next));
      state = next;
    }
    const res = replayLedger(ledger);
    expect(res.ok, res.reason).toBe(true);
    expect(stateFingerprint(res.state!)).toBe(ledger.lastFingerprint);
    // 清空提案池重放：同账本 + 同提案池（hydrate）→ 仍一致
    const poolA = JSON.stringify(proposalCandidates());
    const metaA = JSON.stringify((hydrateProposals(), proposalCandidates()));
    expect(metaA).toBe(poolA);
    const res2 = replayLedger(ledger);
    expect(res2.ok, res2.reason).toBe(true);
  });

  it('AI 来源的 ai_ 事件在重放中可被抽取并结算（同池一致）', () => {
    registerProposal(legalProposal, { source: 'ai', createdTurn: 0 });
    const run = () => {
      hydrateProposals();
      let s = freshGameWithLedger(555).state;
      const ids: string[] = [];
      for (let i = 0; i < 600 && !s.dead; i++) {
        if (s.phase === 'event' && s.pendingEvent) {
          ids.push(s.pendingEvent.templateId);
          const tpl = getTemplate(s.pendingEvent.templateId);
          if (!tpl) break;
          const opt = tpl.options.find((o) => optionAvailable(s, o)) ?? tpl.options[0];
          s = resolveEventOption(s, opt.id);
          if (s.phase === 'combat') s = { ...s, phase: 'playing', pendingCombat: null };
        } else if (s.energy <= 0) s = endMonth(s);
        else s = doAction(s, 'wander');
      }
      return { ids, final: stateFingerprint(s) };
    };
    const a = run();
    const b = run();
    expect(a.ids).toEqual(b.ids);
    expect(a.final).toBe(b.final);
    expect(a.ids.some((id) => id === 'ai_replay_spring')).toBe(true);
  });

  it('账本支持 applyNpcPlan / applyWorldProposal 命令并保持可重放', () => {
    let { state, ledger } = freshGameWithLedger(777);
    const before = stateFingerprint(state);
    const npc = state.npcs.find((n) => n.alive && n.active)!;
    const npcNext = applyReplayCommand(state, 'applyNpcPlan', {
      npcId: npc.id, goal: { kind: 'explore', priority: 0.5, rationale: '游历寻机缘', targetTileId: 1 },
    });
    expect(npcNext).not.toBeNull();
    expect(npcNext!.npcs.find((n) => n.id === npc.id)!.goals![0].steps.length).toBeGreaterThan(0);
    ledger = checkpointLedger(appendCommand(ledger, before, 'applyNpcPlan', { npcId: npc.id, goal: { kind: 'explore', priority: 0.5, rationale: '游历寻机缘', targetTileId: 1 } }), stateFingerprint(npcNext!));
    state = npcNext!;
    const before2 = stateFingerprint(state);
    const worldNext = applyReplayCommand(state, 'applyWorldProposal', { templateId: 'we_spirit_tide', regionId: 1, reason: '灵气涌动' });
    expect(worldNext).not.toBeNull();
    expect(worldNext!.worldEvents!.some((e) => e.templateId === 'we_spirit_tide')).toBe(true);
    ledger = checkpointLedger(appendCommand(ledger, before2, 'applyWorldProposal', { templateId: 'we_spirit_tide', regionId: 1, reason: '灵气涌动' }), stateFingerprint(worldNext!));
    const res = replayLedger(ledger);
    expect(res.ok, res.reason).toBe(true);
    expect(stateFingerprint(res.state!)).toBe(ledger.lastFingerprint);
    // 越界/不存在目标在命令层同样被拒
    expect(applyReplayCommand(state, 'applyNpcPlan', { npcId: 999999, goal: { kind: 'explore', priority: 0.5, rationale: 'x' } })).toBeNull();
    expect(applyReplayCommand(state, 'applyWorldProposal', { templateId: 'we_nope', reason: 'x' })).toBeNull();
  });

  it('normalizeLedger 兼容新增命令类型与未知类型', () => {
    const { state, ledger } = freshGameWithLedger(888);
    const l = checkpointLedger(appendCommand(ledger, stateFingerprint(state), 'applyWorldProposal', { templateId: 'we_spirit_tide', reason: '测试' }), stateFingerprint(state));
    const n = normalizeLedger(l)!;
    expect(n.commands.length).toBe(1);
    expect(n.commands[0].arg).toEqual({ templateId: 'we_spirit_tide', reason: '测试' });
  });
});

describe('P19 · 预算闸门', () => {
  beforeEach(() => {
    (globalThis as any).localStorage = makeStorage();
    clearProposals();
    resetBudget(0);
  });
  afterEach(() => {
    delete (globalThis as any).localStorage;
  });

  it('预算为 0 时不发请求，直接回落', async () => {
    const gs = freshGameWithLedger(99).state;
    const provider = mockProvider(() => ({ id: 'ai_x', category: 'daily', title: 't', text: 'x', weight: 1, options: [{ id: 'a', label: '甲', success: { attrs: { mood: 1 } } }, { id: 'b', label: '乙', success: { attrs: { mood: 1 } } }] }));
    const r = await proposeEvent(gs, {
      provider, timeoutMs: 500,
      settings: { aiMode: 'openai', aiEndpoint: 'https://mock.example/v1', aiModel: 'm', aiProposalEnabled: true, aiBudgetPerTurn: 0, aiDailyCallCap: 10 },
    });
    expect(r.status).toBe('fallback');
    expect(provider.calls).toBe(0);
  });

  it('checkBudget：回合上限与每日上限', () => {
    resetBudget(0);
    const st = checkBudget({ aiBudgetPerTurn: 1, aiDailyCallCap: 2 }, 5);
    expect(st.ok).toBe(true);
    recordBudgetCall(5);
    expect(checkBudget({ aiBudgetPerTurn: 1, aiDailyCallCap: 2 }, 5).ok).toBe(false);
    expect(checkBudget({ aiBudgetPerTurn: 1, aiDailyCallCap: 2 }, 6).ok).toBe(true);
    recordBudgetCall(6);
    expect(checkBudget({ aiBudgetPerTurn: 1, aiDailyCallCap: 2 }, 7).ok).toBe(false);
  });
});
