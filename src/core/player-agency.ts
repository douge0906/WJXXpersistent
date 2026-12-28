// 万劫问仙 · 玩家侧反馈与涟漪（P18）
// NPC 记住玩家、评价玩家；玩家的关键行为在世界里扩散并回来找玩家。
// 全部走确定性规则 + hash01，不消耗 rngCounter；状态进入回放指纹。
import { hash01, npcById } from './npc';
import { addAgentMemory } from './agent';
import { pushRumor } from './world-sim';
import type { GameState, Npc, PlayerOpinion, Ripple, RippleKind } from './types';

export const RIPPLE_MAX = 48;
export const RIPPLE_MAX_HOPS = 2;
export const RIPPLE_SPREAD_PROB = 0.4;
export const RIPPLE_TTL_MONTHS = 6;
export const KIN_AVENGE_PROB = 0.6;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** 取得（必要时创建）某 NPC 对玩家的评价条目 */
export function opinionOf(state: GameState, npcId: number): PlayerOpinion {
  if (!state.playerOpinions) state.playerOpinions = [];
  let op = state.playerOpinions.find((o) => o.npcId === npcId);
  if (!op) {
    op = { npcId, affinity: 0, respect: 0, fear: 0, lastUpdatedTurn: state.turn };
    state.playerOpinions.push(op);
  }
  return op;
}

/** 读取已有评价（不创建），供 UI 只读展示 */
export function peekOpinion(state: GameState, npcId: number): PlayerOpinion | undefined {
  return (state.playerOpinions ?? []).find((o) => o.npcId === npcId);
}

/**
 * 根据 NPC 账本（trust/grudge/gratitude）与涉及玩家的记忆，重算对玩家的三轴评价。
 * affinity ∈ [-100,100]，respect ∈ [0,100]，fear ∈ [0,100]。
 */
export function evaluatePlayer(state: GameState, npcId: number): PlayerOpinion {
  const npc = npcById(state.npcs, npcId);
  const op = opinionOf(state, npcId);
  if (!npc) return op;
  const c = state.character;
  // 涉及玩家的记忆情绪 → 好感偏移（±12 以内）
  let memBias = 0;
  let hostileMem = 0;
  for (const m of npc.agentMemories ?? []) {
    if (!m.subjectPlayer) continue;
    memBias += m.emotional * 1.2;
    if (m.emotional <= -2) hostileMem += 1;
  }
  memBias = clamp(memBias, -12, 12);
  const affinity = clamp(
    Math.round(npc.trust * 0.5 + npc.gratitude * 0.5 - npc.grudge * 0.8 + memBias),
    -100,
    100,
  );
  const realmGap = c.realmId - npc.realmId;
  const respect = clamp(
    Math.round(18 + c.realmId * 10 + Math.max(0, realmGap) * 8 + Math.min(20, state.stats.breakthroughs * 4)),
    0,
    100,
  );
  const fear = clamp(Math.round(npc.grudge * 1.2 + hostileMem * 6), 0, 100);
  op.affinity = affinity;
  op.respect = respect;
  op.fear = fear;
  op.lastUpdatedTurn = state.turn;
  npc.opinionOfPlayer = affinity;
  return op;
}

/** 看法标签：畏惧 / 敌视 / 亲近 / 尊敬 / 冷淡 / 平常 */
export function opinionLabel(op: Pick<PlayerOpinion, 'affinity' | 'respect' | 'fear'>): string {
  if (op.fear >= 60 && op.affinity < 20) return '畏惧';
  if (op.affinity <= -40) return '敌视';
  if (op.affinity >= 30) return '亲近';
  if (op.respect >= 60) return '尊敬';
  if (op.affinity < 0) return '冷淡';
  return '平常';
}

/** 最近一条涉及玩家的记忆（供社交面板展示） */
export function latestPlayerMemory(npc: Npc): string | undefined {
  const mems = (npc.agentMemories ?? []).filter((m) => m.subjectPlayer);
  return mems.length > 0 ? mems[mems.length - 1].text : undefined;
}

/** 由 affinity 推导态度 tone */
export function toneOf(op: PlayerOpinion): 'warm' | 'neutral' | 'cold' | 'hostile' {
  if (op.affinity <= -40 || (op.fear >= 60 && op.affinity < 0)) return 'hostile';
  if (op.affinity >= 30) return 'warm';
  if (op.affinity < 0) return 'cold';
  return 'neutral';
}

/** 求助成功率的亲和加成（百分点）：亲近 +15，有好感 +8，敌视 -25，冷淡 -10 */
export function askHelpBonus(op: PlayerOpinion): number {
  if (op.affinity <= -30) return -25;
  if (op.affinity >= 40) return 15;
  if (op.affinity >= 20) return 8;
  if (op.affinity < 0) return -10;
  return 0;
}

/** 交谈信任增量倍率：亲近 1.5，冷淡 0.5，敌视 0 */
export function talkTrustScale(op: PlayerOpinion): number {
  if (op.affinity <= -40) return 0;
  if (op.affinity >= 30) return 1.5;
  if (op.affinity < 0) return 0.5;
  return 1;
}

export interface Reaction {
  ok: boolean;
  tone: 'warm' | 'neutral' | 'cold' | 'hostile';
  line: string;
  modifiers: string[];
  /** 畏惧隐忍：挑衅时对方不敢应战，改为隐忍记恨 */
  cower?: boolean;
}

/** 社交相互作用前的「对方如何看你」判定 */
export function npcReactsToPlayer(
  state: GameState,
  npcId: number,
  action: 'talk' | 'gift' | 'askHelp' | 'pact' | 'provoke',
): Reaction {
  const npc = npcById(state.npcs, npcId);
  if (!npc || !npc.alive) return { ok: false, tone: 'cold', line: '', modifiers: [] };
  const op = evaluatePlayer(state, npcId);
  const tone = toneOf(op);
  const modifiers: string[] = [];
  const label = opinionLabel(op);

  switch (action) {
    case 'askHelp': {
      if (op.affinity <= -30) {
        modifiers.push('敌视：求助被拒');
        return {
          ok: false,
          tone: 'hostile',
          line: `${npc.name}冷冷瞥了你一眼，拂袖而去，半句话也不肯多说。`,
          modifiers,
        };
      }
      const bonus = askHelpBonus(op);
      if (bonus > 0) modifiers.push(`亲近加成 +${bonus}%`);
      else if (bonus < 0) modifiers.push(`冷淡减值 ${bonus}%`);
      const line =
        tone === 'warm'
          ? `${npc.name}见是你来，神色温和，愿意出手相助。`
          : tone === 'cold'
            ? `${npc.name}不咸不淡地应了一声。`
            : `${npc.name}沉吟片刻。`;
      return { ok: true, tone, line, modifiers };
    }
    case 'talk': {
      const scale = talkTrustScale(op);
      if (scale > 1) modifiers.push('亲近：信任 +50%');
      if (scale < 1 && scale > 0) modifiers.push('冷淡：信任减半');
      if (scale === 0) modifiers.push('敌视：话不投机');
      return { ok: true, tone, line: `${npc.name}对你的看法：${label}。`, modifiers };
    }
    case 'gift': {
      if (op.affinity >= 30) modifiers.push('亲近：信任额外 +2');
      if (op.affinity <= -30) modifiers.push('敌视：薄礼难消前嫌');
      return { ok: true, tone, line: `${npc.name}默默收下了你的灵石。`, modifiers };
    }
    case 'pact': {
      if (op.affinity <= -30) {
        modifiers.push('敌视：对方拒绝立约');
        return { ok: false, tone: 'hostile', line: `${npc.name}冷笑一声：“与你立约？不必了。”`, modifiers };
      }
      if (op.affinity >= 40) modifiers.push('亲近：信任额外 +4');
      return { ok: true, tone, line: `${npc.name}郑重与你击掌为誓。`, modifiers };
    }
    case 'provoke': {
      if (op.fear >= 60) {
        modifiers.push('畏惧：隐忍记恨');
        return {
          ok: true,
          tone: 'hostile',
          cower: true,
          line: `${npc.name}攥紧了拳，却终究不敢出声，只将恨意咽回肚里。`,
          modifiers,
        };
      }
      if (op.affinity <= -30) modifiers.push('敌视：新仇旧怨一并爆发');
      return { ok: true, tone, line: `${npc.name}脸色一沉。`, modifiers };
    }
  }
}

/** 玩家行为涟漪：写入队列，随后每月由 tickRipples 消费扩散 */
export function recordRipple(
  state: GameState,
  ripple: {
    kind: RippleKind;
    text: string;
    targetNpcId?: number;
    tileId?: number;
    sectId?: string;
    severity?: 1 | 2 | 3;
  },
): Ripple {
  if (!Array.isArray(state.rippleQueue)) state.rippleQueue = [];
  const nextId = state.rippleQueue.reduce((mx, r) => Math.max(mx, r.id), 0) + 1;
  const full: Ripple = {
    id: nextId,
    turn: state.turn,
    kind: ripple.kind,
    text: ripple.text,
    targetNpcId: ripple.targetNpcId,
    tileId: ripple.tileId ?? state.pos,
    sectId: ripple.sectId ?? state.character.sectId ?? undefined,
    severity: ripple.severity ?? 1,
    hops: 0,
    spreadTo: [],
  };
  state.rippleQueue.push(full);
  state.stats.ripplesRecorded = (state.stats.ripplesRecorded ?? 0) + 1;
  if (state.rippleQueue.length > RIPPLE_MAX) state.rippleQueue.splice(0, state.rippleQueue.length - RIPPLE_MAX);
  return full;
}

function assignAvengeGoal(state: GameState, npc: Npc, why: string): void {
  if (!npc.goals) npc.goals = [];
  const active = npc.goals.find((g) => g.kind === 'avenge' && g.progress < 100 && g.deadlineTurn >= state.turn);
  if (active) return;
  const goal = {
    id: `g_${npc.id}_avenge_${state.turn}`,
    kind: 'avenge' as const,
    targetPlayer: true,
    priority: 0.9,
    progress: 0,
    createdTurn: state.turn,
    deadlineTurn: state.turn + 12,
    steps: [
      { kind: 'move' as const, target: state.pos, done: false },
      { kind: 'fight' as const, target: 'player', done: false },
    ],
  };
  npc.goals = [goal];
  npc.lastPlanTurn = state.turn;
  addAgentMemory(npc, {
    turn: state.turn,
    kind: 'betrayal',
    subjectPlayer: true,
    text: why,
    importance: 4,
    emotional: -5,
  });
}

/** 挑衅涟漪扩散到被挑衅者的亲友：60% 萌生复仇目标，其余冷眼记下 */
function spreadProvokeToKin(state: GameState, r: Ripple): void {
  if (r.kind !== 'provoke' || r.targetNpcId === undefined) return;
  const target = npcById(state.npcs, r.targetNpcId);
  if (!target) return;
  for (const edge of state.relationshipEdges ?? []) {
    if (edge.a !== target.id && edge.b !== target.id) continue;
    if (edge.trust < 40) continue;
    const kinId = edge.a === target.id ? edge.b : edge.a;
    const kin = npcById(state.npcs, kinId);
    if (!kin || !kin.alive) continue;
    if (r.spreadTo.includes(kin.id)) continue;
    const roll = hash01(state.seed, r.id * 19 + kin.id * 7, state.turn);
    r.spreadTo.push(kin.id);
    if (roll < KIN_AVENGE_PROB) {
      assignAvengeGoal(state, kin, `听闻${state.character.name}羞辱了${target.name}，誓要为其讨回公道。`);
      state.stats.rippleHeard = (state.stats.rippleHeard ?? 0) + 1;
      pushRumor(state, { topic: 'npc', text: `${kin.name}扬言要替${target.name}向${state.character.name}讨说法。`, truth: 70, aboutNpcId: kin.id });
    } else {
      kin.grudge = Math.min(100, kin.grudge + 6);
      addAgentMemory(kin, {
        turn: state.turn,
        kind: 'rumor',
        subjectPlayer: true,
        text: `冷眼旁观：${state.character.name}羞辱了${target.name}，此人不可深交。`,
        importance: 3,
        emotional: -3,
      });
    }
  }
}

/** 每月消费涟漪队列：同格/同宗/涉事 NPC 以 40%×(0.5^跳数) 得知并写入传闻记忆 */
export function tickRipples(state: GameState, turn: number): string[] {
  const lines: string[] = [];
  const queue = state.rippleQueue ?? [];
  if (queue.length === 0) return lines;
  const keep: Ripple[] = [];
  for (const r of queue) {
    if (r.hops === 0) spreadProvokeToKin(state, r);
    if (turn - r.turn > RIPPLE_TTL_MONTHS) continue;
    const prob = RIPPLE_SPREAD_PROB * Math.pow(0.5, r.hops);
    for (const npc of state.npcs) {
      if (!npc.alive || !npc.active) continue;
      if (r.spreadTo.includes(npc.id)) continue;
      const involved = r.targetNpcId === npc.id;
      const sameTile = npc.locationId === (r.tileId ?? state.pos);
      const sameSect = !!r.sectId && npc.factionId === r.sectId;
      if (!involved && !sameTile && !sameSect) continue;
      const chance = sameSect || sameTile ? Math.max(prob, 0.4) : prob;
      const roll = hash01(state.seed, turn + r.id * 17, npc.id * 31 + 5);
      if (!involved && roll >= chance) continue;
      r.spreadTo.push(npc.id);
      addAgentMemory(npc, {
        turn,
        kind: 'rumor',
        subjectPlayer: true,
        text: `听闻：${r.text}`,
        importance: r.severity >= 2 ? 3 : 2,
        emotional: r.kind === 'provoke' || r.kind === 'battle_lose' || r.kind === 'sect_leave' ? -2 : 1,
      });
      if (involved && (r.kind === 'provoke' || r.kind === 'battle_lose')) {
        npc.grudge = Math.min(100, npc.grudge + 8);
      }
      if (involved && (r.kind === 'sect_join' || r.kind === 'breakthrough' || r.kind === 'battle_win')) {
        npc.trust = Math.min(100, npc.trust + 2);
      }
      state.stats.rippleHeard = (state.stats.rippleHeard ?? 0) + 1;
      pushRumor(state, {
        topic: 'player',
        text: `${npc.name}听说了${state.character.name}的事：${r.text}`,
        truth: 70,
        aboutNpcId: npc.id,
      });
      lines.push(`${npc.name}听说了你的事：${r.text}`);
    }
    r.hops += 1;
    if (r.hops <= RIPPLE_MAX_HOPS) keep.push(r);
  }
  state.rippleQueue = keep;
  return lines;
}

/** 涟漪区展示用摘要（供世界志/调试） */
export function activeRipples(state: GameState): Ripple[] {
  return [...(state.rippleQueue ?? [])];
}
