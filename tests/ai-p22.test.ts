// P22 · 批量 NPC 计划、在线对话/世界叙事与回放一致性
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  proposeNpcPlanBatch,
  applyNpcPlanBatch,
  aiPulseApply,
  pulseKindFor,
  generateDialogueLine,
  generateWorldNarrative,
  type RuntimeDeps,
} from '../src/ai/runtime';
import {
  validateNpcPlanBatch,
  validateDialogueText,
  validateWorldNarrative,
} from '../src/ai/validator';
import { clearProposals } from '../src/ai/proposal';
import { appendCommand, applyReplayCommand, checkpointLedger, createLedgerFromState, replayLedger, stateFingerprint } from '../src/core/replay';
import { makeDraft, startGame } from '../src/core/engine';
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

function freshGame(seed = 4242): GameState {
  const { draft, counter } = makeDraft(seed, 0, 0);
  return startGame(seed, counter, draft);
}

/** 找一个 pulseKindFor 为指定类型的真实开局状态（不伪造 turn，保证账本可回放） */
function stateWithPulse(gs: GameState, want: 'npc_plan' | 'world'): GameState {
  if (pulseKindFor(gs) === want) return gs;
  for (let seed = 1; seed <= 600; seed++) {
    const cand = freshGame(seed);
    if (pulseKindFor(cand) === want) return cand;
  }
  return gs;
}

function mockProvider(responder: (req: { system: string; user: string }) => unknown, delayMs = 0): AIProvider & { calls: number } {
  const p = {
    id: 'mock:p22',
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

describe('P22 · 批量 NPC 计划校验', () => {
  beforeEach(() => {
    (globalThis as any).localStorage = makeStorage();
    clearProposals();
  });
  afterEach(() => {
    clearProposals();
    delete (globalThis as any).localStorage;
  });

  it('合法的批量计划通过校验并保留 3 项', () => {
    const gs = freshGame(88);
    const active = gs.npcs.filter((n) => n.alive && n.active);
    const ids = active.slice(0, 3).map((n) => n.id);
    const raw = {
      kind: 'npc_plan_batch',
      plans: ids.map((id) => ({ npcId: id, goal: { kind: 'explore', priority: 0.6, rationale: '四处寻访机缘' } })),
    };
    const res = validateNpcPlanBatch(raw, { state: gs, candidateIds: ids, maxPlans: 3 });
    expect(res.ok).toBe(true);
    expect(res.value!.plans.length).toBe(3);
    expect(res.value!.plans[0].goal.kind).toBe('explore');
  });

  it('兼容扁平目标字段（goal 包装省略）', () => {
    const gs = freshGame(89);
    const npc = gs.npcs.find((n) => n.alive && n.active)!;
    const raw = {
      kind: 'npc_plan_batch',
      plans: [{ npcId: npc.id, kind: 'earn_stones', priority: 0.5, rationale: '攒些灵石' }],
    };
    const res = validateNpcPlanBatch(raw, { state: gs, candidateIds: [npc.id], maxPlans: 1 });
    expect(res.ok).toBe(true);
    expect(res.value!.plans[0].npcId).toBe(npc.id);
    expect(res.value!.plans[0].goal.kind).toBe('earn_stones');
  });

  it('重复 NPC、越界目标、非候选与超量都会被拒绝', () => {
    const gs = freshGame(90);
    const active = gs.npcs.filter((n) => n.alive && n.active);
    const [a, b] = active;
    const dup = {
      kind: 'npc_plan_batch',
      plans: [
        { npcId: a.id, goal: { kind: 'explore', priority: 0.5, rationale: '出门历练' } },
        { npcId: a.id, goal: { kind: 'earn_stones', priority: 0.5, rationale: '攒些灵石' } },
      ],
    };
    expect(validateNpcPlanBatch(dup, { state: gs, maxPlans: 3 }).ok).toBe(false);

    const outOfRange = {
      kind: 'npc_plan_batch',
      plans: [{ npcId: a.id, goal: { kind: 'explore', priority: 0.5, rationale: '出门历练', targetTileId: 999 } }],
    };
    expect(validateNpcPlanBatch(outOfRange, { state: gs, maxPlans: 3 }).ok).toBe(false);

    const notCandidate = {
      kind: 'npc_plan_batch',
      plans: [{ npcId: b.id, goal: { kind: 'explore', priority: 0.5, rationale: '出门历练' } }],
    };
    expect(validateNpcPlanBatch(notCandidate, { state: gs, candidateIds: [a.id], maxPlans: 3 }).ok).toBe(false);

    const tooMany = {
      kind: 'npc_plan_batch',
      plans: active.slice(0, 4).map((n) => ({ npcId: n.id, goal: { kind: 'explore', priority: 0.5, rationale: '出门历练' } })),
    };
    expect(validateNpcPlanBatch(tooMany, { state: gs, maxPlans: 3 }).ok).toBe(false);
  });

  it('未知字段与非法目标类别被拒绝', () => {
    const gs = freshGame(91);
    const npc = gs.npcs.find((n) => n.alive && n.active)!;
    const badField = {
      kind: 'npc_plan_batch',
      plans: [{ npcId: npc.id, goal: { kind: 'explore', priority: 0.5, rationale: '出门历练', hp: -999 } }],
    };
    expect(validateNpcPlanBatch(badField, { state: gs, maxPlans: 3 }).ok).toBe(false);
    const badKind = {
      kind: 'npc_plan_batch',
      plans: [{ npcId: npc.id, goal: { kind: 'god_mode', priority: 0.5, rationale: '无敌' } }],
    };
    expect(validateNpcPlanBatch(badKind, { state: gs, maxPlans: 3 }).ok).toBe(false);
  });
});

describe('P22 · 批量提议与规则层应用', () => {
  beforeEach(() => {
    (globalThis as any).localStorage = makeStorage();
    clearProposals();
  });
  afterEach(() => {
    clearProposals();
    delete (globalThis as any).localStorage;
  });

  it('proposeNpcPlanBatch 单次调用生成至多 3 份计划，且不改动原状态', async () => {
    const gs = stateWithPulse(freshGame(102), 'npc_plan');
    const active = gs.npcs.filter((n) => n.alive && n.active).slice(0, 3);
    const provider = mockProvider((req) => {
      // 从提示词里解析候选 npcId，模拟模型按给定 NPC 返回批量计划
      const ids = Array.from(req.user.matchAll(/^(\d+)\|/gm)).map((m) => Number(m[1]));
      return {
        kind: 'npc_plan_batch',
        plans: ids.slice(0, 3).map((id, i) => ({
          npcId: id,
          goal: { kind: i % 2 === 0 ? 'explore' : 'earn_stones', priority: 0.5 + i * 0.1, rationale: '循势而行' },
        })),
      };
    });
    const before = stateFingerprint(gs);
    const r = await proposeNpcPlanBatch(gs, deps(provider));
    expect(r.status).toBe('ok');
    expect(provider.calls).toBe(1);
    expect(r.value!.plans.length).toBe(Math.min(3, active.length));
    expect(r.value!.plans.length).toBeLessThanOrEqual(3);
    // 提议阶段绝不改状态
    expect(stateFingerprint(gs)).toBe(before);
  });

  it('aiPulseApply 返回 applyNpcPlanBatch 命令，并写入 goals（id 含 _ai_）', async () => {
    const gs = stateWithPulse(freshGame(103), 'npc_plan');
    const provider = mockProvider((req) => {
      const ids = Array.from(req.user.matchAll(/^(\d+)\|/gm)).map((m) => Number(m[1]));
      return {
        kind: 'npc_plan_batch',
        plans: ids.slice(0, 2).map((id) => ({
          npcId: id,
          goal: { kind: 'seek_ally', priority: 0.7, rationale: '结伴同行' },
        })),
      };
    });
    const before = stateFingerprint(gs);
    const res = await aiPulseApply(gs, deps(provider));
    expect(res.kind).toBe('npc_plan');
    expect(res.command?.type).toBe('applyNpcPlanBatch');
    expect(res.next).toBeDefined();
    expect(stateFingerprint(gs)).toBe(before);
    const plans = (res.command!.arg.plans as Array<{ npcId: number; goal: { kind: string } }>);
    expect(plans.length).toBeGreaterThanOrEqual(1);
    for (const p of plans) {
      const npc = res.next!.npcs.find((n) => n.id === p.npcId)!;
      expect(npc.goals!.length).toBeGreaterThan(0);
      expect(npc.goals![0].id).toContain('_ai_');
      expect(npc.goals![0].steps.length).toBeGreaterThan(0);
    }
  });

  it('applyNpcPlanBatch 任一计划非法时整批放弃', () => {
    const gs = freshGame(104);
    const active = gs.npcs.filter((n) => n.alive && n.active);
    const before = stateFingerprint(gs);
    const bad = {
      kind: 'npc_plan_batch' as const,
      plans: [
        { kind: 'npc_plan' as const, npcId: active[0].id, goal: { kind: 'explore' as const, priority: 0.5, rationale: '出门历练' } },
        { kind: 'npc_plan' as const, npcId: 999999, goal: { kind: 'explore' as const, priority: 0.5, rationale: '不存在' } },
      ],
    };
    const out = applyNpcPlanBatch(gs, bad);
    expect(out).toBeNull();
    expect(stateFingerprint(gs)).toBe(before);
  });

  it('回放 applyNpcPlanBatch 命令结果与规则层应用一致', async () => {
    const gs = stateWithPulse(freshGame(105), 'npc_plan');
    const provider = mockProvider((req) => {
      const ids = Array.from(req.user.matchAll(/^(\d+)\|/gm)).map((m) => Number(m[1]));
      return {
        kind: 'npc_plan_batch',
        plans: ids.slice(0, 3).map((id, i) => ({
          npcId: id,
          goal: { kind: i === 0 ? 'breakthrough' : 'explore', priority: 0.6, rationale: '稳步求进' },
        })),
      };
    });
    const res = await aiPulseApply(gs, deps(provider));
    expect(res.command?.type).toBe('applyNpcPlanBatch');
    const replayed = applyReplayCommand(gs, res.command!.type, res.command!.arg);
    expect(replayed).not.toBeNull();
    expect(stateFingerprint(replayed!)).toBe(stateFingerprint(res.next!));

    // 账本追加命令后可完整回放（含 checkpointLedger）
    const ledger = checkpointLedger(
      appendCommand(createLedgerFromState(gs), stateFingerprint(gs), res.command!.type, res.command!.arg),
      stateFingerprint(res.next!),
    );
    const replay = replayLedger(ledger);
    expect(replay.ok, replay.reason).toBe(true);
    expect(stateFingerprint(replay.state!)).toBe(stateFingerprint(res.next!));
  });

  it('非法批量输出（越界 npcId）回落 fallback 且不改状态', async () => {
    const gs = stateWithPulse(freshGame(106), 'npc_plan');
    const provider = mockProvider(() => ({
      kind: 'npc_plan_batch',
      plans: [{ npcId: 888888, goal: { kind: 'explore', priority: 0.5, rationale: ' hacker ' } }],
    }));
    const before = stateFingerprint(gs);
    const res = await aiPulseApply(gs, deps(provider));
    expect(res.outcome.status).toBe('fallback');
    expect(res.next).toBeUndefined();
    expect(stateFingerprint(gs)).toBe(before);
  });
});

describe('P22 · 在线对白与世界叙事（只展示，不改状态）', () => {
  beforeEach(() => {
    (globalThis as any).localStorage = makeStorage();
    clearProposals();
  });
  afterEach(() => {
    clearProposals();
    delete (globalThis as any).localStorage;
  });

  it('generateDialogueLine 返回合法台词，且不改状态/不写存档字段', async () => {
    const gs = freshGame(107);
    const npc = gs.npcs.find((n) => n.alive && n.active)!;
    const before = stateFingerprint(gs);
    const provider = mockProvider(() => ({ text: '修行路上莫要急躁，稳住心神方可长远。' }));
    const line = await generateDialogueLine(gs, npc.id, { title: '清谈', body: '你在山门偶遇故人。' }, 'socialize', deps(provider));
    expect(line).toBeTruthy();
    expect(line!.length).toBeLessThanOrEqual(80);
    expect(stateFingerprint(gs)).toBe(before);
  });

  it('台词含数字或脚本标记时被拒绝并返回 null', async () => {
    const gs = freshGame(108);
    const npc = gs.npcs.find((n) => n.alive && n.active)!;
    const bad = mockProvider(() => ({ text: '给你 999 灵石，快去 <script>alert(1)</script>' }));
    const line = await generateDialogueLine(gs, npc.id, { title: '交易', body: '对方递来钱袋。' }, 'trade', deps(bad));
    expect(line).toBeNull();
  });

  it('validateDialogueText 与 validateWorldNarrative 白名单校验', () => {
    expect(validateDialogueText('道友请留步。').ok).toBe(true);
    expect(validateDialogueText('道友请留步。').ok).toBe(true);
    expect(validateDialogueText({ text: '第 3 年，灵石 +100' }).ok).toBe(false);
    expect(validateDialogueText({ text: 'x'.repeat(81) }).ok).toBe(false);
    expect(validateDialogueText({ text: '' }).ok).toBe(false);
    expect(validateWorldNarrative({ text: '青云宗灵脉涌动，四方修士齐聚论道。' }).ok).toBe(true);
    expect(validateWorldNarrative({ text: '灵气+5，灵石+200' }).ok).toBe(false);
    expect(validateWorldNarrative({ text: 'a'.repeat(121) }).ok).toBe(false);
    expect(validateWorldNarrative({}).ok).toBe(false);
  });

  it('generateDialogueLine 在离线/无配置 provider 下回落 null', async () => {
    const gs = freshGame(109);
    const npc = gs.npcs.find((n) => n.alive && n.active)!;
    const ruleProvider: AIProvider = {
      id: 'rule', kind: 'rule', online: false,
      generate: async () => null,
    };
    const line = await generateDialogueLine(gs, npc.id, { title: '清谈', body: '山门偶遇。' }, 'chat', deps(ruleProvider));
    expect(line).toBeNull();
  });

  it('generateWorldNarrative 返回润色文本，失败时回落 null', async () => {
    const gs = freshGame(110);
    const before = stateFingerprint(gs);
    const okProvider = mockProvider(() => ({ text: '青云宗灵脉潮汐渐起，四方修士纷纷驻足观望。' }));
    const line = await generateWorldNarrative(gs, { kind: 'event', title: '灵潮涌动', text: '天地灵气骤然翻涌。' }, deps(okProvider));
    expect(line).toBeTruthy();
    expect(stateFingerprint(gs)).toBe(before);

    const badProvider = mockProvider(() => ({ text: '灵气 +50，今日必发大财！123' }));
    const badLine = await generateWorldNarrative(gs, { kind: 'event', title: '灵潮涌动', text: '天地灵气骤然翻涌。' }, deps(badProvider));
    expect(badLine).toBeNull();

    const failProvider: AIProvider = { id: 'x', kind: 'openai', online: true, generate: async () => { throw new Error('timeout'); } };
    const failLine = await generateWorldNarrative(gs, { kind: 'event', title: '灵潮涌动', text: '天地灵气骤然翻涌。' }, deps(failProvider));
    expect(failLine).toBeNull();
  });
});
