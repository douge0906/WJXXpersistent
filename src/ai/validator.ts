// 万劫问仙 · AI 输出校验器 v2（P19）
// 把「在线输出」与「规则层」彻底隔开：所有提案先过这里，校验失败一律拒绝并给 issues。
// 本模块纯函数：不读 RNG、不写状态。
import { CHAINS, chainProgressKey, chainDoneKey, chainOfTemplate, activeChainTemplateIds } from '../core/chains';
import { REALMS } from '../core/constants';
import { WORLD_EVENT_TEMPLATES } from '../content/world-events';
import { TILE_COUNT } from '../core/world';
import type { AgentGoalKind, EventTemplate, GameState, Npc } from '../core/types';
import { validateProposal, type ProposalIssue } from './proposal';

export type ProposalKind = 'event' | 'npc_plan' | 'world' | 'narrative';

export const GOAL_KINDS: readonly AgentGoalKind[] = [
  'breakthrough', 'learn_technique', 'earn_stones', 'seek_ally', 'avenge',
  'rise_rank', 'explore', 'found_sect', 'raise_disciple', 'repaid',
] as const;

export const WORLD_EVENT_IDS: readonly string[] = WORLD_EVENT_TEMPLATES.map((t) => t.id);

export interface EventProposalValidated {
  kind: 'event';
  template: EventTemplate;
}

export interface NpcPlanValidated {
  kind: 'npc_plan';
  npcId: number;
  goal: {
    kind: AgentGoalKind;
    priority: number;
    rationale: string;
    targetNpcId?: number;
    targetTileId?: number;
    targetFactionId?: string;
  };
}

export interface WorldProposalValidated {
  kind: 'world';
  templateId: string;
  regionId?: number;
  reason: string;
}

export interface NarrativeValidated {
  kind: 'narrative';
  title: string;
  body: string;
  choicesLabels: string[];
}

export type ValidatedProposal = EventProposalValidated | NpcPlanValidated | WorldProposalValidated | NarrativeValidated;

export interface ValidationResult<T = ValidatedProposal> {
  ok: boolean;
  kind?: ProposalKind;
  value?: T;
  issues: ProposalIssue[];
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function hasScriptOrMarkup(s: string): boolean {
  return /<|>|\$\{|\bscript\b|https?:\/\//i.test(s);
}

/** 信封：{ kind, payload }；允许直接传 payload + kind 字段（prompts 约定） */
export function unwrapEnvelope(raw: unknown): { kind: ProposalKind | null; payload: Record<string, unknown>; issues: ProposalIssue[] } {
  const issues: ProposalIssue[] = [];
  let obj: unknown = raw;
  let kind: unknown = undefined;
  if (isRecord(raw)) {
    if (typeof raw.kind === 'string' && 'payload' in raw) {
      kind = raw.kind;
      obj = raw.payload;
    } else if (typeof raw.kind === 'string') {
      kind = raw.kind;
      // 裸信封（无 payload 字段）时剥离 kind 本身，避免被各 kind 校验器当作多余字段拒绝
      if (['event', 'npc_plan', 'world', 'narrative'].includes(raw.kind)) {
        const { kind: _envKind, ...rest } = raw;
        obj = rest;
      } else {
        obj = raw;
      }
    } else if (typeof raw.goalKind === 'string' || typeof raw.category === 'string') {
      kind = 'npc_plan';
      obj = raw;
    }
  }
  if (typeof kind === 'string' && GOAL_KINDS.includes(kind as AgentGoalKind)) {
    kind = 'npc_plan';
    if (obj === raw) {
      // buildNpcPlanPrompt 约定输出 {"kind": <目标类别>, ...}：补回 kind 字段供 validateNpcPlan 识别
      obj = { ...(raw as Record<string, unknown>), kind: (raw as Record<string, unknown>).kind };
    }
  }
  if (!['event', 'npc_plan', 'world', 'narrative'].includes(kind as string)) {
    issues.push({ path: 'kind', message: 'kind 必须是 event/npc_plan/world/narrative 或目标类别' });
  }
  if (!isRecord(obj)) {
    issues.push({ path: 'payload', message: 'payload 必须是对象' });
    return { kind: null, payload: {}, issues };
  }
  return { kind: kind as ProposalKind, payload: obj, issues };
}

export function validateEventProposal(raw: unknown): ValidationResult<EventProposalValidated> {
  const res = validateProposal(raw);
  if (!res.ok) return { ok: false, kind: 'event', issues: res.issues };
  return { ok: true, kind: 'event', value: { kind: 'event', template: res.template }, issues: [] };
}

export function validateNpcPlan(
  raw: unknown,
  ctx: { npcId: number; state?: GameState },
): ValidationResult<NpcPlanValidated> {
  const issues: ProposalIssue[] = [];
  if (!isRecord(raw)) return { ok: false, kind: 'npc_plan', issues: [{ path: '$', message: '计划必须是对象' }] };
  const allowed = ['kind', 'goalKind', 'category', 'priority', 'rationale', 'targetNpcId', 'targetTileId', 'targetFactionId'];
  for (const k of Object.keys(raw)) {
    if (!allowed.includes(k)) issues.push({ path: k, message: `字段不在白名单内：${k}` });
  }
  const kind = raw.goalKind ?? raw.kind ?? raw.category;
  if (typeof kind !== 'string' || !GOAL_KINDS.includes(kind as AgentGoalKind)) {
    issues.push({ path: 'kind', message: '目标类别不在白名单内' });
  }
  const priorityRaw = raw.priority;
  const priority = typeof priorityRaw === 'number' && Number.isFinite(priorityRaw) ? Math.max(0, Math.min(1, priorityRaw)) : NaN;
  if (!Number.isFinite(priority)) issues.push({ path: 'priority', message: 'priority 必须是 0-1 的数字' });
  if (typeof raw.rationale !== 'string' || raw.rationale.trim().length === 0 || raw.rationale.length > 40) {
    issues.push({ path: 'rationale', message: 'rationale 必须是 1-40 字符文本' });
  } else if (hasScriptOrMarkup(raw.rationale)) {
    issues.push({ path: 'rationale', message: 'rationale 含非法标记' });
  }
  let targetNpcId: number | undefined;
  let targetTileId: number | undefined;
  let targetFactionId: string | undefined;
  const st = ctx.state;
  if (raw.targetNpcId !== undefined) {
    if (typeof raw.targetNpcId !== 'number' || !Number.isInteger(raw.targetNpcId)) {
      issues.push({ path: 'targetNpcId', message: 'targetNpcId 必须是整数' });
    } else if (st) {
      const npc = st.npcs.find((n) => n.id === raw.targetNpcId);
      if (!npc || !npc.alive) issues.push({ path: 'targetNpcId', message: '目标 NPC 不存在或已故' });
      else if (raw.targetNpcId === ctx.npcId) issues.push({ path: 'targetNpcId', message: '目标不能是自身' });
      else targetNpcId = raw.targetNpcId;
    } else targetNpcId = raw.targetNpcId;
  }
  if (raw.targetTileId !== undefined) {
    if (typeof raw.targetTileId !== 'number' || !Number.isInteger(raw.targetTileId) || raw.targetTileId < 0 || raw.targetTileId >= TILE_COUNT) {
      issues.push({ path: 'targetTileId', message: `targetTileId 必须在 0-${TILE_COUNT - 1}` });
    } else targetTileId = raw.targetTileId;
  }
  if (raw.targetFactionId !== undefined) {
    if (typeof raw.targetFactionId !== 'string' || raw.targetFactionId.length === 0 || raw.targetFactionId.length > 24) {
      issues.push({ path: 'targetFactionId', message: 'targetFactionId 不合法' });
    } else if (st && st.factionStates && !st.factionStates.some((f) => f.id === raw.targetFactionId)) {
      issues.push({ path: 'targetFactionId', message: '目标势力不存在' });
    } else targetFactionId = raw.targetFactionId as string;
  }
  // 超境界资源：目标是「突破」且 NPC 已到最高境界时拒绝
  if (st && kind === 'breakthrough') {
    const npc: Npc | undefined = st.npcs.find((n) => n.id === ctx.npcId);
    if (npc && npc.realmId >= REALMS.length - 1) {
      issues.push({ path: 'kind', message: '目标境界已达上限，无法提议突破' });
    }
  }
  if (issues.length > 0) return { ok: false, kind: 'npc_plan', issues };
  return {
    ok: true,
    kind: 'npc_plan',
    issues: [],
    value: {
      kind: 'npc_plan',
      npcId: ctx.npcId,
      goal: {
        kind: kind as AgentGoalKind,
        priority,
        rationale: (raw.rationale as string).trim(),
        ...(targetNpcId !== undefined ? { targetNpcId } : {}),
        ...(targetTileId !== undefined ? { targetTileId } : {}),
        ...(targetFactionId !== undefined ? { targetFactionId } : {}),
      },
    },
  };
}

export interface NpcPlanBatchValidated {
  kind: 'npc_plan_batch';
  plans: NpcPlanValidated[];
}

/**
 * 批量 NPC 计划校验（P22）：一次可提议 1-3 个不同活跃 NPC 的目标；
 * 每项都复用 validateNpcPlan 的字段/引用/境界校验，拒绝重复 NPC 与越界项。
 */
export function validateNpcPlanBatch(
  raw: unknown,
  ctx: { state?: GameState; maxPlans?: number; candidateIds?: readonly number[] },
): ValidationResult<NpcPlanBatchValidated> {
  const issues: ProposalIssue[] = [];
  const maxPlans = Math.min(3, Math.max(1, ctx.maxPlans ?? 3));
  if (!isRecord(raw)) return { ok: false, kind: 'npc_plan', issues: [{ path: '$', message: '批量计划必须是对象' }] };
  const allowed = ['kind', 'plans'];
  for (const k of Object.keys(raw)) {
    if (!allowed.includes(k)) issues.push({ path: k, message: `字段不在白名单内：${k}` });
  }
  if (raw.kind !== 'npc_plan_batch' && raw.kind !== 'npc_plan') {
    issues.push({ path: 'kind', message: 'kind 必须为 npc_plan_batch' });
  }
  if (!Array.isArray(raw.plans)) {
    issues.push({ path: 'plans', message: 'plans 必须是数组' });
    return { ok: false, kind: 'npc_plan', issues };
  }
  if (raw.plans.length < 1 || raw.plans.length > maxPlans) {
    issues.push({ path: 'plans', message: `plans 数量必须为 1-${maxPlans}` });
  }
  const seen = new Set<number>();
  const plans: NpcPlanValidated[] = [];
  raw.plans.forEach((item, i) => {
    if (!isRecord(item)) {
      issues.push({ path: `plans[${i}]`, message: '计划项必须是对象' });
      return;
    }
    for (const k of Object.keys(item)) {
      if (!['npcId', 'goal', 'kind', 'priority', 'rationale', 'targetNpcId', 'targetTileId', 'targetFactionId'].includes(k)) {
        issues.push({ path: `plans[${i}].${k}`, message: `字段不在白名单内：${k}` });
      }
    }
    const npcId = item.npcId;
    if (typeof npcId !== 'number' || !Number.isInteger(npcId)) {
      issues.push({ path: `plans[${i}].npcId`, message: 'npcId 必须是整数' });
      return;
    }
    if (seen.has(npcId)) {
      issues.push({ path: `plans[${i}].npcId`, message: '同一 NPC 不得重复出现' });
      return;
    }
    seen.add(npcId);
    if (ctx.candidateIds && !ctx.candidateIds.includes(npcId)) {
      issues.push({ path: `plans[${i}].npcId`, message: 'NPC 不在本次候选列表内' });
      return;
    }
    if (ctx.state) {
      const npc = ctx.state.npcs.find((n) => n.id === npcId);
      if (!npc || !npc.alive || !npc.active) {
        issues.push({ path: `plans[${i}].npcId`, message: 'NPC 不存在、已故或不活跃' });
        return;
      }
    }
    // 兼容两种输出形态：goal 包装或扁平目标字段
    let goalRaw: Record<string, unknown>;
    if (isRecord(item.goal)) {
      goalRaw = item.goal;
    } else {
      const { npcId: _npcId, goal: _goal, ...rest } = item;
      goalRaw = rest;
    }
    const single = validateNpcPlan(goalRaw, { npcId, state: ctx.state });
    if (!single.ok || !single.value) {
      issues.push(...single.issues.map((x) => ({ path: `plans[${i}].${x.path}`, message: x.message })));
      return;
    }
    plans.push(single.value);
  });
  if (issues.length > 0) return { ok: false, kind: 'npc_plan', issues };
  return { ok: true, kind: 'npc_plan', issues: [], value: { kind: 'npc_plan_batch', plans } };
}

export function validateWorldProposal(
  raw: unknown,
  ctx?: { validTemplateIds?: readonly string[]; regionCount?: number },
): ValidationResult<WorldProposalValidated> {
  const issues: ProposalIssue[] = [];
  if (!isRecord(raw)) return { ok: false, kind: 'world', issues: [{ path: '$', message: '提案必须是对象' }] };
  for (const k of Object.keys(raw)) {
    if (!['templateId', 'regionId', 'reason', 'startedTurn', 'endsTurn', 'effects'].includes(k)) {
      issues.push({ path: k, message: `字段不在白名单内：${k}` });
    }
  }
  if ('effects' in raw) issues.push({ path: 'effects', message: '世界提案不得携带数值效果' });
  const valid = ctx?.validTemplateIds ?? WORLD_EVENT_IDS;
  if (typeof raw.templateId !== 'string' || !valid.includes(raw.templateId)) {
    issues.push({ path: 'templateId', message: 'templateId 不在现有模板白名单内' });
  }
  let regionId: number | undefined;
  const regionCount = ctx?.regionCount ?? 4;
  if (raw.regionId !== undefined) {
    if (typeof raw.regionId !== 'number' || !Number.isInteger(raw.regionId) || raw.regionId < 0 || raw.regionId >= regionCount) {
      issues.push({ path: 'regionId', message: `regionId 必须在 0-${regionCount - 1}` });
    } else regionId = raw.regionId;
  }
  if (typeof raw.reason !== 'string' || raw.reason.trim().length === 0 || raw.reason.length > 40) {
    issues.push({ path: 'reason', message: 'reason 必须是 1-40 字符文本' });
  } else if (hasScriptOrMarkup(raw.reason)) {
    issues.push({ path: 'reason', message: 'reason 含非法标记' });
  }
  if (raw.startedTurn !== undefined || raw.endsTurn !== undefined) {
    if (raw.startedTurn !== undefined && (typeof raw.startedTurn !== 'number' || !Number.isInteger(raw.startedTurn))) {
      issues.push({ path: 'startedTurn', message: 'startedTurn 必须是整数' });
    }
    if (raw.endsTurn !== undefined && (typeof raw.endsTurn !== 'number' || !Number.isInteger(raw.endsTurn))) {
      issues.push({ path: 'endsTurn', message: 'endsTurn 必须是整数' });
    } else if (typeof raw.startedTurn === 'number' && typeof raw.endsTurn === 'number' && raw.endsTurn < raw.startedTurn) {
      issues.push({ path: 'endsTurn', message: 'endsTurn 不能早于 startedTurn' });
    }
  }
  if (issues.length > 0) return { ok: false, kind: 'world', issues };
  return {
    ok: true,
    kind: 'world',
    issues: [],
    value: { kind: 'world', templateId: raw.templateId as string, ...(regionId !== undefined ? { regionId } : {}), reason: (raw.reason as string).trim() },
  };
}

export function validateNarrative(
  raw: unknown,
  ctx: { choiceCount: number; titleMax?: number; bodyMax?: number; labelMax?: number },
): ValidationResult<NarrativeValidated> {
  const issues: ProposalIssue[] = [];
  const titleMax = ctx.titleMax ?? 16;
  const bodyMax = ctx.bodyMax ?? 180;
  const labelMax = ctx.labelMax ?? 14;
  if (!isRecord(raw)) return { ok: false, kind: 'narrative', issues: [{ path: '$', message: '叙事必须是对象' }] };
  for (const k of Object.keys(raw)) {
    if (!['title', 'body', 'choicesLabels', 'labels'].includes(k)) {
      issues.push({ path: k, message: `字段不在白名单内：${k}` });
    }
  }
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const body = typeof raw.body === 'string' ? raw.body.trim() : '';
  const labelsRaw = raw.choicesLabels ?? raw.labels;
  if (title.length === 0 || title.length > titleMax) issues.push({ path: 'title', message: `title 必须是 1-${titleMax} 字` });
  if (body.length === 0 || body.length > bodyMax) issues.push({ path: 'body', message: `body 必须是 1-${bodyMax} 字` });
  const labels: string[] = [];
  if (!Array.isArray(labelsRaw)) {
    issues.push({ path: 'choicesLabels', message: 'choicesLabels 必须是数组' });
  } else {
    if (labelsRaw.length !== ctx.choiceCount) issues.push({ path: 'choicesLabels', message: `选项数量必须为 ${ctx.choiceCount}` });
    labelsRaw.forEach((l, i) => {
      if (typeof l !== 'string' || l.trim().length === 0) issues.push({ path: `choicesLabels[${i}]`, message: '选项不得为空' });
      else if (l.length > labelMax) issues.push({ path: `choicesLabels[${i}]`, message: `选项超过 ${labelMax} 字` });
      else labels.push(l.trim());
    });
  }
  for (const t of [title, body, ...labels]) {
    if (hasScriptOrMarkup(t)) issues.push({ path: 'text', message: '包含禁用标记' });
    if (/[0-9０-９]/.test(t)) issues.push({ path: 'text', message: '在线输出不得包含数字' });
  }
  if (issues.length > 0) return { ok: false, kind: 'narrative', issues };
  return { ok: true, kind: 'narrative', issues: [], value: { kind: 'narrative', title, body, choicesLabels: labels } };
}

export interface ValidateEnvelopeContext {
  npcId?: number;
  state?: GameState;
  choiceCount?: number;
  validTemplateIds?: readonly string[];
}

/** 信封总入口：按 kind 分派 */
export function validateEnvelope(raw: unknown, ctx: ValidateEnvelopeContext = {}): ValidationResult {
  const { kind, payload, issues } = unwrapEnvelope(raw);
  if (issues.length > 0 || !kind) return { ok: false, issues };
  if (kind === 'event') return validateEventProposal(payload) as ValidationResult;
  if (kind === 'npc_plan') {
    if (ctx.npcId === undefined) return { ok: false, kind, issues: [{ path: 'npcId', message: '缺少 npcId 上下文' }] };
    return validateNpcPlan(payload, { npcId: ctx.npcId, state: ctx.state }) as ValidationResult;
  }
  if (kind === 'world') {
    return validateWorldProposal(payload, { validTemplateIds: ctx.validTemplateIds }) as ValidationResult;
  }
  return validateNarrative(payload, { choiceCount: ctx.choiceCount ?? 0 }) as ValidationResult;
}

/** 静态检查：事件模板可选字段/效果均已过白名单（供测试断言） */
export function assertEnvelopeSafety(raw: unknown): boolean {
  return validateEnvelope(raw, { npcId: 1, choiceCount: 2 }).ok;
}

// 保持链条相关导出被引用（防止 tree-shake 与测试导入失误）
export { CHAINS, chainProgressKey, chainDoneKey, chainOfTemplate, activeChainTemplateIds };


/** P22：在线 NPC 台词校验（≤80 字、无数字/英文/标记，供运行时与 UI 共用） */
export function validateDialogueText(raw: unknown, maxLen = 80): ValidationResult<{ text: string }> {
  const issues: ProposalIssue[] = [];
  if (typeof raw !== 'string') return { ok: false, issues: [{ path: '$', message: '台词必须是字符串' }] };
  const text = raw.trim();
  if (text.length === 0 || text.length > maxLen) issues.push({ path: '$', message: `台词必须是 1-${maxLen} 字` });
  if (hasScriptOrMarkup(text)) issues.push({ path: '$', message: '台词含非法标记' });
  if (/[0-9０-９]/.test(text)) issues.push({ path: '$', message: '在线台词不得包含数字' });
  if (/[A-Za-z]{3,}/.test(text)) issues.push({ path: '$', message: '在线台词不得包含英文' });
  if (issues.length > 0) return { ok: false, issues };
  return { ok: true, issues: [], value: { text } };
}

/** P22：世界叙事摘要（编年史/传闻 AI 润色）校验：只换说法，≤120 字无数字/标记 */
export function validateWorldNarrative(raw: unknown, maxLen = 120): ValidationResult<{ text: string }> {
  const issues: ProposalIssue[] = [];
  if (!isRecord(raw)) return { ok: false, issues: [{ path: '$', message: '世界叙事必须是对象' }] };
  for (const k of Object.keys(raw)) {
    if (k !== 'text') issues.push({ path: k, message: `字段不在白名单内：${k}` });
  }
  const text = typeof raw.text === 'string' ? raw.text.trim() : '';
  if (text.length === 0 || text.length > maxLen) issues.push({ path: 'text', message: `text 必须是 1-${maxLen} 字` });
  if (hasScriptOrMarkup(text)) issues.push({ path: 'text', message: '世界叙事含非法标记' });
  if (/[0-9０-９]/.test(text)) issues.push({ path: 'text', message: '世界叙事不得包含数字' });
  if (issues.length > 0) return { ok: false, issues };
  return { ok: true, issues: [], value: { text } };
}
