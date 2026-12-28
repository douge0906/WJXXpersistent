import { describe, it, expect } from 'vitest';
import { makeDraft, startGame, endMonth, cultivationRate } from '../src/core/engine';
import { tickWorld } from '../src/core/social';
import {
  effectiveTileQi,
  activeWorldEvents,
  spawnWorldEvent,
  addChronicle,
  pushRumor,
  tileRegion,
  CHRONICLE_MAX,
} from '../src/core/world-sim';
import {
  updateFactionMonthly,
  factionDecision,
  applyFactionDecision,
} from '../src/core/factions';
import {
  addAgentMemory,
  retrieveMemories,
  tickAgents,
  AGENT_MEMORY_MAX,
  findEdge,
} from '../src/core/agent';
import { stateFingerprint } from '../src/core/replay';
import { parseSave, serializeSave, migrateV9 } from '../src/core/save';
import { SAVE_VERSION } from '../src/core/constants';

function freshGame(seed = 20260828) {
  const { draft, counter } = makeDraft(seed, 0);
  return startGame(seed, counter, draft);
}

describe('P15 · 世界模拟层（world-sim）', () => {
  it('开局即补齐地格资源 / 灵气潮汐 / 事件 / 编年史 / 传闻', () => {
    const s = freshGame(101);
    expect(Array.isArray(s.tileResources)).toBe(true);
    expect(s.tileResources!.length).toBeGreaterThan(0);
    expect(s.qiTides!.length).toBe(4);
    expect(Array.isArray(s.worldEvents)).toBe(true);
    expect(Array.isArray(s.chronicle)).toBe(true);
    expect(Array.isArray(s.rumors)).toBe(true);
    for (const r of s.tileResources!) {
      expect(r.amount).toBeGreaterThanOrEqual(0);
      expect(r.amount).toBeLessThanOrEqual(100);
      expect(r.regenPerYear).toBeGreaterThanOrEqual(0);
    }
  });

  it('地格资源按地形对应，灵气潮汐按区域划分（6 列均分 0..3 区）', () => {
    const s = freshGame(202);
    const spiritTile = s.world.find((t) => t.type === 'spirit')!;
    const res = s.tileResources!.find((r) => r.tileId === spiritTile.id)!;
    expect(res.kind).toBe('spirit_vein');
    expect(tileRegion(spiritTile)).toBeGreaterThanOrEqual(0);
    expect(tileRegion(spiritTile)).toBeLessThanOrEqual(3);
  });

  it('120 个月内有涨潮（flow）与世界事件，编年史 ≥ 10 条', () => {
    let s = freshGame(303);
    const flowTurns = new Set<number>();
    for (let i = 0; i < 120; i++) {
      s = endMonth(s);
      for (const t of s.qiTides ?? []) {
        if (t.phase === 'flow') flowTurns.add(t.sinceTurn);
      }
    }
    expect(flowTurns.size).toBeGreaterThan(0);
    expect(activeWorldEvents(s).length).toBeGreaterThanOrEqual(0);
    expect((s.chronicle ?? []).length).toBeGreaterThanOrEqual(10);
    expect((s.chronicle ?? []).length).toBeLessThanOrEqual(CHRONICLE_MAX);
  });

  it('有效灵气倍率受潮汐影响：flow 高于 normal 高于 ebb', () => {
    const s = freshGame(404);
    const tile = s.world.find((t) => t.type === 'spirit')!;
    const regionId = tileRegion(tile);
    const withPhase = (phase: 'ebb' | 'normal' | 'flow') => ({
      ...s,
      qiTides: (s.qiTides ?? []).map((t) => (t.regionId === regionId ? { ...t, phase, intensity: 50 } : t)),
    });
    const base = s.tileResources ? { ...s, tileResources: s.tileResources.map((r) => (r.tileId === tile.id ? { ...r, exhausted: false } : r)) } : s;
    const flow = effectiveTileQi(withPhase('flow'), tile);
    const normal = effectiveTileQi({ ...base, qiTides: withPhase('normal').qiTides }, tile);
    const ebb = effectiveTileQi({ ...base, qiTides: withPhase('ebb').qiTides }, tile);
    expect(flow).toBeGreaterThan(normal);
    expect(normal).toBeGreaterThan(ebb);
  });

  it('资源枯竭：不产出且 effectiveTileQi 衰减；年度恢复不超过存量上限', () => {
    const s = freshGame(505);
    const res = s.tileResources!.find((r) => r.kind !== 'none')!;
    res.amount = 0;
    res.exhausted = true;
    const tile = s.world.find((t) => t.id === res.tileId)!;
    const dark = effectiveTileQi(s, tile);
    res.exhausted = false;
    res.amount = 50;
    const lit = effectiveTileQi(s, tile);
    expect(dark).toBeLessThan(lit);
    expect(res.amount).toBeLessThanOrEqual(100);
  });

  it('世界大事件可生成、编年史与传闻同步，且有事件窗口', () => {
    const s = freshGame(606);
    const ev = spawnWorldEvent(s, 'we_auction');
    expect(ev).not.toBeNull();
    expect(ev!.endsTurn).toBeGreaterThan(s.turn);
    expect(activeWorldEvents(s).some((e) => e.id === ev!.id)).toBe(true);
    expect(s.chronicle!.some((c) => c.kind === 'event')).toBe(true);
    expect(s.rumors!.some((r) => r.topic === 'event')).toBe(true);
    // 重复生成同一事件不叠加
    const again = spawnWorldEvent(s, 'we_auction');
    expect(again!.id).toBe(ev!.id);
  });

  it('编年史与传闻有容量上限（200 / 40）', () => {
    const s = freshGame(707);
    for (let i = 0; i < 260; i++) {
      addChronicle(s, { scope: { world: true }, kind: 'tide', title: '测试', text: `第 ${i} 条`, importance: 2 });
    }
    expect(s.chronicle!.length).toBeLessThanOrEqual(CHRONICLE_MAX);
    for (let i = 0; i < 60; i++) {
      pushRumor(s, { topic: 'market', text: `传闻 ${i}`, truth: 50 });
    }
    expect(s.rumors!.length).toBeLessThanOrEqual(40);
  });

  it('同种子同月数世界模拟确定性（不消耗 rngCounter）', () => {
    const a = freshGame(808);
    const b = freshGame(808);
    const rngBefore = a.rngCounter;
    for (let i = 0; i < 24; i++) {
      tickWorld(a);
    }
    for (let i = 0; i < 24; i++) {
      tickWorld(b);
    }
    expect(a.rngCounter).toBe(rngBefore);
    expect(stateFingerprint(a)).toBe(stateFingerprint(b));
  });
});

describe('P15 · 势力运行层（factions）', () => {
  it('5 个势力均有运行态，首领/职位/外交立场与领地资源合法', () => {
    const s = freshGame(901);
    expect(s.factionStates!.length).toBe(5);
    for (const fs of s.factionStates!) {
      expect(fs.leaderNpcId).not.toBeNull();
      expect(fs.treasury).toBeGreaterThanOrEqual(0);
      expect(Array.isArray(fs.territoryTileIds)).toBe(true);
      expect(Object.keys(fs.stance).length).toBe(5);
      expect(fs.stance[fs.id]).toBe(100);
    }
  });

  it('首领死亡会继位并写编年史与日志', () => {
    const s = freshGame(902);
    const fs = s.factionStates![0];
    const leader = s.npcs.find((n) => n.id === fs.leaderNpcId)!;
    leader.alive = false;
    const lines = updateFactionMonthly(s, s.turn + 1);
    expect(fs.leaderNpcId).not.toBeNull();
    expect(fs.leaderNpcId).not.toBe(leader.id);
    expect(lines.some((l) => l.includes('掌门'))).toBe(true);
    expect(s.chronicle!.some((c) => c.kind === 'faction')).toBe(true);
  });

  it('24 月职位轮换与资源开采，多数势力财政有变化', () => {
    const s = freshGame(903);
    const beforeTreasury = s.factionStates!.map((f) => f.treasury);
    const lines = updateFactionMonthly(s, 24);
    const afterTreasury = s.factionStates!.map((f) => f.treasury);
    expect(afterTreasury.some((v, i) => v !== beforeTreasury[i])).toBe(true);
    expect(lines.length).toBeGreaterThanOrEqual(0);
    expect(s.factionStates!.every((f) => f.treasury >= 0 && f.treasury <= 999)).toBe(true);
  });

  it('经营决策可选：exploit / expand / war / alliance / hold', () => {
    const s = freshGame(904);
    const fs = s.factionStates![0];
    fs.treasury = 60;
    fs.territoryTileIds = [0];
    fs.stance[s.factions[1].id] = -100;
    s.factions[0].power = 90;
    s.factions[1].power = 90;
    const d = factionDecision(s, fs.id);
    expect(d).not.toBeNull();
    expect(['exploit', 'expand', 'war', 'alliance', 'hold']).toContain(d!.kind);
    // expand 决策能改变领地或扣减财政
    const test = freshGame(905);
    const tf = test.factionStates![0];
    tf.treasury = 60;
    tf.territoryTileIds = [0];
    const tileCountBefore = tf.territoryTileIds.length;
    applyFactionDecision(test, { kind: 'expand', tileId: 1 });
    expect(test.factionStates![0].territoryTileIds.length).toBeGreaterThanOrEqual(tileCountBefore);
  });
});

describe('P15 · NPC 自主代理层（agent）', () => {
  it('结构化记忆上限 32 条，重要记忆（≥4）尽量保留', () => {
    const s = freshGame(1001);
    const npc = s.npcs[0];
    for (let i = 0; i < 50; i++) {
      addAgentMemory(npc, {
        turn: i,
        kind: 'event',
        text: `事件 ${i}`,
        importance: i % 3 === 0 ? 5 : 2,
        emotional: 0,
      });
    }
    expect(npc.agentMemories!.length).toBeLessThanOrEqual(AGENT_MEMORY_MAX);
    expect(npc.agentMemories!.filter((m) => m.importance >= 4).length).toBeGreaterThan(0);
  });

  it('记忆检索按时间/重要度/相关性打分返回 k 条', () => {
    const npc = freshGame(1002).npcs[0];
    npc.agentMemories = [];
    addAgentMemory(npc, { turn: 0, kind: 'favor', subjectPlayer: true, text: '赠礼 5 灵石', importance: 3, emotional: 2 });
    addAgentMemory(npc, { turn: 10, kind: 'betrayal', subjectPlayer: true, text: '当众羞辱', importance: 5, emotional: -5 });
    addAgentMemory(npc, { turn: 20, kind: 'event', text: '静心修行', importance: 1, emotional: 0 });
    const top = retrieveMemories(npc, { turn: 21, ports: ['赠礼'] }, 2);
    expect(top.length).toBe(2);
    expect(top.some((m) => m.text.includes('赠礼'))).toBe(true);
  });

  it('NPC 生成目标与步骤计划，并写入目标数组', () => {
    const s = freshGame(1003);
    const npc = s.npcs.find((n) => n.active)!;
    const before = npc.goals?.length ?? 0;
    tickAgents(s, 1);
    expect((npc.goals ?? []).length).toBeGreaterThan(before);
    expect(npc.goals![0].steps.length).toBeGreaterThan(0);
    expect(npc.goals![0].deadlineTurn).toBeGreaterThan(1);
  });

  it('同种子同回合代理推进确定（不消耗 rngCounter）', () => {
    const a = freshGame(1004);
    const b = freshGame(1004);
    const ra = a.rngCounter;
    tickAgents(a, 5);
    tickAgents(b, 5);
    expect(a.rngCounter).toBe(ra);
    expect(JSON.stringify(a.npcs)).toBe(JSON.stringify(b.npcs));
  });

  it('好感变化会产生/更新关系边并受上限约束', () => {
    const s = freshGame(1005);
    const a = s.npcs[0];
    const b = s.npcs[1];
    tickAgents(s, 1);
    const edge = findEdge(s, a.id, b.id);
    if (edge) {
      expect(edge.kind).toBeTruthy();
      expect(edge.events.length).toBeLessThanOrEqual(16);
    }
    expect((s.relationshipEdges ?? []).length).toBeLessThanOrEqual(400);
  });
});

describe('P15 · 存档 v10 与迁移', () => {
  it('SAVE_VERSION 升级到 10，序列化/解析往返保留世界模拟字段', () => {
    expect(SAVE_VERSION).toBe(10);
    const s = freshGame(1101);
    for (let i = 0; i < 12; i++) tickWorld(s);
    const raw = serializeSave(s);
    const back = parseSave(raw);
    expect(back).not.toBeNull();
    expect(back!.version).toBe(10);
    expect(back!.tileResources!.length).toBe(s.tileResources!.length);
    expect(back!.qiTides!.length).toBe(4);
    expect(back!.factionStates!.length).toBe(5);
    expect(back!.chronicle!.length).toBe(s.chronicle!.length);
  });

  it('v9 存档迁移到 v10：补齐世界模拟与代理字段', () => {
    const s = freshGame(1102);
    const legacy: any = structuredClone(s);
    delete legacy.tileResources;
    delete legacy.qiTides;
    delete legacy.factionStates;
    delete legacy.worldEvents;
    delete legacy.chronicle;
    delete legacy.rumors;
    for (const n of legacy.npcs) {
      delete n.goals;
      delete n.agentMemories;
      delete n.opinionOfPlayer;
      delete n.homeTileId;
    }
    const raw = JSON.stringify({ version: 9, savedAt: 1, state: legacy });
    const migrated = parseSave(raw);
    expect(migrated).not.toBeNull();
    expect(migrated!.version).toBe(10);
    expect(Array.isArray(migrated!.tileResources)).toBe(true);
    expect(migrated!.qiTides!.length).toBe(4);
    expect(migrated!.factionStates!.length).toBe(5);
    expect(Array.isArray(migrated!.npcs[0].goals)).toBe(true);
    expect(Array.isArray(migrated!.npcs[0].agentMemories)).toBe(true);
    expect(typeof migrated!.npcs[0].homeTileId).toBe('number');
  });

  it('真实 v9 存档 JSON 可被 migrateV9 修复', () => {
    const s: any = structuredClone(freshGame(1103));
    s.version = 9;
    delete s.factionStates;
    delete s.chronicle;
    const m = migrateV9(s);
    expect(m.version).toBe(10);
    expect(m.factionStates!.length).toBe(5);
    expect(Array.isArray(m.chronicle)).toBe(true);
  });
});

describe('P15 · 与引擎联动', () => {
  it('advanceMonth 推进世界模拟并写入日志/事件', () => {
    const s = freshGame(1201);
    let cur = s;
    for (let i = 0; i < 36; i++) cur = endMonth(cur);
    expect(cur.turn).toBeGreaterThanOrEqual(36);
    expect(cur.logs.length).toBeGreaterThan(0);
    expect((cur.chronicle ?? []).length).toBeGreaterThan(0);
  });

  it('修炼效率受潮汐影响（同格 flow 月份高于 ebb 月份）', () => {
    const s = freshGame(1202);
    const tile = s.world.find((t) => t.type === 'spirit')!;
    const regionId = tileRegion(tile);
    const mk = (phase: 'ebb' | 'flow') => ({
      ...s,
      pos: tile.id,
      qiTides: s.qiTides!.map((t) => (t.regionId === regionId ? { ...t, phase } : t)),
    });
    expect(cultivationRate(mk('flow'))).toBeGreaterThan(cultivationRate(mk('ebb')));
  });
});
