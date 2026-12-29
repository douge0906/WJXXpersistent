// 万劫问仙 · AI 叙事渲染（P16）
// 铁律：AI 只换说法，不改数值。渲染结果只写展示态（logs / lastResolution.lines / narration），
// 校验：长度上限、选项数量一致、禁脚本/URL/标记、禁在线输出捏造数字；任何失败自动回退离线渲染，不抛异常。

import { hash01 } from '../core/npc';
import {
  buildBeatFromEvent,
  renderBeatOffline,
  validateRenderedBeat,
  NARRATIVE_BANNED,
  type NarrativeBeat,
  type RenderedBeat,
} from '../core/narrative';
import {
  NARRATIVE_TITLE_MAX,
  NARRATIVE_BODY_MAX,
  NARRATIVE_LABEL_MAX,
  DIALOGUE_TEMPLATES,
} from '../content/narrative-variants';
import { EVENT_TEMPLATES } from '../content/events';
import type { GameState } from '../core/types';

/** 在线叙事提供方：只接文本生成请求，不接触 GameState */
export interface NarrativeProvider {
  readonly id: string;
  readonly online: boolean;
  /** 返回一个 JSON 对象（{title, body, choicesLabels}）；失败/超时由调用方捕获 */
  render(req: NarrativeRequest): Promise<unknown>;
}

export interface NarrativeRequest {
  system: string;
  user: string;
  maxTokens: number;
}

/** 在线输出长度上限（与离线一致） */
export const NARRATOR_LIMITS = {
  TITLE: NARRATIVE_TITLE_MAX,
  BODY: NARRATIVE_BODY_MAX,
  LABEL: NARRATIVE_LABEL_MAX,
  DIALOGUE: 80,
} as const;

const SYSTEM_PROMPT =
  '你是修仙题材叙事助手。只做文字润色，严禁改变任何数值、选项数量与因果关系。' +
  '返回 JSON：{"title": string, "body": string, "choicesLabels": string[]}。' +
  `标题≤${NARRATIVE_TITLE_MAX}字，正文≤${NARRATIVE_BODY_MAX}字，每个选项≤${NARRATIVE_LABEL_MAX}字，` +
  '不得包含任何数字、网址、英文标签或 HTML。';

function buildPrompt(beat: NarrativeBeat): string {
  const choices = beat.choices.map((c) => `${c.id}: ${c.label}${c.hint ? `（${c.hint}）` : ''}`).join('\n');
  return [
    `语气：${beat.tone}`,
    `原题：${beat.title}`,
    `原文：${beat.body}`,
    `选项（数量必须保持 ${beat.choices.length} 个，顺序不变）：`,
    choices,
    `事实（不可更改）：境界=${beat.facts.realm ?? '未知'}，势力=${beat.facts.faction ?? '无'}`,
  ].join('\n');
}

function containsDigit(s: string): boolean {
  return /[0-9０-９]/.test(s);
}

function checkOnlineShape(raw: unknown, beat: NarrativeBeat): { ok: true; beat: RenderedBeat } | { ok: false; why: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, why: '非对象输出' };
  const obj = raw as Record<string, unknown>;
  const labels = obj.choicesLabels ?? obj.labels;
  const rendered: Partial<RenderedBeat> = {
    title: typeof obj.title === 'string' ? obj.title.trim() : undefined,
    body: typeof obj.body === 'string' ? obj.body.trim() : undefined,
    labels: Array.isArray(labels) ? labels.map((l) => (typeof l === 'string' ? l.trim() : '')) : undefined,
  };
  const issues = validateRenderedBeat(rendered, beat);
  if (issues.length > 0) return { ok: false, why: issues.map((i) => i.message).join(';') };
  // 在线输出禁止捏造数字（离线变体不受此限）
  for (const t of [rendered.title ?? '', rendered.body ?? '', ...(rendered.labels ?? [])]) {
    if (containsDigit(t)) return { ok: false, why: '在线输出包含数字' };
  }
  return { ok: true, beat: rendered as RenderedBeat };
}

/**
 * 在线渲染：调用 provider 渲染 NarrativeBeat。
 * 任何异常/超时/校验失败都回退离线渲染（同 seed 确定性），永远不抛出。
 */
export async function renderBeatOnline(
  beat: NarrativeBeat,
  provider: NarrativeProvider | null | undefined,
  seed: number,
  timeoutMs = 8000,
): Promise<RenderedBeat> {
  const fallback = renderBeatOffline(beat, seed);
  if (!provider || !provider.online) return fallback;
  try {
    const req: NarrativeRequest = {
      system: SYSTEM_PROMPT,
      user: buildPrompt(beat),
      maxTokens: 300,
    };
    const raw = await Promise.race([
      provider.render(req),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
    ]);
    const checked = checkOnlineShape(raw, beat);
    if (!checked.ok) return fallback;
    return checked.beat;
  } catch {
    return fallback;
  }
}

/** 离线 NPC 套话：由 NPC 档案 + 节拍 + 记忆确定性生成（≤80 字） */
export function renderDialogue(
  npc: { name: string; role: string; trait?: string; factionId?: string },
  beat: NarrativeBeat,
  memoryTexts: string[] = [],
  seed = 1,
): string {
  const mem = memoryTexts.filter(Boolean).slice(0, 2).join('；');
  const pool = beat.tone === 'storm'
    ? DIALOGUE_TEMPLATES.failure
    : beat.tone === 'calm'
      ? DIALOGUE_TEMPLATES.neutral
      : DIALOGUE_TEMPLATES.success;
  let h = 0;
  for (let i = 0; i < beat.beatId.length; i++) h = (Math.imul(h, 31) + beat.beatId.charCodeAt(i)) >>> 0;
  const line = pool[Math.floor(hash01(seed, h, npc.name.length) * pool.length) % pool.length];
  const head = `${npc.name}（${npc.role}）`;
  const core = mem ? `${head}沉吟道：“${line}”${mem.length <= 32 ? `（${mem}）` : ''}` : `${head}道：“${line}”`;
  const body = core.length > NARRATOR_LIMITS.DIALOGUE ? `${core.slice(0, NARRATOR_LIMITS.DIALOGUE - 1)}…` : core;
  return body;
}

const DIALOGUE_BANNED = [...NARRATIVE_BANNED, '```', '{"', '"}'] as const;

function validateDialogue(text: unknown): text is string {
  if (typeof text !== 'string') return false;
  const t = text.trim();
  if (t.length === 0 || t.length > NARRATOR_LIMITS.DIALOGUE) return false;
  for (const b of DIALOGUE_BANNED) if (t.includes(b)) return false;
  if (/[\u{1F300}-\u{1FAFF}]/u.test(t)) return false;
  if (/[A-Za-z]{3,}/.test(t)) return false;
  return true;
}

/**
 * 在线 NPC 对话：prompt 只含 NPC 公开档案 + 该 NPC 至多 5 条记忆 + 1 句场景；
 * 输出 ≤80 字，校验失败回退离线模板，不抛异常。
 */
export async function renderDialogueOnline(
  npc: { name: string; role: string; trait?: string; factionId?: string },
  beat: NarrativeBeat,
  memoryTexts: string[],
  provider: NarrativeProvider | null | undefined,
  seed = 1,
  timeoutMs = 8000,
): Promise<string> {
  const fallback = renderDialogue(npc, beat, memoryTexts, seed);
  if (!provider || !provider.online) return fallback;
  try {
    const mem = memoryTexts.filter(Boolean).slice(0, 5).map((m, i) => `${i + 1}. ${m}`).join('\n');
    const user = [
      `NPC：${npc.name}，身份：${npc.role}${npc.trait ? `，性格：${npc.trait}` : ''}`,
      `记忆：\n${mem || '（无）'}`,
      `场景：${beat.title} —— ${beat.body.slice(0, 60)}`,
      `请用该 NPC 口吻说一句不超过 ${NARRATOR_LIMITS.DIALOGUE} 字的中文台词，不加表情/英文/数字。`,
    ].join('\n');
    const raw = await Promise.race([
      provider.render({ system: '你是修仙世界的 NPC 扮演助手。只返回 JSON：{"text":"台词"}。', user, maxTokens: 120 }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
    ]);
    let text: unknown = raw;
    if (raw && typeof raw === 'object') {
      const obj = raw as Record<string, unknown>;
      text = obj.text ?? obj.line ?? obj.body ?? null;
    }
    return validateDialogue(text) ? text.trim() : fallback;
  } catch {
    return fallback;
  }
}

/** 便捷：从模板 id 构建节拍并渲染（供测试与 UI） */
export function renderTemplateById(state: GameState, templateId: string, seed: number): RenderedBeat | null {
  const tpl = EVENT_TEMPLATES.find((t) => t.id === templateId);
  if (!tpl) return null;
  return renderBeatOffline(buildBeatFromEvent(state, tpl), seed);
}
