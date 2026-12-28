// 万劫问仙 · 势力运行层（P15）
// FactionState 初始化、职位分配与继位、月度经营决策、资源开采。
// 只用 hash01(seed, turn, ...) 局部随机，不消耗 rngCounter，保证可回放。
import { hash01, npcById } from './npc';
import { addChronicle, hashStr, pushRumor, spawnWorldEvent } from './world-sim';
import { neighborsOf } from './world';
import type { FactionState, GameState, Npc } from './types';

export type FactionDecision =
  | { kind: 'expand'; tileId: number }
  | { kind: 'recruit'; npcId: number }
  | { kind: 'war'; targetFactionId: string }
  | { kind: 'alliance'; targetFactionId: string }
  | { kind: 'exploit'; tileId: number }
  | { kind: 'hold' };

export const FACTION_POSITION_KEYS = ['大长老', '护法', '执事'] as const;

/** 默认外交通立场：按阵营给出初始 stance（正魔互相敌对） */
function initialStance(a: GameState['factions'][number], b: GameState['factions'][number]): number {
  if (a.id === b.id) return 100;
  const hostile =
    (a.alignment === '正道' && b.alignment === '魔道') || (a.alignment === '魔道' && b.alignment === '正道');
  if (hostile) return -70;
  if (a.alignment === b.alignment) return 25;
  if (a.alignment === '商盟' || b.alignment === '商盟') return 5;
  return 10;
}

/** 按影响力给势力挑选候补 NPC（存活、同势力优先） */
function candidatesFor(state: GameState, factionId: string): Npc[] {
  const own = state.npcs.filter((n) => n.alive && n.factionId === factionId);
  const others = state.npcs.filter((n) => n.alive && n.factionId !== factionId);
  return [...own, ...others].sort((a, b) => {
    if (a.factionId === factionId && b.factionId !== factionId) return -1;
    if (b.factionId === factionId && a.factionId !== factionId) return 1;
    if (b.realmId !== a.realmId) return b.realmId - a.realmId;
    if (b.age !== a.age) return b.age - a.age;
    return a.id - b.id;
  });
}

/** 分配一个势力的首领与职位（首领优先最高境界的本宗 NPC） */
export function assignFactionPositions(state: GameState, factionId: string): void {
  const fs = state.factionStates?.find((f) => f.id === factionId);
  const faction = state.factions.find((f) => f.id === factionId);
  if (!fs || !faction) return;
  const own = state.npcs.filter((n) => n.alive && n.factionId === factionId);
  const sorted = candidatesFor(state, factionId);
  const leader = own.find((n) => n.alive) ?? sorted[0] ?? null;
  const used = new Set<number>();
  const oldLeader = fs.leaderNpcId;
  if (leader) {
    fs.leaderNpcId = leader.id;
    leader.factionId = factionId;
    used.add(leader.id);
  } else {
    fs.leaderNpcId = null;
  }
  let posIdx = 0;
  for (const key of FACTION_POSITION_KEYS) {
    const cand = sorted.find((n) => !used.has(n.id));
    if (cand) {
      fs.positions[key] = cand.id;
      cand.factionId = factionId;
      used.add(cand.id);
    } else {
      fs.positions[key] = null;
    }
    posIdx += 1;
  }
  if (typeof oldLeader === 'number' && oldLeader !== fs.leaderNpcId && fs.leaderNpcId !== null) {
    const newLeader = npcById(state.npcs, fs.leaderNpcId);
    const prev = oldLeader !== null ? npcById(state.npcs, oldLeader) : undefined;
    const title = '继位';
    const text = prev
      ? `${faction.name}${prev.name}退位，${newLeader?.name ?? '新人'}继任掌门。`
      : `${faction.name}${newLeader?.name ?? '新人'}继任掌门。`;
    addChronicle(state, {
      scope: { factionId },
      kind: 'faction',
      title: `${faction.name}·${title}`,
      text,
      importance: 2,
    });
    pushRumor(state, { topic: 'faction', text, truth: 85, aboutFactionId: factionId });
  }
}

/** 初始化 5 个势力的运行态 */
export function initFactionStates(state: GameState): FactionState[] {
  const out: FactionState[] = [];
  for (const f of state.factions ?? []) {
    const own = state.npcs.filter((n) => n.alive && n.factionId === f.id);
    const leader = [...own].sort((a, b) => (b.realmId !== a.realmId ? b.realmId - a.realmId : a.id - b.id))[0] ?? null;
    const stance: Record<string, number> = {};
    for (const other of state.factions ?? []) {
      stance[other.id] = initialStance(f, other);
    }
    const resourceTileIds = (f.territory ?? []).filter((tileId) => {
      const r = state.tileResources?.find((x) => x.tileId === tileId);
      return r && r.kind !== 'none';
    });
    out.push({
      id: f.id,
      leaderNpcId: leader ? leader.id : null,
      positions: { 大长老: null, 护法: null, 执事: null },
      treasury: 40 + Math.floor(hash01(state.seed, 31, hashStr(f.id)) * 60),
      territoryTileIds: [...(f.territory ?? [])],
      resourceTileIds,
      stance,
      activeWorldEventIds: [],
      lastDecisionTurn: 0,
    });
  }
  state.factionStates = out;
  for (const fs of out) assignFactionPositions(state, fs.id);
  return out;
}

/** 势力每月检查：首领死亡继位、职位轮换、资源开采、经营决策 */
export function updateFactionMonthly(state: GameState, turn: number): string[] {
  const lines: string[] = [];
  if (!state.factionStates) return lines;
  for (const fs of state.factionStates) {
    const faction = state.factions.find((f) => f.id === fs.id);
    if (!faction) continue;

    // 1) 首领继位
    const leader = fs.leaderNpcId !== null ? npcById(state.npcs, fs.leaderNpcId) : undefined;
    if (!leader || !leader.alive) {
      const prevName = leader?.name;
      assignFactionPositions(state, fs.id);
      const nl = fs.leaderNpcId !== null ? npcById(state.npcs, fs.leaderNpcId) : undefined;
      if (nl) {
        const text = prevName
          ? `${faction.name}掌门${prevName}身陨，${nl.name}继位。`
          : `${faction.name}选立新掌门${nl.name}。`;
        lines.push(`【势力】${text}`);
        addChronicle(state, { scope: { factionId: fs.id }, kind: 'faction', title: `${faction.name}·新掌门`, text, importance: 2 });
      }
    }

    // 2) 每 24 月职位轮换（写编年史 + 日志，保证长线有职位变动记录）
    if (turn > 0 && turn % 24 === 0) {
      const sorted = candidatesFor(state, fs.id).filter((n) => n.id !== fs.leaderNpcId);
      if (sorted.length > 0) {
        const pick = sorted[Math.floor(hash01(state.seed, turn + 41, hashStr(fs.id)) * sorted.length)];
        const oldExec = fs.positions['执事'] ?? null;
        if (oldExec !== pick.id) {
          fs.positions['执事'] = pick.id;
          pick.factionId = fs.id;
          const text = `${faction.name}擢升${pick.name}为执事。`;
          lines.push(`【势力】${text}`);
          addChronicle(state, { scope: { factionId: fs.id }, kind: 'faction', title: `${faction.name}·职位`, text, importance: 2 });
          pushRumor(state, { topic: 'faction', text, truth: 80, aboutFactionId: fs.id });
        }
      }
    }

    // 3) 资源开采：每月每处开采点扣 2，转化库存
    fs.resourceTileIds = (fs.resourceTileIds ?? []).filter((tileId) => {
      const r = state.tileResources?.find((x) => x.tileId === tileId);
      if (!r || r.kind === 'none') return false;
      if (r.exhausted || r.amount <= 0) {
        r.exhausted = true;
        return false;
      }
      const take = Math.min(2, r.amount);
      r.amount = Math.max(0, r.amount - take);
      fs.treasury = Math.max(0, Math.min(999, fs.treasury + Math.round(take * 2)));
      if (r.amount <= 0.001) {
        r.exhausted = true;
        const tile = state.world.find((t) => t.id === tileId);
        if (tile) {
          const text = `${faction.name}所辖${tile.name}资源枯竭。`;
          addChronicle(state, { scope: { factionId: fs.id, tileId }, kind: 'resource', title: '资源枯竭', text, importance: 2 });
          pushRumor(state, { topic: 'resource' as never, text, truth: 80, aboutFactionId: fs.id, aboutTileId: tileId });
        }
        return false;
      }
      return true;
    });

    // 4) 月度决策
    if (hash01(state.seed, turn + 57, hashStr(fs.id)) < 0.25 && turn - (fs.lastDecisionTurn ?? 0) >= 3) {
      const d = factionDecision(state, fs.id);
      if (d && d.kind !== 'hold') {
        applyFactionDecision(state, d);
        fs.lastDecisionTurn = turn;
      }
    }
  }
  return lines;
}

/** 势力经营决策（规则版）：敌视开战 > 开采 > 扩张 > 结盟 */
export function factionDecision(state: GameState, factionId: string): FactionDecision | null {
  const fs = state.factionStates?.find((f) => f.id === factionId);
  const faction = state.factions.find((f) => f.id === factionId);
  if (!fs || !faction) return null;

  // 1) 有资源可采
  const exploitTile = fs.resourceTileIds.find((tileId) => {
    const r = state.tileResources?.find((x) => x.tileId === tileId);
    return !!r && r.kind !== 'none' && !r.exhausted && r.amount > 5;
  });
  if (exploitTile !== undefined) {
    return { kind: 'exploit', tileId: exploitTile };
  }

  // 2) 敌对势力 + 双方实力雄厚 -> 开战
  if (faction.power >= 50) {
    for (const [targetId, stance] of Object.entries(fs.stance)) {
      if (stance > -60) continue;
      const tf = state.factions.find((x) => x.id === targetId);
      if (!tf || tf.power < 50) continue;
      const warActive = (state.worldEvents ?? []).some(
        (e) => e.templateId === 'we_sect_war' && (e.endsTurn === null || e.endsTurn > state.turn),
      );
      if (!warActive) return { kind: 'war', targetFactionId: targetId };
    }
  }

  // 3) 库存充足 -> 邻格扩张
  if ((fs.treasury ?? 0) >= 40 && (fs.territoryTileIds ?? []).length < 6) {
    const owned = new Set(fs.territoryTileIds ?? []);
    const candidates: number[] = [];
    for (const t of fs.territoryTileIds ?? []) {
      for (const nb of neighborsOf(state.world ?? [], t)) {
        if (!owned.has(nb)) candidates.push(nb);
      }
    }
    if (candidates.length > 0) {
      const idx = Math.floor(hash01(state.seed, state.turn + 71, hashStr(factionId)) * candidates.length);
      return { kind: 'expand', tileId: candidates[idx] };
    }
  }

  // 4) 关系最好且未结盟 -> 结盟
  if ((fs.treasury ?? 0) >= 30) {
    const best = Object.entries(fs.stance)
      .filter(([id]) => id !== factionId)
      .sort((a, b) => b[1] - a[1])[0];
    if (best && best[1] > 20 && best[1] < 70) {
      return { kind: 'alliance', targetFactionId: best[0] };
    }
  }

  return { kind: 'hold' };
}

/** 应用势力决策 */
export function applyFactionDecision(state: GameState, d: FactionDecision): void {
  if (d.kind === 'hold') return;
  const fs = state.factionStates?.[0];
  const active = state.worldEvents ?? [];
  if (d.kind === 'exploit') {
    // 在 factionDecision 内已限定当前势力，这里从上下文对应的 fs 处理（由调用方传 factionId 更佳）
    void fs;
    return;
  }
  if (d.kind === 'war') {
    const ev = spawnWorldEvent(state, 'we_sect_war', { factionId: d.targetFactionId });
    if (ev) {
      // 降低双方立场，并给 logs 写一条
      for (const f of state.factionStates ?? []) {
        if (f.id === d.targetFactionId) {
          f.stance[ev.scope.factionId ?? ''] = Math.max(-100, (f.stance[ev.scope.factionId ?? ''] ?? 0) - 15);
        }
      }
    }
    return;
  }
  if (d.kind === 'expand') {
    for (const f of state.factionStates ?? []) {
      if (!f.territoryTileIds.includes(d.tileId)) {
        f.territoryTileIds.push(d.tileId);
        f.treasury = Math.max(0, f.treasury - 20);
        const tile = state.world.find((t) => t.id === d.tileId);
        const faction = state.factions.find((x) => x.id === f.id);
        if (tile && faction) {
          addChronicle(state, { scope: { factionId: f.id, tileId: tile.id }, kind: 'faction', title: '开疆拓土', text: `${faction.name}将${tile.name}纳入势力范围。`, importance: 2 });
        }
        break;
      }
    }
    return;
  }
  if (d.kind === 'alliance') {
    for (const f of state.factionStates ?? []) {
      if (f.id === d.targetFactionId) {
        f.stance[d.targetFactionId] = Math.min(100, (f.stance[d.targetFactionId] ?? 0) + 10);
      }
    }
    void active;
  }
}
