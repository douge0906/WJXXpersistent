// 万劫问仙 · AI 运行时编排（P19）
// 铁律：AI 只提案，不直接改状态。所有在线输出必须经 validator 校验，再经预算闸门，
// 任何失败/超时/非法输出一律回落到本地规则（返回 status:'fallback'，永不抛出、不改 GameState）。
import { loadSettings } from '../core/save';
import type { AgentGoal, AgentGoalKind, GameSettings, GameState } from '../core/types';
import { budgetSummary, checkBudget, recordBudgetCall, type BudgetLimits } from './budget';
import { buildEventPrompt, buildNpcPlanPrompt, buildNpcPlanBatchPrompt, buildWorldPrompt, buildDialoguePrompt, buildWorldNarrativePrompt } from './prompts';
import { createProvider, generateWithTimeout, sanitizeEndpoint, type AIProvider, type ProviderKind } from './providers';
import { registerProposal, pruneProposals, type ProposalIssue } from './proposal';
import { applyWorldProposal } from '../core/world-sim';
import { applyNpcGoal, chooseGoalRule } from '../core/agent';
import {
  validateEnvelope,
  validateNpcPlan,
  validateNpcPlanBatch,
  validateWorldProposal,
  validateDialogueText,
  validateWorldNarrative,
  type NpcPlanBatchValidated,
  type NpcPlanValidated,
  type ValidationResult,
  type WorldProposalValidated,
} from './validator';

export interface RuntimeOutcome<T> {
  status: 'ok' | 'fallback';
  value?: T;
  reason?: string;
  issues?: ProposalIssue[];
}

export interface RuntimeDeps {
  settings?: Pick<GameSettings, 'aiMode' | 'aiEndpoint' | 'aiModel' | 'aiBudgetPerTurn' | 'aiDailyCallCap' | 'aiProposalEnabled'>;
  provider?: AIProvider;
  timeoutMs?: number;
  now?: number;
  /** 测试用：绕过真实 localStorage 预算状态（返回 ok=true 且不写存储） */
  skipBudget?: boolean;
}

function limitsOf(st: RuntimeDeps['settings'] & {}): BudgetLimits {
  return { aiBudgetPerTurn: st.aiBudgetPerTurn ?? 2, aiDailyCallCap: st.aiDailyCallCap ?? 60 };
}

/** 读取当前设置里的 AI 配置（不触碰 GameState） */
export function resolveAiConfig(settings?: RuntimeDeps['settings']): {
  enabled: boolean;
  mode: ProviderKind;
  endpoint: string;
  model: string;
  online: boolean;
} {
  const s = settings ?? loadSettings();
  const mode = (s.aiMode ?? 'rule') as ProviderKind;
  const endpoint = sanitizeEndpoint(s.aiEndpoint);
  const online = s.aiProposalEnabled !== false && mode !== 'rule' && endpoint.length > 0;
  return { enabled: s.aiProposalEnabled !== false, mode, endpoint, model: s.aiModel ?? '', online };
}

/** 构造 provider：显式传入优先，否则按设置创建（非法配置回落 RuleProvider） */
export function providerFor(deps: RuntimeDeps = {}, state?: GameState): AIProvider {
  if (deps.provider) return deps.provider;
  const s = deps.settings ?? loadSettings();
  const aiEnabled = state?.replayOrigin ? state.replayOrigin.aiEnabled : s.aiProposalEnabled !== false;
  if (!aiEnabled) return createProvider({ mode: 'rule' });
  return createProvider({ mode: s.aiMode ?? 'rule', endpoint: s.aiEndpoint, model: s.aiModel });
}

function canCall(provider: AIProvider, turn: number, deps: RuntimeDeps): { ok: boolean; reason?: string } {
  if (!provider.online) return { ok: false, reason: '离线规则模式（RuleProvider）' };
  if (deps.skipBudget) return { ok: true };
  const s = deps.settings ?? loadSettings();
  const chk = checkBudget(limitsOf(s), turn, deps.now);
  return chk.ok ? { ok: true } : { ok: false, reason: chk.reason };
}

function afterCall(deps: RuntimeDeps, turn: number): void {
  if (deps.skipBudget) return;
  recordBudgetCall(turn, deps.now);
}

/**
 * 提议一条事件模板：预算闸门 → 提示词 → provider → validator → 入已校验提案池。
 * 返回 status:'ok' 时提案已入池且进入 engine 候选；任何失败返回 fallback，状态完全不变。
 */
export async function proposeEvent(state: GameState, deps: RuntimeDeps = {}): Promise<RuntimeOutcome<{ templateId: string }>> {
  const provider = providerFor(deps, state);
  const gate = canCall(provider, state.turn, deps);
  if (!gate.ok) return { status: 'fallback', reason: gate.reason };
  const tile = state.world?.[state.pos ?? 0];
  const prompt = buildEventPrompt({
    realmId: state.character.realmId,
    age: state.character.age,
    tileType: tile?.type ?? 'wild',
    spiritStones: state.character.spiritStones,
    heartDemon: state.character.heartDemon,
    recentTitles: (state.recentEvents ?? []).slice(-6),
  });
  const raw = await generateWithTimeout(provider, { ...prompt, maxTokens: 600 }, deps.timeoutMs ?? 8000);
  if (raw === null || raw === undefined) return { status: 'fallback', reason: '请求失败或超时' };
  afterCall(deps, state.turn);
  const res = validateEnvelope({ kind: 'event', payload: raw }, {});
  if (!res.ok || res.kind !== 'event' || !res.value || res.value.kind !== 'event') {
    return { status: 'fallback', reason: '校验未通过', issues: res.issues };
  }
  const out = registerProposal(res.value.template, { source: 'ai', createdTurn: state.turn });
  if (!out.accepted) return { status: 'fallback', reason: '入池被拒', issues: out.issues };
  return { status: 'ok', value: { templateId: out.templateId! } };
}

/** 提议一个 NPC 下一步目标（只返回校验后的计划，不直接改状态） */
export async function proposeNpcPlan(
  state: GameState,
  npcId: number,
  deps: RuntimeDeps = {},
): Promise<RuntimeOutcome<NpcPlanValidated>> {
  const npc = state.npcs.find((n) => n.id === npcId);
  if (!npc || !npc.alive) return { status: 'fallback', reason: 'NPC 不存在或已故' };
  const provider = providerFor(deps, state);
  const gate = canCall(provider, state.turn, deps);
  if (!gate.ok) return { status: 'fallback', reason: gate.reason };
  const prompt = buildNpcPlanPrompt({
    npcName: npc.name,
    npcRole: npc.role,
    trait: npc.trait,
    realmId: npc.realmId,
    locationId: npc.locationId,
    alive: npc.alive,
    memories: (npc.agentMemories ?? []).slice(-4).map((m) => m.text),
    goals: (npc.goals ?? []).map((g) => g.kind),
  });
  const raw = await generateWithTimeout(provider, { ...prompt, maxTokens: 200 }, deps.timeoutMs ?? 8000);
  if (raw === null || raw === undefined) return { status: 'fallback', reason: '请求失败或超时' };
  afterCall(deps, state.turn);
  const res: ValidationResult<NpcPlanValidated> = (() => {
    const env = validateEnvelope(raw, { npcId, state });
    if (env.ok && env.value) return env as ValidationResult<NpcPlanValidated>;
    // 信封可能是裸目标对象（无 kind 字段时补一次直接校验）
    return validateNpcPlan(raw, { npcId, state });
  })();
  if (!res.ok || !res.value) return { status: 'fallback', reason: '校验未通过', issues: res.issues };
  return { status: 'ok', value: res.value };
}

/** 批量提议 1-3 个不同活跃 NPC 的下一步目标（单次调用、逐项校验，不直接改状态） */
export async function proposeNpcPlanBatch(
  state: GameState,
  deps: RuntimeDeps = {},
  candidateIds?: readonly number[],
  maxPlans = 3,
): Promise<RuntimeOutcome<NpcPlanBatchValidated>> {
  const active = (state.npcs ?? []).filter((n) => n.alive && n.active);
  const pool = candidateIds && candidateIds.length > 0
    ? active.filter((n) => candidateIds.includes(n.id))
    : active;
  if (pool.length === 0) return { status: 'fallback', reason: '无活跃 NPC' };
  const provider = providerFor(deps, state);
  const gate = canCall(provider, state.turn, deps);
  if (!gate.ok) return { status: 'fallback', reason: gate.reason };
  // 确定性挑选待规划 NPC：优先目标到期/无目标者，最多 maxPlans 位
  const picked = [...pool]
    .sort((a, b) => {
      const aDue = !a.goals || a.goals.length === 0 || (a.goals[0]?.deadlineTurn ?? 0) <= state.turn + 2 ? 0 : 1;
      const bDue = !b.goals || b.goals.length === 0 || (b.goals[0]?.deadlineTurn ?? 0) <= state.turn + 2 ? 0 : 1;
      if (aDue !== bDue) return aDue - bDue;
      return hash01Local(state.seed, state.turn, a.id) - hash01Local(state.seed, state.turn, b.id);
    })
    .slice(0, Math.min(3, Math.max(1, maxPlans)));
  const prompt = buildNpcPlanBatchPrompt({
    npcs: picked.map((n) => ({
      id: n.id,
      name: n.name,
      role: n.role,
      trait: n.trait,
      factionName: state.factions?.find((f) => f.id === n.factionId)?.name,
      realmId: n.realmId,
      locationName: state.world?.[n.locationId]?.name,
      memories: (n.agentMemories ?? []).slice(-3).map((m) => m.text),
      goals: (n.goals ?? []).slice(0, 3).map((g) => g.kind),
      trust: n.trust,
    })),
    worldSummary: (state.worldEvents ?? [])
      .filter((e) => e.endsTurn === null || e.endsTurn > state.turn)
      .map((e) => e.title)
      .slice(0, 3)
      .join('、') || '四方暂无大异象',
  });
  const raw = await generateWithTimeout(provider, { ...prompt, maxTokens: 520 }, deps.timeoutMs ?? 8000);
  if (raw === null || raw === undefined) return { status: 'fallback', reason: '请求失败或超时' };
  afterCall(deps, state.turn);
  const res = validateNpcPlanBatch(raw, { state, candidateIds: picked.map((n) => n.id), maxPlans: picked.length });
  if (!res.ok || !res.value) return { status: 'fallback', reason: '校验未通过', issues: res.issues };
  return { status: 'ok', value: res.value };
}

/** 批量写入校验后的 NPC 目标（逐项再经 applyNpcPlan 二次复核；任一失败则整批放弃） */
export function applyNpcPlanBatch(state: GameState, batch: NpcPlanBatchValidated): { applied: number } | null {
  if (!batch || !Array.isArray(batch.plans) || batch.plans.length === 0) return null;
  // 先整批复核，任何一项不合法都不写入，避免部分落账
  const seen = new Set<number>();
  for (const plan of batch.plans) {
    if (seen.has(plan.npcId)) return null;
    seen.add(plan.npcId);
    const npc = state.npcs.find((n) => n.id === plan.npcId);
    if (!npc || !npc.alive || !npc.active) return null;
    const check = validateNpcPlan(
      {
        kind: plan.goal.kind,
        priority: plan.goal.priority,
        rationale: plan.goal.rationale,
        ...(plan.goal.targetNpcId !== undefined ? { targetNpcId: plan.goal.targetNpcId } : {}),
        ...(plan.goal.targetTileId !== undefined ? { targetTileId: plan.goal.targetTileId } : {}),
        ...(plan.goal.targetFactionId !== undefined ? { targetFactionId: plan.goal.targetFactionId } : {}),
      },
      { npcId: plan.npcId, state },
    );
    if (!check.ok) return null;
  }
  let applied = 0;
  for (const plan of batch.plans) {
    const goal = applyNpcPlan(state, plan);
    if (!goal) return null;
    applied += 1;
  }
  return { applied };
}

/** P22：在线对话台词（只展示，不改数值/状态；失败或校验不通过回落 null 交由离线模板） */
export async function generateDialogueLine(
  state: GameState,
  npcId: number,
  scene: { title: string; body: string },
  action: string | undefined,
  deps: RuntimeDeps = {},
): Promise<string | null> {
  const npc = state.npcs.find((n) => n.id === npcId);
  if (!npc) return null;
  const provider = providerFor(deps, state);
  const gate = canCall(provider, state.turn, deps);
  if (!gate.ok) return null;
  const prompt = buildDialoguePrompt({
    npc: {
      id: npc.id, name: npc.name, role: npc.role, trait: npc.trait,
      factionName: state.factions?.find((f) => f.id === npc.factionId)?.name,
      trust: npc.trust, grudge: npc.grudge,
    },
    sceneTitle: scene.title,
    sceneBody: scene.body,
    memories: (npc.memories ?? []).slice(-5).map((m) => m.text),
    action,
  });
  const raw = await generateWithTimeout(provider, { ...prompt, maxTokens: 180 }, deps.timeoutMs ?? 8000);
  if (raw === null || raw === undefined) return null;
  afterCall(deps, state.turn);
  let text: unknown = raw;
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    text = obj.text ?? obj.line ?? obj.body ?? null;
  }
  const checked = validateDialogueText(text);
  return checked.ok && checked.value ? checked.value.text : null;
}

/** P22：在线世界叙事润色（只写展示态/编年史文本，不触碰数值；失败返回 null 回落原文） */
export async function generateWorldNarrative(
  state: GameState,
  entry: { kind: string; title: string; text: string; reason?: string },
  deps: RuntimeDeps = {},
): Promise<string | null> {
  const provider = providerFor(deps, state);
  const gate = canCall(provider, state.turn, deps);
  if (!gate.ok) return null;
  const prompt = buildWorldNarrativePrompt({ ...entry, turn: state.turn });
  const raw = await generateWithTimeout(provider, { ...prompt, maxTokens: 200 }, deps.timeoutMs ?? 8000);
  if (raw === null || raw === undefined) return null;
  afterCall(deps, state.turn);
  const checked = validateWorldNarrative(raw);
  return checked.ok && checked.value ? checked.value.text : null;
}

/** 提议一次世界异象（只从现有模板白名单选择，不携带数值效果） */
export async function proposeWorld(state: GameState, deps: RuntimeDeps = {}): Promise<RuntimeOutcome<WorldProposalValidated>> {
  const provider = providerFor(deps, state);
  const gate = canCall(provider, state.turn, deps);
  if (!gate.ok) return { status: 'fallback', reason: gate.reason };
  const prompt = buildWorldPrompt({
    turn: state.turn,
    activeEvents: (state.worldEvents ?? []).filter((e) => e.endsTurn === null || e.endsTurn > state.turn).map((e) => e.title),
    regionQi: [0, 1, 2, 3].map((r) => {
      const t = (state.qiTides ?? []).find((q) => q.regionId === r);
      return t ? t.intensity : 50;
    }),
    factionNames: (state.factions ?? []).map((f) => f.name),
    validTemplateIds: (await import('./validator')).WORLD_EVENT_IDS as string[],
  });
  const raw = await generateWithTimeout(provider, { ...prompt, maxTokens: 200 }, deps.timeoutMs ?? 8000);
  if (raw === null || raw === undefined) return { status: 'fallback', reason: '请求失败或超时' };
  afterCall(deps, state.turn);
  const res = (() => {
    const env = validateEnvelope(raw, {});
    if (env.ok && env.value) return env as ValidationResult<WorldProposalValidated>;
    return validateWorldProposal(raw);
  })();
  if (!res.ok || !res.value) return { status: 'fallback', reason: '校验未通过', issues: res.issues };
  return { status: 'ok', value: res.value };
}

/** 把校验后的 NPC 目标计划写入 NPC 结构化目标（不触碰数值、不耗 RNG） */
export function applyNpcPlan(state: GameState, plan: NpcPlanValidated): AgentGoal | null {
  // 规则层二次复核：目标必须仍在白名单内，且引用的 NPC/势力/地格仍然合法
  const check = validateNpcPlan(
    {
      kind: plan.goal.kind,
      priority: plan.goal.priority,
      rationale: plan.goal.rationale,
      ...(plan.goal.targetNpcId !== undefined ? { targetNpcId: plan.goal.targetNpcId } : {}),
      ...(plan.goal.targetTileId !== undefined ? { targetTileId: plan.goal.targetTileId } : {}),
      ...(plan.goal.targetFactionId !== undefined ? { targetFactionId: plan.goal.targetFactionId } : {}),
    },
    { npcId: plan.npcId, state },
  );
  if (!check.ok || !check.value) return null;
  return applyNpcGoal(state, plan.npcId, {
    kind: check.value.goal.kind as AgentGoalKind,
    priority: check.value.goal.priority,
    ...(check.value.goal.rationale ? { rationale: check.value.goal.rationale } : {}),
    ...(check.value.goal.targetNpcId !== undefined ? { targetNpcId: check.value.goal.targetNpcId } : {}),
    ...(check.value.goal.targetTileId !== undefined ? { targetTileId: check.value.goal.targetTileId } : {}),
    ...(check.value.goal.targetFactionId !== undefined ? { targetFactionId: check.value.goal.targetFactionId } : {}),
  });
}

/**
 * 单回合 AI 协调器：每回合最多发起 1 次在线请求，按回合确定性轮换提案类型
 * （事件模板 / NPC 计划 / 世界异象），预算与超时失败均回落规则，不改动任何状态。
 * 返回值仅用于 UI/账本标记，不改变规则层结果。
 */
export type AiPulseKind = 'event' | 'npc_plan' | 'world';

export function pulseKindFor(state: GameState): AiPulseKind {
  const n = Math.abs(Math.floor(state.turn + state.seed)) % 3;
  return n === 0 ? 'event' : n === 1 ? 'npc_plan' : 'world';
}

export async function aiPulse(state: GameState, deps: RuntimeDeps = {}): Promise<{
  kind: AiPulseKind;
  outcome: RuntimeOutcome<unknown>;
}> {
  const kind = pulseKindFor(state);
  if (kind === 'event') {
    return { kind, outcome: await proposeEvent(state, deps) };
  }
  if (kind === 'world') {
    return { kind, outcome: await proposeWorld(state, deps) };
  }
  // npc_plan：一次批量规划至多 3 位不同活跃 NPC（P22），失败回落单 NPC 规则/提案路径
  const candidates = (state.npcs ?? []).filter((n) => n.alive && n.active);
  if (candidates.length === 0) return { kind, outcome: { status: 'fallback', reason: '无活跃 NPC' } };
  return { kind, outcome: await proposeNpcPlanBatch(state, deps) };
}

/** 小工具：避免跨模块循环引用，复用同一 hash01 算法 */
function hash01Local(seed: number, a: number, b: number): number {
  let h = (seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca77)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

/** 规则侧回落：返回当前 NPC 规则选择的目标类别（供测试/账本比对，不改状态） */
export function fallbackGoalKind(state: GameState, npcId: number): AgentGoalKind | null {
  const npc = state.npcs.find((n) => n.id === npcId);
  if (!npc || !npc.alive) return null;
  return chooseGoalRule(npc, state);
}

/** 展示用：当前预算摘要（供设置面板） */
export function aiBudgetSummary(state: GameState, deps: RuntimeDeps = {}): string {
  const s = deps.settings ?? loadSettings();
  return budgetSummary(limitsOf(s), state.turn, deps.now);
}

function clonePlain<T>(v: T): T {
  let out: T;
  if (typeof structuredClone === 'function') {
    try { out = structuredClone(v); } catch { out = JSON.parse(JSON.stringify(v)) as T; }
  } else {
    out = JSON.parse(JSON.stringify(v)) as T;
  }
  // 与回放 cloneForReplayCommand 对齐：goals 缺省为 []，避免账本重放指纹不一致
  const anyOut = out as unknown as GameState;
  if (Array.isArray(anyOut?.npcs)) {
    for (const n of anyOut.npcs) {
      if (!Array.isArray(n.goals)) n.goals = [];
      if (!Array.isArray(n.memories)) n.memories = [];
      if (!Array.isArray(n.agentMemories)) n.agentMemories = [];
    }
  }
  return out;
}

export interface AiPulseResult {
  kind: AiPulseKind;
  outcome: RuntimeOutcome<unknown>;
  /** 需要由 UI/账本 commit 的新状态；null 表示本次没有状态变化（例如仅登记事件模板） */
  next?: GameState;
  command?: { type: 'applyNpcPlan' | 'applyNpcPlanBatch' | 'applyWorldProposal'; arg: Record<string, unknown> };
}

/**
 * aiPulse + 规则层应用：仅当校验通过时在副本上应用，返回 {next, command} 交 commit 落账。
 * 绝不写传入的 state；任何失败都返回无状态变化。
 */
export async function aiPulseApply(state: GameState, deps: RuntimeDeps = {}): Promise<AiPulseResult> {
  pruneProposals(state.turn);
  const { kind, outcome } = await aiPulse(state, deps);
  if (outcome.status !== 'ok' || !outcome.value) return { kind, outcome };
  if (kind === 'event') {
    // 事件模板入池即生效（候选抽取由 pickEvent 决定），无状态变化
    return { kind, outcome };
  }
  if (kind === 'npc_plan') {
    const value = outcome.value as NpcPlanValidated | NpcPlanBatchValidated;
    // P22：批量计划（单次调用生成至多 3 个），兼容旧单计划形态
    if ('plans' in value && Array.isArray(value.plans)) {
      const next = clonePlain(state);
      const applied = applyNpcPlanBatch(next, value);
      if (!applied) return { kind, outcome: { status: 'fallback', reason: 'NPC 批量计划应用失败' } };
      return {
        kind, outcome, next,
        command: {
          type: 'applyNpcPlanBatch',
          arg: {
            plans: value.plans.map((p) => ({
              npcId: p.npcId,
              goal: {
                kind: p.goal.kind,
                priority: p.goal.priority,
                rationale: p.goal.rationale,
                ...(p.goal.targetNpcId !== undefined ? { targetNpcId: p.goal.targetNpcId } : {}),
                ...(p.goal.targetTileId !== undefined ? { targetTileId: p.goal.targetTileId } : {}),
                ...(p.goal.targetFactionId !== undefined ? { targetFactionId: p.goal.targetFactionId } : {}),
              },
            })),
          },
        },
      };
    }
    const plan = value as NpcPlanValidated;
    const next = clonePlain(state);
    const goal = applyNpcPlan(next, plan);
    if (!goal) return { kind, outcome: { status: 'fallback', reason: 'NPC 计划应用失败' } };
    return {
      kind, outcome, next,
      command: {
        type: 'applyNpcPlan',
        arg: {
          npcId: plan.npcId,
          goal: {
            kind: plan.goal.kind,
            priority: plan.goal.priority,
            rationale: plan.goal.rationale,
            ...(plan.goal.targetNpcId !== undefined ? { targetNpcId: plan.goal.targetNpcId } : {}),
            ...(plan.goal.targetTileId !== undefined ? { targetTileId: plan.goal.targetTileId } : {}),
            ...(plan.goal.targetFactionId !== undefined ? { targetFactionId: plan.goal.targetFactionId } : {}),
          },
        },
      },
    };
  }
  // kind === 'world'
  const wp = outcome.value as WorldProposalValidated;
  const next = clonePlain(state);
  const ev = applyWorldProposal(next, wp);
  if (!ev) return { kind, outcome: { status: 'fallback', reason: '世界异象应用失败' } };
  return {
    kind, outcome, next,
    command: { type: 'applyWorldProposal', arg: { templateId: wp.templateId, ...(wp.regionId !== undefined ? { regionId: wp.regionId } : {}), reason: wp.reason } },
  };
}
