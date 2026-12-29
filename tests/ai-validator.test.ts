// P19 · AI 输出校验器 v2：4 种 kind 正反用例 + 恶意输出
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  GOAL_KINDS,
  WORLD_EVENT_IDS,
  validateEnvelope,
  validateEventProposal,
  validateNpcPlan,
  validateWorldProposal,
  validateNarrative,
} from '../src/ai/validator';
import { makeDraft, startGame } from '../src/core/engine';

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
  (globalThis as any).localStorage = makeStorage();
  const { draft, counter } = makeDraft(seed, 0, 0);
  return startGame(seed, counter, draft);
}

const legalEvent = {
  kind: 'event',
  payload: {
    id: 'ai_val_event',
    category: 'adventure',
    title: '古井灵光',
    text: '荒村古井夜里泛出微光，井绳上凝着一层薄薄灵气。',
    weight: 2,
    minRealm: 0,
    tags: ['ai'],
    options: [
      { id: 'draw', label: '汲水查看', success: { cultivation: 10, log: '井水清冽，心神一振。' } },
      { id: 'pass', label: '绕井离去', success: { attrs: { mood: 1 }, log: '你记下位置，继续赶路。' } },
    ],
  },
};

const legalNpc = {
  kind: 'breakthrough',
  priority: 0.6,
  rationale: '修为停滞，需闭关突破',
  targetTileId: 0,
};

const legalWorld = { kind: 'world', templateId: WORLD_EVENT_IDS[0], regionId: 1, reason: '灵气潮汐上涨' };

const narrativePayload = {
  title: '夜雨',
  body: '檐下雨声淅沥，你翻阅旧书，忽见一行陌生批注。',
  choicesLabels: ['细读', '合卷'],
};
const legalNarrative = { kind: 'narrative', ...narrativePayload };

describe('P19 · 校验器 v2 正反用例', () => {
  let gs: ReturnType<typeof freshGame>;
  beforeEach(() => {
    gs = freshGame();
  });
  afterEach(() => {
    delete (globalThis as any).localStorage;
  });

  it('event：合法信封通过；非法字段/越界被拒', () => {
    const ok = validateEventProposal(legalEvent.payload);
    expect(ok.ok).toBe(true);
    expect(ok.value?.template.id).toBe('ai_val_event');
    const bad1 = validateEventProposal({ ...legalEvent.payload, modifyState: { hp: 999 } });
    expect(bad1.ok).toBe(false);
    const bad2 = validateEventProposal({
      ...legalEvent.payload,
      options: [{ id: 'a', label: '甲', success: { cultivation: 99999 } }, { id: 'b', label: '乙', success: { mood: 1 } }],
    });
    expect(bad2.ok).toBe(false);
    const bad3 = validateEventProposal({
      ...legalEvent.payload,
      options: [{ id: 'a', label: '甲', success: { death: true } }, { id: 'b', label: '乙', failure: { death: true } }],
    });
    expect(bad3.ok).toBe(false);
    const bad4 = validateEventProposal({ ...legalEvent.payload, title: '<script>alert(1)</script>' });
    expect(bad4.ok).toBe(false);
  });

  it('event：validateEnvelope 分派且错误信封被拒', () => {
    expect(validateEnvelope(legalEvent).ok).toBe(true);
    expect(validateEnvelope({ ...legalEvent, kind: 'evil' }).ok).toBe(false);
    expect(validateEnvelope('nope').ok).toBe(false);
  });

  it('npc_plan：合法目标通过；不存在 NPC / 边界地格 / 超境界 / 额外字段被拒', () => {
    const npc0 = gs.npcs.find((n) => n.alive)!;
    expect(validateNpcPlan({ kind: 'breakthrough', priority: 0.5, rationale: '冲关' }, { npcId: npc0.id, state: gs }).ok).toBe(true);
    for (const k of GOAL_KINDS) {
      const r = validateNpcPlan({ kind: k, priority: 0.5, rationale: '测试目标' }, { npcId: npc0.id, state: gs });
      expect(r.ok, k).toBe(true);
    }
    const bad1 = validateNpcPlan({ kind: 'breakthrough', priority: 0.5, rationale: 'x', targetNpcId: 999999 }, { npcId: npc0.id, state: gs });
    expect(bad1.ok).toBe(false);
    const bad2 = validateNpcPlan({ kind: 'explore', priority: 0.5, rationale: 'x', targetTileId: -1 }, { npcId: npc0.id, state: gs });
    expect(bad2.ok).toBe(false);
    const bad3 = validateNpcPlan({ kind: 'explore', priority: 0.5, rationale: 'x', targetTileId: 24 }, { npcId: npc0.id, state: gs });
    expect(bad3.ok).toBe(false);
    const bad4 = validateNpcPlan({ kind: 'explore', priority: 0.5, rationale: 'x', targetFactionId: 'no_such' }, { npcId: npc0.id, state: gs });
    expect(bad4.ok).toBe(false);
    const bad5 = validateNpcPlan({ kind: 'explore', priority: 0.5, rationale: 'x', extra: 1 }, { npcId: npc0.id, state: gs });
    expect(bad5.ok).toBe(false);
    const bad6 = validateNpcPlan({ kind: 'explore', priority: 0.5, rationale: '<script>' }, { npcId: npc0.id, state: gs });
    expect(bad6.ok).toBe(false);
    const bad7 = validateNpcPlan({ kind: 'fly_to_moon', priority: 0.5, rationale: 'x' }, { npcId: npc0.id, state: gs });
    expect(bad7.ok).toBe(false);
    // 最高境界 NPC 提议突破 → 拒绝
    const maxNpc = gs.npcs.find((n) => n.alive)!;
    const saved = maxNpc.realmId;
    maxNpc.realmId = 9;
    const bad8 = validateNpcPlan({ kind: 'breakthrough', priority: 0.5, rationale: '再冲一次' }, { npcId: maxNpc.id, state: gs });
    expect(bad8.ok).toBe(false);
    maxNpc.realmId = saved;
  });

  it('world：合法模板通过；不存在模板 / 越界区域 / 带效果 / 坏时间被拒', () => {
    expect(validateWorldProposal({ templateId: legalWorld.templateId, regionId: 1, reason: '灵气潮汐上涨' }).ok).toBe(true);
    expect(validateWorldProposal({ templateId: 'we_unknown', reason: 'x' }).ok).toBe(false);
    expect(validateWorldProposal({ templateId: legalWorld.templateId, regionId: 4, reason: 'x' }).ok).toBe(false);
    expect(validateWorldProposal({ templateId: legalWorld.templateId, regionId: -1, reason: 'x' }).ok).toBe(false);
    expect(validateWorldProposal({ templateId: legalWorld.templateId, reason: 'x', effects: { qiBonus: 99 } }).ok).toBe(false);
    expect(validateWorldProposal({ templateId: legalWorld.templateId, reason: '' }).ok).toBe(false);
    expect(validateWorldProposal({ templateId: legalWorld.templateId, reason: 'x', startedTurn: 10, endsTurn: 5 }).ok).toBe(false);
    expect(validateWorldProposal({ templateId: legalWorld.templateId, reason: 'x', startedTurn: 10, endsTurn: 10 }).ok).toBe(true);
    expect(validateWorldProposal({ templateId: legalWorld.templateId, reason: '<script>x</script>' }).ok).toBe(false);
  });

  it('narrative：合法文本通过；选项数变化 / 超长 / 标记被拒', () => {
    expect(validateNarrative(narrativePayload, { choiceCount: 2 }).ok).toBe(true);
    expect(validateNarrative({ title: '夜', body: '雨', choicesLabels: ['一'] }, { choiceCount: 2 }).ok).toBe(false);
    expect(validateNarrative({ ...narrativePayload, title: '超'.repeat(17) }, { choiceCount: 2 }).ok).toBe(false);
    expect(validateNarrative({ ...narrativePayload, body: '字'.repeat(181) }, { choiceCount: 2 }).ok).toBe(false);
    expect(validateNarrative({ ...narrativePayload, body: '<img src=x onerror=alert(1)>' }, { choiceCount: 2 }).ok).toBe(false);
    expect(validateNarrative({ ...narrativePayload, body: '见 http://evil.example' }, { choiceCount: 2 }).ok).toBe(false);
    expect(validateNarrative({ ...narrativePayload, choicesLabels: ['细'.repeat(15), '合卷'] }, { choiceCount: 2 }).ok).toBe(false);
    expect(validateNarrative({ ...narrativePayload, payload: { hp: 100 } }, { choiceCount: 2 }).ok).toBe(false);
  });

  it('validateEnvelope 对 4 种 kind 各自分派正确', () => {
    expect(validateEnvelope(legalEvent).ok).toBe(true);
    const npc0 = gs.npcs.find((n) => n.alive)!;
    // 裸目标对象（kind 即目标类别）自动归入 npc_plan
    expect(validateEnvelope(legalNpc, { npcId: npc0.id, state: gs }).ok).toBe(true);
    // 信封形式 {kind:'npc_plan', payload:{...}} 同样通过
    expect(validateEnvelope({ kind: 'npc_plan', payload: { goalKind: legalNpc.kind, priority: 0.6, rationale: '闭关突破', targetTileId: 0 } }, { npcId: npc0.id, state: gs }).ok).toBe(true);
    expect(validateEnvelope(legalWorld).ok).toBe(true);
    expect(validateEnvelope(legalNarrative, { choiceCount: 2 }).ok).toBe(true);
    // 信封 kind=npc_plan 但 payload 缺 goalKind → 拒绝
    expect(validateEnvelope({ kind: 'npc_plan', payload: { priority: 0.5, rationale: 'x' } }, { npcId: npc0.id, state: gs }).ok).toBe(false);
  });
});
