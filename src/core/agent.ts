// 万劫问仙 · NPC 自主代理层（P15）
// 需求评估 -> 目标选择 -> 计划生成 -> 分步执行；全部走确定性规则 + hash01，
// 不消耗 rngCounter；结果写入 NPC 状态并返回结构化日志行。
import { hash01, npcById } from './npc';
import { neighborsOf } from './world';
import { addChronicle, pushRumor } from './world-sim';
import type {
  AgentGoal,
  AgentGoalKind,
  AgentMemory,
  AgentNeed,
  AgentPlanStep,
  GameState,
  Npc,
  RelationshipBond,
} from './types';

export const AGENT_MEMORY_MAX = 32;
export const AGENT_MEMORY_IMPORTANT_MAX = 8;
export const RELATIONSHIP_EDGE_MAX = 400;

// ── 记忆写入与检索 ───────────────────────────────────────────

/** 给 NPC 追加一条结构化记忆；超过 32 条时按 保留重要 + 遗忘最旧 淘汰 */
export function addAgentMemory(npc: Npc, mem: Omit<AgentMemory, 'id'>): AgentMemory {
  if (!npc.agentMemories) npc.agentMemories = [];
  // 记忆 id 由既存最大 id 递增，避免模块级计数器破坏可回放确定性
  const nextId = npc.agentMemories.reduce((mx, m) => Math.max(mx, m.id), 0) + 1;
  const full: AgentMemory = { ...mem, id: nextId };
  npc.agentMemories.push(full);
  if (npc.agentMemories.length > AGENT_MEMORY_MAX) {
    let excess = npc.agentMemories.length - AGENT_MEMORY_MAX;
    // 优先淘汰 importance<=3 且最旧的
    const order = npc.agentMemories
      .map((m, i) => ({ m, i }))
      .sort((a, b) => {
        const aImp = a.m.importance >= 4 ? 1 : 0;
        const bImp = b.m.importance >= 4 ? 1 : 0;
        if (aImp !== bImp) return aImp - bImp;
        return a.m.turn - b.m.turn;
      });
    const drop = new Set<number>();
    for (const item of order) {
      if (excess <= 0) break;
      if (item.m.importance >= 4) {
        // 重要记忆最多保留 8 条
        const importantCount = npc.agentMemories.filter((x) => x.importance >= 4).length - drop.size;
        if (importantCount <= AGENT_MEMORY_IMPORTANT_MAX) continue;
      }
      drop.add(item.i);
      excess -= 1;
    }
    npc.agentMemories = npc.agentMemories.filter((_, i) => !drop.has(i));
    // 兜底裁剪到上限
    if (npc.agentMemories.length > AGENT_MEMORY_MAX) {
      npc.agentMemories = npc.agentMemories.slice(npc.agentMemories.length - AGENT_MEMORY_MAX);
    }
  }
  return full;
}

/** 记忆检索：0.5*recency + 0.3*importance/5 + 0.2*relevance */
export function retrieveMemories(
  npc: Npc,
  query: { turn: number; ports?: string[]; subjectNpcId?: number; aboutPlayer?: boolean },
  k = 5,
): AgentMemory[] {
  const mems = npc.agentMemories ?? [];
  if (mems.length === 0) return [];
  const ports = ['memories'];
  void ports;
  const scored = mems.map((m) => {
    const dt = Math.max(0, query.turn - m.turn);
    const recency = Math.exp(-dt / 60);
    const importance = m.importance / 5;
    let relevance = 0.2;
    if (query.aboutPlayer && m.subjectPlayer) relevance = 1;
    else if (query.subjectNpcId !== undefined && m.subjectNpcId === query.subjectNpcId) relevance = 1;
    else if (query.ports && query.ports.length > 0) {
      const hit = query.ports.some((p) => m.text.includes(p) || m.kind === p);
      if (hit) relevance = 0.8;
    }
    return { m, score: 0.5 * recency + 0.3 * importance + 0.2 * relevance };
  });
  scored.sort((a, b) => b.score - a.score || b.m.id - a.m.id);
  return scored.slice(0, k).map((x) => x.m);
}

// ── 关系边 ──────────────────────────────────────────────────

function edgeKey(a: number, b: number): [number, number] {
  return a <= b ? [a, b] : [b, a];
}

export function findEdge(state: GameState, a: number, b: number): RelationshipBond | undefined {
  const [x, y] = edgeKey(a, b);
  return (state.relationshipEdges ?? []).find((e) => e.a === x && e.b === y);
}

export function updateRelationship(
  state: GameState,
  a: number,
  b: number,
  delta: number,
  kindText: string,
): RelationshipBond {
  const [x, y] = edgeKey(a, b);
  if (!state.relationshipEdges) state.relationshipEdges = [];
  let edge = state.relationshipEdges.find((e) => e.a === x && e.b === y);
  if (!edge) {
    edge = {
      a: x,
      b: y,
      trust: 0,
      trustAsym: { a: 0, b: 0 },
      kind: 'stranger',
      sinceTurn: state.turn,
      lastEventTurn: state.turn,
      events: [],
    };
    state.relationshipEdges.push(edge);
  }
  edge.trust = Math.max(-100, Math.min(100, edge.trust + delta));
  edge.lastEventTurn = state.turn;
  edge.events.push({ turn: state.turn, kind: kindText, delta, text: `${kindText}(${delta >= 0 ? '+' : ''}${delta})` });
  if (edge.events.length > 16) edge.events.splice(0, edge.events.length - 16);
  if (delta > 0 && edge.trust >= 60 && edge.kind === 'stranger') edge.kind = 'ally';
  else if (delta > 0 && edge.trust >= 30 && edge.kind === 'stranger') edge.kind = 'friend';
  else if (delta < 0 && edge.trust <= -50 && (edge.kind === 'stranger' || edge.kind === 'friend' || edge.kind === 'ally')) edge.kind = 'rival';
  else if (edge.trust <= -80) edge.kind = 'enemy';
  // 关系边上限 400：淘汰最久未交互的
  if (state.relationshipEdges.length > RELATIONSHIP_EDGE_MAX) {
    state.relationshipEdges.sort((p, q) => p.lastEventTurn - q.lastEventTurn || p.sinceTurn - q.sinceTurn);
    state.relationshipEdges.splice(0, state.relationshipEdges.length - RELATIONSHIP_EDGE_MAX);
  }
  return edge;
}

// ── 需求评估 ────────────────────────────────────────────────

/** 计算 NPC 的 7 项需求 0..1（总和恒为 1，方便归一化选择） */
export function computeNeeds(npc: Npc, state: GameState): Record<AgentNeed, number> {
  const realmId = npc.realmId ?? 0;
  const vitalityRatio = npc.alive ? 1 : 0;
  const lowHp = npc.alive && realmId === 0 ? 0.25 : 0;
  const wealth = Math.max(0, Math.min(1, 1 - Math.min(1, (npc.trust ?? 0) / 100)));
  const statusPressure = npc.factionId ? 0.2 : 0.15;
  const hasAlly = (state.relationshipEdges ?? []).some((e) => (e.a === npc.id || e.b === npc.id) && e.trust >= 30);
  let revenge = 0;
  const enemies = (state.relationshipEdges ?? []).filter((e) => (e.a === npc.id || e.b === npc.id) && e.trust <= -40);
  for (const e of enemies) {
    revenge = Math.max(revenge, Math.min(1, 0.4 + Math.abs(e.trust) / 120));
  }
  const raw = {
    cultivate: 0.35 + Math.min(0.25, realmId * 0.05),
    safety: 0.1 + (npc.age > 60 ? 0.15 : 0) + lowHp,
    wealth: wealth * vitalityRatio,
    status: statusPressure,
    bond: hasAlly ? 0.1 : 0.3,
    revenge,
    rest: npc.alive ? 0.05 : 0,
  };
  const total = Object.values(raw).reduce((s, v) => s + v, 0) || 1;
  const out = {} as Record<AgentNeed, number>;
  for (const k of Object.keys(raw) as AgentNeed[]) out[k] = raw[k] / total;
  return out;
}

/** 根据需求 + 随机扰动选择一项目标 kind */
export function chooseGoalRule(npc: Npc, state: GameState): AgentGoalKind {
  // P18：若对玩家怀有强烈恨意或深恩，优先了结/报答（玩家侧反馈）
  const op = (state.playerOpinions ?? []).find((o) => o.npcId === npc.id);
  if (op) {
    if (op.affinity <= -40 || (op.fear >= 60 && op.affinity < 0)) return 'avenge';
    if (op.affinity >= 55 && hash01(state.seed, state.turn + 61, npc.id) < 0.5) return 'repaid';
  }
  const needs = computeNeeds(npc, state);
  const jitter = (k: AgentNeed) => hash01(state.seed, state.turn + 83, npc.id * 31 + k.length);
  const scores: Array<[AgentNeed, number]> = [
    ['cultivate', needs.cultivate + jitter('cultivate') * 0.12],
    ['safety', needs.safety + jitter('safety') * 0.12],
    ['wealth', needs.wealth + jitter('wealth') * 0.12],
    ['status', needs.status + jitter('status') * 0.12],
    ['bond', needs.bond + jitter('bond') * 0.12],
    ['revenge', needs.revenge + jitter('revenge') * 0.12],
    ['rest', needs.rest + jitter('rest') * 0.12],
  ];
  scores.sort((a, b) => b[1] - a[1]);
  const top = scores[0][0];
  switch (top) {
    case 'cultivate':
      return 'breakthrough';
    case 'safety':
      return 'earn_stones';
    case 'wealth':
      return 'earn_stones';
    case 'status':
      return 'rise_rank';
    case 'bond':
      return 'seek_ally';
    case 'revenge':
      return 'avenge';
    case 'rest':
      return 'explore';
    default:
      return 'breakthrough';
  }
}

/** 为目标生成 2–3 步计划 */
/** 把一条已校验的 NPC 目标写入其 goals（不触碰数值、不耗 RNG）；steps 由规则层生成 */
export function applyNpcGoal(
  state: GameState,
  npcId: number,
  spec: { kind: AgentGoalKind; priority: number; targetNpcId?: number; targetTileId?: number; targetFactionId?: string; rationale?: string },
): AgentGoal | null {
  const npc = state.npcs.find((n) => n.id === npcId);
  if (!npc || !npc.alive) return null;
  if (!npc.goals) npc.goals = [];
  const goal: AgentGoal = {
    id: `g_${npc.id}_ai_${state.turn}`,
    kind: spec.kind,
    priority: Math.max(0, Math.min(1, spec.priority)),
    progress: 0,
    createdTurn: state.turn,
    deadlineTurn: state.turn + 12,
    steps: [],
    ...(spec.targetNpcId !== undefined ? { targetNpcId: spec.targetNpcId } : {}),
    ...(spec.targetTileId !== undefined ? { targetTileId: spec.targetTileId } : {}),
    ...(spec.targetFactionId !== undefined ? { targetFactionId: spec.targetFactionId } : {}),
    ...(spec.rationale ? { rationale: spec.rationale.slice(0, 40) } : {}),
  };
  goal.steps = planNextSteps(npc, goal, state);
  npc.goals = [goal];
  npc.lastPlanTurn = state.turn;
  return goal;
}

export function planNextSteps(npc: Npc, goal: AgentGoal, state: GameState): AgentPlanStep[] {
  const steps: AgentPlanStep[] = [];
  const home = npc.homeTileId ?? npc.locationId;
  const neighbor = neighborsOf(state.world ?? [], home)[0] ?? home;
  switch (goal.kind) {
    case 'breakthrough':
      steps.push({ kind: 'move', target: home, done: false });
      steps.push({ kind: 'cultivate', target: home, done: false });
      break;
    case 'learn_technique':
      steps.push({ kind: 'move', target: neighbor, done: false });
      steps.push({ kind: 'seek_item', target: 'technique', done: false });
      break;
    case 'earn_stones':
      steps.push({ kind: 'move', target: neighbor, done: false });
      steps.push({ kind: 'work', target: neighbor, done: false });
      break;
    case 'seek_ally': {
      const other = state.npcs.find((n) => n.alive && n.id !== npc.id) ?? npc;
      steps.push({ kind: 'move', target: other.locationId, done: false });
      steps.push({ kind: 'social', target: other.id, done: false });
      break;
    }
    case 'avenge': {
      const enemyEdge = (state.relationshipEdges ?? []).find((e) => (e.a === npc.id || e.b === npc.id) && e.trust <= -40);
      const targetId = enemyEdge ? (enemyEdge.a === npc.id ? enemyEdge.b : enemyEdge.a) : undefined;
      const target = targetId !== undefined ? state.npcs.find((n) => n.id === targetId && n.alive) : undefined;
      const op = (state.playerOpinions ?? []).find((o) => o.npcId === npc.id);
      if (!target && op && (op.affinity <= -40 || (op.fear >= 60 && op.affinity < 0))) {
        steps.push({ kind: 'move', target: state.pos, done: false });
        steps.push({ kind: 'fight', target: 'player', done: false });
        break;
      }
      steps.push({ kind: 'move', target: target?.locationId ?? neighbor, done: false });
      steps.push({ kind: 'fight', target: target?.id, done: false });
      break;
    }
    case 'repaid':
      steps.push({ kind: 'move', target: state.pos, done: false });
      steps.push({ kind: 'social', target: 'player', done: false });
      break;
    case 'rise_rank':
      steps.push({ kind: 'move', target: neighbor, done: false });
      steps.push({ kind: 'apply_sect', target: npc.factionId, done: false });
      break;
    case 'explore':
    case 'found_sect':
      steps.push({ kind: 'move', target: neighbor, done: false });
      steps.push({ kind: 'rest', target: neighbor, done: false });
      break;
    case 'raise_disciple': {
      const other = state.npcs.find((n) => n.alive && n.id !== npc.id) ?? npc;
      steps.push({ kind: 'move', target: other.locationId, done: false });
      steps.push({ kind: 'social', target: other.id, done: false });
      break;
    }
    default:
      steps.push({ kind: 'rest', target: home, done: false });
  }
  return steps;
}

/** 当前有效目标（未过期且进度 < 100） */
export function currentGoal(npc: Npc, turn: number): AgentGoal | undefined {
  return (npc.goals ?? [])
    .filter((g) => g.progress < 100 && g.deadlineTurn >= turn)
    .sort((a, b) => b.priority - a.priority)[0];
}

// ── 月度代理推进 ─────────────────────────────────────────────

/** 推进全部 active NPC 的自主行为；返回结构化日志行 */
export function tickAgents(state: GameState, turn: number): string[] {
  const lines: string[] = [];
  for (const npc of state.npcs) {
    if (!npc.alive || (!npc.active && !(state.pos === npc.locationId && npc.met))) continue;
    if (!npc.agentMemories) npc.agentMemories = [];
    if (!npc.goals) npc.goals = [];
    let goal = currentGoal(npc, turn);
    if (!goal || turn - (npc.lastPlanTurn ?? 0) >= 12) {
      const kind = chooseGoalRule(npc, state);
      goal = {
        id: `g_${npc.id}_${turn}`,
        kind,
        priority: 0.5,
        progress: 0,
        createdTurn: turn,
        deadlineTurn: turn + 12,
        steps: [],
      };
      goal.steps = planNextSteps(npc, goal, state);
      npc.goals = [goal];
      npc.lastPlanTurn = turn;
    }

    const step = goal.steps.find((s) => !s.done);
    if (!step) {
      goal.progress = Math.min(100, goal.progress + 25);
      continue;
    }
    step.done = true;
    goal.progress = Math.min(100, goal.progress + 25);

    if (step.kind === 'move') {
      const dest = typeof step.target === 'number' ? step.target : undefined;
      if (dest !== undefined && npc.locationId !== dest) {
        npc.locationId = dest;
        // 到达后按确定性概率向邻格游历
        if (hash01(state.seed, turn + 91, npc.id) < 0.15) {
          const nbs = neighborsOf(state.world ?? [], dest);
          if (nbs.length > 0) {
            npc.locationId = nbs[Math.floor(hash01(state.seed, turn + 93, npc.id) * nbs.length)];
          }
        }
      }
      addAgentMemory(npc, { turn, kind: 'event', subjectPlayer: false, text: '按计划动身赶路。', importance: 1, emotional: 0 });
    } else if (step.kind === 'cultivate') {
      addAgentMemory(npc, { turn, kind: 'event', subjectPlayer: false, text: '静心吐纳，闭关修行。', importance: 1, emotional: 0 });
    } else if (step.kind === 'work') {
      addAgentMemory(npc, { turn, kind: 'event', subjectPlayer: false, text: '奔波生计，积攒灵石。', importance: 1, emotional: 0 });
    } else if (step.kind === 'seek_item') {
      addAgentMemory(npc, { turn, kind: 'event', subjectPlayer: false, text: '寻访机缘，打探功法。', importance: 1, emotional: 0 });
    } else if (step.kind === 'social') {
      if (step.target === 'player') {
        // P18：报答旧恩——登门拜访玩家，留下善意与薄礼
        npc.locationId = state.pos;
        addAgentMemory(npc, { turn, kind: 'favor', subjectPlayer: true, text: `登门向${state.character.name}道谢，愿偿旧恩。`, importance: 3, emotional: 4 });
        const debt = (state.karma ?? []).find((k) => k.kind === '恩' && k.npcId === npc.id && !k.resolved);
        if (debt) debt.dueTurn = Math.min(debt.dueTurn, turn);
        lines.push(`${npc.name}寻上门来，郑重道谢。`);
      } else {
        const otherId = typeof step.target === 'number' ? step.target : undefined;
        const other = otherId !== undefined ? npcById(state.npcs, otherId) : undefined;
        if (other && other.alive && other.id !== npc.id) {
          updateRelationship(state, npc.id, other.id, 5, '交往');
          addAgentMemory(npc, { turn, kind: 'social', subjectNpcId: other.id, subjectPlayer: false, text: `拜访${other.name}，谈天论道。`, importance: 1, emotional: 5 });
        }
      }
    } else if (step.kind === 'fight') {
      if (step.target === 'player' && !state.dead) {
        // P18：寻仇——对玩家下手，轻则胁迫灵石，重则伤人
        const c = state.character;
        const gap = npc.realmId - c.realmId;
        const roll = hash01(state.seed, turn + 41, npc.id * 17 + 3);
        if (gap >= 1 || roll < 0.45) {
          const dmg = Math.min(c.hp - 1, 8 + Math.max(0, gap) * 6 + Math.floor(hash01(state.seed, turn + 43, npc.id) * 8));
          if (dmg > 0) c.hp -= dmg;
          c.heartDemon = Math.min(100, c.heartDemon + 3);
          const loss = Math.min(c.spiritStones, 5 + Math.floor(hash01(state.seed, turn + 47, npc.id) * 8));
          c.spiritStones -= loss;
          addAgentMemory(npc, { turn, kind: 'betrayal', subjectPlayer: true, text: `寻到${c.name}报仇，将其打伤。`, importance: 4, emotional: -6 });
          lines.push(`${npc.name}寻上门来寻仇，你负伤而归（气血 -${dmg}，灵石 -${loss}，心魔 +3）。`);
        } else {
          addAgentMemory(npc, { turn, kind: 'betrayal', subjectPlayer: true, text: `寻${state.character.name}报仇未果，只得暂退。`, importance: 3, emotional: -4 });
          lines.push(`${npc.name}前来寻仇，被你击退。`);
        }
        npc.grudge = Math.max(0, npc.grudge - 10);
      } else {
        const targetId = typeof step.target === 'number' ? step.target : undefined;
        const target = targetId !== undefined ? npcById(state.npcs, targetId) : undefined;
        if (target && target.alive && target.id !== npc.id) {
          updateRelationship(state, npc.id, target.id, -10, '冲突');
          addAgentMemory(npc, { turn, kind: 'betrayal', subjectNpcId: target.id, subjectPlayer: false, text: `与${target.name}爆发冲突。`, importance: 3, emotional: -10 });
        }
      }
    } else if (step.kind === 'apply_sect') {
      const factionId = typeof step.target === 'string' ? step.target : (npc.factionId ?? undefined);
      if (factionId) {
        addAgentMemory(npc, { turn, kind: 'event', subjectPlayer: false, text: '向宗门递上名帖，谋求晋升。', importance: 1, emotional: 0 });
      }
    } else if (step.kind === 'rest') {
      addAgentMemory(npc, { turn, kind: 'event', subjectPlayer: false, text: '暂歇片刻，养精蓄锐。', importance: 1, emotional: 0 });
    }

    if (goal.progress >= 100) {
      goal.progress = 100;
      // 完成时的成果与日志
      if (goal.kind === 'breakthrough' || goal.kind === 'seek_ally' || goal.kind === 'avenge' || goal.kind === 'earn_stones' || goal.kind === 'repaid') {
        const text = `${npc.name}完成了${goalLabel(goal.kind)}。`;
        lines.push(`【代理】${text}`);
        addChronicle(state, { scope: { npcIds: [npc.id] }, kind: 'npc', title: goalLabel(goal.kind), text, importance: 1 });
        if (npc.active) pushRumor(state, { topic: 'npc', text, truth: 75, aboutNpcId: npc.id });
      }
    }
  }
  return lines;
}

function goalLabel(kind: AgentGoalKind): string {
  switch (kind) {
    case 'breakthrough': return '闭关突破';
    case 'learn_technique': return '参悟功法';
    case 'earn_stones': return '积攒灵石';
    case 'seek_ally': return '结交同道';
    case 'avenge': return '了结仇怨';
    case 'rise_rank': return '谋求晋升';
    case 'explore': return '外出游历';
    case 'found_sect': return '开宗立派';
    case 'raise_disciple': return '收徒传道';
    case 'repaid': return '报答旧恩';
    default: return '修行';
  }
}

/** 将旧 memories 同步/映射到 agentMemories（用于已有存档/新 NPC 初始化） */
export function mirrorMemories(npc: Npc): void {
  if (!npc.agentMemories) npc.agentMemories = [];
  // 保证初始有至少一条记忆便于检索
  if (npc.agentMemories.length === 0 && npc.memories && npc.memories.length > 0) {
    for (const m of npc.memories.slice(-8)) {
      addAgentMemory(npc, {
        turn: m.turn,
        kind: m.weight >= 3 ? 'betrayal' : 'social',
        subjectPlayer: true,
        text: m.text,
        importance: m.weight >= 3 ? 4 : m.weight >= 2 ? 3 : 2,
        emotional: m.weight,
      });
    }
  }
}

