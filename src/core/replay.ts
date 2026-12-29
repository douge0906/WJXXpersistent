// 万劫问仙 · 回放与命令账本（P14）
// 铁律：规则层确定性内核 + 账本可回放。
// 把开局参数（seed / counter / draft / metaStart）与每一步玩家命令记成账本；
// 只要内核确定性成立，重放账本必须逐帧得到与当时完全一致的状态指纹。
// 本模块纯函数、不触碰随机源（不读 Math.random / Date.now / 调色板），可在浏览器与 Node 运行。
import { makeDraft, startGame } from './engine';
import { validateNpcPlan, validateNpcPlanBatch, validateWorldProposal, WORLD_EVENT_IDS } from '../ai/validator';
import { applyNpcGoal } from './agent';
import { applyWorldProposal } from './world-sim';
import type { CharacterDraft, GameState, MetaProgress } from './types';
import type { CombatAction } from './combat';
import type { TurnAction } from './engine';
import type { SocialAction } from './social';
import type { BondAction } from './bonds';
import type { ReincarnationAllocation } from './meta';

/** 一条可重放的玩家命令。type 决定调用哪个纯函数引擎动作，arg 是参数。 */
export interface ReplayCommand {
  /** 产生这条命令后、执行前的状态指纹（用于逐步校验前置状态一致） */
  before: string;
  type: string;
  arg?: string | number | { [key: string]: unknown };
}

/** 存档中的账本（本世；死亡转世后从新世重新建账） */
export interface ReplayLedger {
  seed: number;
  counter: number;
  /** 开局草稿（含初始属性 / 灵根 / 出身 / 天赋） */
  draft: CharacterDraft;
  /** 开局时的 meta（含传承点、前世回响、成就等） */
  metaStart: MetaProgress;
  /** 开局时固化的 AI 提案开关（缺省 false：纯规则重放不受动态提案影响） */
  aiEnabled?: boolean;
  /** 本世玩家命令序列（不含开局） */
  commands: ReplayCommand[];
  /** 最后记录的「记录点」状态指纹 */
  lastFingerprint: string;
}

export interface ReplayResult {
  ok: boolean;
  /** 成功时：重放到最后的完整状态；失败时为 null */
  state: GameState | null;
  /** 第一条不匹配的命令下标（-1 表示全部通过） */
  mismatchAt: number;
  /** 不匹配原因（人类可读中文） */
  reason: string;
}

/** 支持的命令类型（白名单） */
export const REPLAY_COMMAND_TYPES = [
  'doAction',
  'endMonth',
  'retreat',
  'moveTo',
  'resolveEventOption',
  'combatPlayerAction',
  'autoCombat',
  'attemptBreakthrough',
  'buyFromShop',
  'takePill',
  'joinSect',
  'leaveSect',
  'promoteSect',
  'contributeStones',
  'exchangeSectReward',
  'acceptSectTask',
  'doSectTask',
  'enterGrandExam',
  'socialize',
  'makeBond',
  'dismissResolution',
  'dismissBreakthroughFlash',
  'reincarnate',
  'applyNpcPlan',
  'applyNpcPlanBatch',
  'applyWorldProposal',
] as const;

export type ReplayCommandType = (typeof REPLAY_COMMAND_TYPES)[number];

// ── 状态指纹（规范化 JSON + 纯 JS 内容哈希） ──────────────────
// 不用 node:crypto，浏览器与 Node 共用同一实现，保证指纹跨环境一致。

/** 规范化 JSON：键按字典序排序，递归处理嵌套对象/数组；-0 归一为 0，非有限数转字符串。 */
export function canonicalJson(value: unknown): string {
  const normalize = (v: unknown): unknown => {
    if (typeof v === 'number') {
      if (Object.is(v, -0)) return 0;
      if (!Number.isFinite(v)) return String(v);
      return v;
    }
    if (Array.isArray(v)) return v.map(normalize);
    if (v && typeof v === 'object') {
      const obj = v as Record<string, unknown>;
      const out: Record<string, unknown> = {};
      for (const key of Object.keys(obj).sort()) {
        const val = obj[key];
        if (val === undefined) continue;
        out[key] = normalize(val);
      }
      return out;
    }
    return v;
  };
  return JSON.stringify(normalize(value));
}

/** 64 位十六进制内容哈希（two-lane Murmur3-inspired mixing，跨平台稳定） */
export function contentHash(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const partA = (h1 >>> 0).toString(16).padStart(8, '0');
  const partB = (h2 >>> 0).toString(16).padStart(8, '0');
  const partC = (Math.imul(h1, 0x9e3779b1) >>> 0).toString(16).padStart(8, '0');
  const partD = (Math.imul(h2, 0x85ebca6b) >>> 0).toString(16).padStart(8, '0');
  return partA + partB + partC + partD;
}

/** 状态指纹：去掉易变的展示字段后做内容哈希（logs / lastResolution 等展示态不入指纹）。 */
export function stateFingerprint(state: GameState): string {
  const core = {
    version: state.version,
    seed: state.seed,
    rngCounter: state.rngCounter,
    phase: state.phase,
    year: state.year,
    month: state.month,
    energy: state.energy,
    turn: state.turn,
    pos: state.pos,
    character: state.character,
    world: state.world,
    factions: state.factions,
    npcs: state.npcs,
    karma: state.karma,
    tension: state.tension,
    stats: state.stats,
    legacyPoints: state.legacyPoints,
    endingId: state.endingId,
    dead: state.dead,
    deathReason: state.deathReason,
    sectState: state.sectState,
    pendingEvent: state.pendingEvent,
    pendingCombat: state.pendingCombat,
    usedTemplates: state.usedTemplates,
    templateLastTurn: state.templateLastTurn,
    recentEvents: state.recentEvents,
    lastSeverity: state.lastSeverity,
    calmStreak: state.calmStreak,
    lastEventTurn: state.lastEventTurn,
    breakthroughFlash: state.breakthroughFlash,
    retreatYears: state.retreatYears,
    meta: state.meta,
    // P15 世界模拟与代理状态（chronicle 的 seen 展示态不入指纹；rumors 纯展示态不入指纹）
    tileResources: state.tileResources,
    qiTides: state.qiTides,
    factionStates: state.factionStates,
    worldEvents: state.worldEvents,
    relationshipEdges: state.relationshipEdges,
    chronicle: (state.chronicle ?? []).map((c) => ({
      id: c.id, turn: c.turn, year: c.year, month: c.month, scope: c.scope, kind: c.kind, title: c.title, text: c.text, importance: c.importance,
    })),
    market: state.market,
    playerOpinions: state.playerOpinions,
    // P16 导演伏笔（影响事件抽取，必须入指纹）
    foreshadows: state.foreshadows ?? [],
    // P18 玩家涟漪队列（影响 NPC 记忆与模拟，必须入指纹）
    rippleQueue: state.rippleQueue ?? [],
  };
  return contentHash(canonicalJson(core));
}

// ── 账本构造 ────────────────────────────────────────────────

/** 用开局参数生成初始账本（不执行任何命令）。 */
export function createLedger(
  seed: number,
  counter: number,
  draft: CharacterDraft,
  metaStart: MetaProgress,
  state: GameState,
): ReplayLedger {
  return {
    seed,
    counter,
    draft: {
      ...draft,
      attributes: { ...draft.attributes },
      spiritRoot: { ...draft.spiritRoot },
      talents: [...(draft.talents ?? [])],
    },
    metaStart: {
      ...metaStart,
      endings: [...metaStart.endings],
      endingLives: { ...metaStart.endingLives },
      achievements: [...metaStart.achievements],
      achievementProgress: { ...metaStart.achievementProgress },
    },
    ...(state.replayOrigin?.aiEnabled !== undefined ? { aiEnabled: state.replayOrigin.aiEnabled } : {}),
    commands: [],
    lastFingerprint: stateFingerprint(state),
  };
}

/** 追加一条命令（返回新的账本对象，不改原对象） */
export function appendCommand(ledger: ReplayLedger, before: string, type: string, arg?: ReplayCommand['arg']): ReplayLedger {
  return {
    ...ledger,
    commands: [...ledger.commands, arg === undefined ? { before, type } : { before, type, arg }],
  };
}

/** 用任一已开局状态创建账本（不依赖 makeDraft 的种子推导） */
export function createLedgerFromState(state: GameState): ReplayLedger {
  const origin = state.replayOrigin;
  if (origin) {
    return createLedger(origin.seed, origin.counter, origin.draft, origin.metaStart, state);
  }
  const c = state.character;
  const originDesc = c.flags?.__originDesc ?? '';
  return createLedger(
    state.seed,
    state.rngCounter,
    {
      name: c.name,
      origin: c.origin,
      originDesc: typeof originDesc === 'string' ? originDesc : '',
      spiritRoot: { ...c.spiritRoot },
      attributes: { ...c.attributes },
      spiritStones: c.spiritStones,
      talents: [...(c.talents ?? [])],
    },
    state.meta,
    state,
  );
}

/** 记录点更新为给定状态指纹（不新增命令，仅用于推进快照对照点） */
export function checkpointLedger(ledger: ReplayLedger, fingerprint: string): ReplayLedger {
  return { ...ledger, lastFingerprint: fingerprint };
}

/** 校验账本结构（供存档解析时防脏数据） */
export function normalizeLedger(raw: unknown): ReplayLedger | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, any>;
  if (typeof r.seed !== 'number' || typeof r.counter !== 'number') return null;
  if (!r.draft || typeof r.draft !== 'object') return null;
  if (!r.metaStart || typeof r.metaStart !== 'object') return null;
  if (!Array.isArray(r.commands)) return null;
  for (const cmd of r.commands) {
    if (!cmd || typeof cmd !== 'object') return null;
    if (typeof cmd.type !== 'string' || typeof cmd.before !== 'string') return null;
  }
  return {
    seed: r.seed,
    counter: r.counter,
    draft: {
      ...r.draft,
      attributes: { ...(r.draft.attributes ?? {}) },
      spiritRoot: { ...(r.draft.spiritRoot ?? {}) },
      talents: [...(r.draft.talents ?? [])],
    },
    metaStart: {
      ...r.metaStart,
      endings: [...(r.metaStart.endings ?? [])],
      endingLives: { ...(r.metaStart.endingLives ?? {}) },
      achievements: [...(r.metaStart.achievements ?? [])],
      achievementProgress: { ...(r.metaStart.achievementProgress ?? {}) },
    },
    ...(typeof r.aiEnabled === 'boolean' ? { aiEnabled: r.aiEnabled } : {}),
    commands: r.commands.map((cmd: any) => ({
      before: cmd.before,
      type: cmd.type,
      ...(cmd.arg !== undefined ? { arg: cmd.arg } : {}),
    })),
    lastFingerprint: typeof r.lastFingerprint === 'string' ? r.lastFingerprint : '',
  };
}

// ── 重放执行器（与引擎纯函数一一对应） ───────────────────────

type ReplayArg = ReplayCommand['arg'];

function asRecord(arg: ReplayArg): Record<string, any> {
  return arg && typeof arg === 'object' ? (arg as Record<string, any>) : {};
}

/** 把一条命令作用到当前状态；未知命令返回 null（表示失败） */
export function applyReplayCommand(state: GameState, type: string, arg: ReplayArg): GameState | null {
  const a = asRecord(arg);
  switch (type) {
    case 'doAction': return doReplayAction(state, arg as TurnAction);
    case 'endMonth': return endMonthSafe(state);
    case 'retreat': return retreatSafe(state, Number(arg));
    case 'moveTo': return moveToSafe(state, Number(arg));
    case 'resolveEventOption': return resolveEventSafe(state, String(arg));
    case 'combatPlayerAction': return combatSafe(state, arg as unknown as CombatAction);
    case 'autoCombat': return autoCombatSafe(state);
    case 'attemptBreakthrough': return attemptBreakthroughSafe(state);
    case 'buyFromShop': return buyShopSafe(state, String(arg));
    case 'takePill': return takePillSafe(state, String(arg));
    case 'joinSect': return joinSectSafe(state, String(arg));
    case 'leaveSect': return leaveSectSafe(state);
    case 'promoteSect': return promoteSectSafe(state);
    case 'contributeStones': return contributeSafe(state, Number(arg));
    case 'exchangeSectReward': return exchangeSafe(state, String(arg));
    case 'acceptSectTask': return acceptTaskSafe(state, String(arg));
    case 'doSectTask': return doTaskSafe(state);
    case 'enterGrandExam': return grandExamSafe(state);
    case 'socialize': return socializeSafe(state, Number(a.npcId), String(a.action));
    case 'makeBond': return makeBondSafe(state, Number(a.npcId), String(a.action));
    case 'dismissResolution': return dismissResolutionSafe(state);
    case 'dismissBreakthroughFlash': return dismissFlashSafe(state);
    case 'reincarnate': return reincarnateSafe(state, a as ReincarnationAllocation);
    case 'applyNpcPlan': return applyNpcPlanSafe(state, a);
    case 'applyNpcPlanBatch': return applyNpcPlanBatchSafe(state, a);
    case 'applyWorldProposal': return applyWorldProposalSafe(state, a);
    default: return null;
  }
}

import {
  autoCombat,
  attemptBreakthrough,
  buyFromShop,
  combatPlayerAction,
  contributeStones,
  dismissBreakthroughFlash,
  dismissResolution,
  doAction,
  endMonth,
  enterGrandExam,
  exchangeSectReward,
  joinSect,
  leaveSect,
  makeBond,
  moveTo,
  promoteSect,
  reincarnate,
  resolveEventOption,
  retreat,
  takePill,
  doSectTask,
  acceptSectTask,
  socialize,
  startReplaySession,
} from './engine';

function doReplayAction(state: GameState, action: TurnAction): GameState | null {
  return doAction(state, action);
}
function endMonthSafe(state: GameState): GameState | null { return endMonth(state); }
function retreatSafe(state: GameState, years: number): GameState | null {
  if (!Number.isFinite(years)) return null;
  return retreat(state, years);
}
function moveToSafe(state: GameState, tileId: number): GameState | null {
  if (!Number.isFinite(tileId)) return null;
  return moveTo(state, tileId);
}
function resolveEventSafe(state: GameState, optionId: string): GameState | null {
  return resolveEventOption(state, optionId);
}
function combatSafe(state: GameState, action: CombatAction): GameState | null {
  if (!action || typeof action !== 'object') return null;
  return combatPlayerAction(state, action);
}
function autoCombatSafe(state: GameState): GameState | null { return autoCombat(state); }
function attemptBreakthroughSafe(state: GameState): GameState | null { return attemptBreakthrough(state); }
function buyShopSafe(state: GameState, entryId: string): GameState | null { return buyFromShop(state, entryId); }
function takePillSafe(state: GameState, pillId: string): GameState | null { return takePill(state, pillId); }
function joinSectSafe(state: GameState, sectId: string): GameState | null { return joinSect(state, sectId); }
function leaveSectSafe(state: GameState): GameState | null { return leaveSect(state); }
function promoteSectSafe(state: GameState): GameState | null { return promoteSect(state); }
function contributeSafe(state: GameState, stones: number): GameState | null {
  if (!Number.isFinite(stones)) return null;
  return contributeStones(state, stones);
}
function exchangeSafe(state: GameState, entryId: string): GameState | null { return exchangeSectReward(state, entryId); }
function acceptTaskSafe(state: GameState, templateId: string): GameState | null { return acceptSectTask(state, templateId); }
function doTaskSafe(state: GameState): GameState | null { return doSectTask(state); }
function grandExamSafe(state: GameState): GameState | null { return enterGrandExam(state); }
function socializeSafe(state: GameState, npcId: number, action: string): GameState | null {
  if (!Number.isFinite(npcId)) return null;
  return socialize(state, npcId, action as SocialAction);
}
function makeBondSafe(state: GameState, npcId: number, action: string): GameState | null {
  if (!Number.isFinite(npcId)) return null;
  return makeBond(state, npcId, action as BondAction);
}
function dismissResolutionSafe(state: GameState): GameState | null { return dismissResolution(state); }
function dismissFlashSafe(state: GameState): GameState | null { return dismissBreakthroughFlash(state); }
function reincarnateSafe(state: GameState, allocation: ReincarnationAllocation): GameState | null {
  return reincarnate(state, allocation);
}
function applyNpcPlanSafe(state: GameState, a: Record<string, unknown>): GameState | null {
  const npcId = Number(a.npcId);
  const goal = a.goal as Record<string, unknown> | undefined;
  if (!Number.isInteger(npcId) || !goal || typeof goal !== 'object') return null;
  const priority = Number(goal.priority);
  if (!Number.isFinite(priority)) return null;
  const rationale = typeof goal.rationale === 'string' ? goal.rationale : 'ai';
  const res = validateNpcPlan(
    {
      kind: goal.kind,
      priority: Math.max(0, Math.min(1, priority)),
      rationale: rationale.slice(0, 40),
      ...(goal.targetNpcId !== undefined ? { targetNpcId: goal.targetNpcId } : {}),
      ...(goal.targetTileId !== undefined ? { targetTileId: goal.targetTileId } : {}),
      ...(goal.targetFactionId !== undefined ? { targetFactionId: goal.targetFactionId } : {}),
    },
    { npcId, state },
  );
  if (!res.ok || !res.value) return null;
  const next = cloneForReplayCommand(state);
  const goalOut = applyNpcGoal(next, npcId, {
    ...res.value.goal,
    ...(res.value.goal.rationale ? { rationale: res.value.goal.rationale } : {}),
  });
  return goalOut ? next : null;
}
function applyNpcPlanBatchSafe(state: GameState, a: Record<string, unknown>): GameState | null {
  const rawPlans = a.plans;
  if (!Array.isArray(rawPlans) || rawPlans.length === 0) return null;
  const normalized = rawPlans.map((item) => {
    const p = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
    const goal = p.goal && typeof p.goal === 'object' ? (p.goal as Record<string, unknown>) : {};
    const priority = Number(goal.priority);
    return {
      npcId: p.npcId,
      goal: {
        kind: goal.kind,
        priority: Number.isFinite(priority) ? Math.max(0, Math.min(1, priority)) : NaN,
        rationale: typeof goal.rationale === 'string' ? goal.rationale.slice(0, 40) : 'ai',
        ...(goal.targetNpcId !== undefined ? { targetNpcId: goal.targetNpcId } : {}),
        ...(goal.targetTileId !== undefined ? { targetTileId: goal.targetTileId } : {}),
        ...(goal.targetFactionId !== undefined ? { targetFactionId: goal.targetFactionId } : {}),
      },
    };
  });
  const res = validateNpcPlanBatch({ kind: 'npc_plan_batch', plans: normalized }, { state, maxPlans: 3 });
  if (!res.ok || !res.value) return null;
  const next = cloneForReplayCommand(state);
  for (const plan of res.value.plans) {
    const goalOut = applyNpcGoal(next, plan.npcId, {
      kind: plan.goal.kind,
      priority: plan.goal.priority,
      ...(plan.goal.rationale ? { rationale: plan.goal.rationale } : {}),
      ...(plan.goal.targetNpcId !== undefined ? { targetNpcId: plan.goal.targetNpcId } : {}),
      ...(plan.goal.targetTileId !== undefined ? { targetTileId: plan.goal.targetTileId } : {}),
      ...(plan.goal.targetFactionId !== undefined ? { targetFactionId: plan.goal.targetFactionId } : {}),
    });
    if (!goalOut) return null;
  }
  return next;
}
function applyWorldProposalSafe(state: GameState, a: Record<string, unknown>): GameState | null {
  const res = validateWorldProposal(
    {
      templateId: a.templateId,
      ...(a.regionId !== undefined ? { regionId: a.regionId } : {}),
      reason: typeof a.reason === 'string' ? a.reason.slice(0, 40) : 'ai',
    },
    { validTemplateIds: WORLD_EVENT_IDS },
  );
  if (!res.ok || !res.value) return null;
  const next = cloneForReplayCommand(state);
  const ev = applyWorldProposal(next, res.value);
  return ev ? next : null;
}

/** 回放用的轻量深拷贝：只复制 AI 命令可能触碰的结构化字段 */
function cloneForReplayCommand(state: GameState): GameState {
  return {
    ...state,
    worldEvents: state.worldEvents ? state.worldEvents.map((e) => ({ ...e, scope: { ...e.scope } })) : undefined,
    chronicle: state.chronicle ? state.chronicle.map((c) => ({ ...c, scope: { ...c.scope } })) : undefined,
    rumors: state.rumors ? state.rumors.map((r) => ({ ...r })) : undefined,
    npcs: (state.npcs ?? []).map((n) => ({
      ...n,
      memories: n.memories.map((m) => ({ ...m })),
      goals: (n.goals ?? []).map((g) => ({ ...g, steps: (g.steps ?? []).map((st) => ({ ...st })) })),
      agentMemories: (n.agentMemories ?? []).map((m) => ({ ...m })),
    })),
  };
}

/** 从账本重建开局状态（不含命令）。 */
export function rebuildStartState(ledger: ReplayLedger): GameState {
  const state = startReplaySession(ledger.seed, ledger.counter, ledger.draft, ledger.metaStart);
  if (state.replayOrigin) {
    state.replayOrigin.aiEnabled = ledger.aiEnabled === true;
  }
  return state;
}

/**
 * 按账本逐条重放并校验每条命令执行前的状态指纹。
 * 返回重放结果；ok=true 时 state 为最终状态。
 */
export function replayLedger(ledger: ReplayLedger): ReplayResult {
  let state: GameState;
  try {
    state = rebuildStartState(ledger);
  } catch (e: any) {
    return { ok: false, state: null, mismatchAt: -1, reason: `开局重建失败：${e?.message ?? e}` };
  }
  for (let i = 0; i < ledger.commands.length; i++) {
    const cmd = ledger.commands[i];
    const fp = stateFingerprint(state);
    if (cmd.before && cmd.before !== fp) {
      return {
        ok: false,
        state,
        mismatchAt: i,
        reason: `第 ${i + 1} 条命令（${cmd.type}）执行前状态指纹不一致：记录 ${cmd.before.slice(0, 12)}… 实际 ${fp.slice(0, 12)}…`,
      };
    }
    const next = applyReplayCommand(state, cmd.type, cmd.arg);
    if (!next) {
      return { ok: false, state, mismatchAt: i, reason: `第 ${i + 1} 条命令（${cmd.type}）无法执行或类型未知` };
    }
    state = next;
  }
  const finalFp = stateFingerprint(state);
  if (ledger.lastFingerprint && ledger.lastFingerprint !== finalFp) {
    return {
      ok: false,
      state,
      mismatchAt: ledger.commands.length,
      reason: `重放结束状态指纹不一致：记录 ${ledger.lastFingerprint.slice(0, 12)}… 实际 ${finalFp.slice(0, 12)}…`,
    };
  }
  return { ok: true, state, mismatchAt: -1, reason: '全部通过' };
}

// ── 便捷函数：开局生成 + 账本 ──────────────────────────────

/** 按 seed/counter 推导草稿并开局，同时返回账本与状态。 */
export function createReplayOrigin(seed: number, counter: number, meta?: MetaProgress, talentCount = 1): {
  state: GameState;
  ledger: ReplayLedger;
  counter: number;
  draft: CharacterDraft;
} {
  const r = makeDraft(seed, counter, talentCount);
  const m = meta ?? defaultMetaForReplay();
  const state = startGame(seed, r.counter, r.draft, m);
  return {
    state,
    ledger: createLedger(seed, r.counter, r.draft, m, state),
    counter: r.counter,
    draft: r.draft,
  };
}

// 避免 replay.ts 顶层循环依赖，运行时惰性读取 meta 模块
function defaultMetaForReplay(): MetaProgress {
  return {
    lives: 0,
    endings: [],
    endingLives: {},
    bestRealm: 0,
    totalEvents: 0,
    legacyPoints: 0,
    prevRealm: 0,
    prevEndingId: null,
    achievements: [],
    achievementProgress: {},
  };
}
