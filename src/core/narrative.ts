// 万劫问仙 · 叙事节拍（P16）
// 规则层先产出结构化 NarrativeBeat（facts 均为规则层已算好的数值，文本生成只能换说法，不能改数值）。
// 离线渲染纯确定性：hash01(seed, beatId) 选变体；同一 seed 同一 beat 输出恒定。
// 只写展示态（lastResolution.lines / logs / narration），不进入 stateFingerprint。

import { hash01 } from './npc';
import { severityOf } from './storyteller';
import { optionAvailable } from './engine';
import {
  VARIANT_BY_TONE,
  NARRATIVE_TITLE_MAX,
  NARRATIVE_BODY_MAX,
  NARRATIVE_LABEL_MAX,
  type NarrativeVariants,
} from '../content/narrative-variants';
import type { GameState, EventTemplate, Severity } from './types';

export interface NarrativeChoice {
  id: string;
  label: string;
  hint?: string;
  /** 该选项是否当前可用（规则层判定） */
  available?: boolean;
}

export interface NarrativeBeat {
  beatId: string;
  templateId: string;
  title: string;
  body: string;
  choices: NarrativeChoice[];
  tone: Severity;
  speakerNpcId?: number;
  placeTileId?: number;
  /** 规则层已算好的上下文，文本生成不能改这些数值，只能换说法 */
  facts: {
    realm?: string;
    faction?: string;
    amount?: number;
    [k: string]: string | number | undefined;
  };
}

export interface RenderedBeat {
  title: string;
  body: string;
  labels: string[];
}

function clampLen(s: string, max: number): string {
  return s.length > max ? s.slice(0, max) : s;
}

/** 由事件模板构建结构化节拍（纯函数，不改 state） */
export function buildBeatFromEvent(state: GameState, tpl: EventTemplate, beatId?: string): NarrativeBeat {
  const tier = severityOf(tpl.category);
  return {
    beatId: beatId ?? `${state.turn}:${tpl.id}`,
    templateId: tpl.id,
    title: clampLen(tpl.title, NARRATIVE_TITLE_MAX),
    body: tpl.text,
    choices: tpl.options.map((o) => ({
      id: o.id,
      label: o.label,
      hint: o.hint,
      available: optionAvailable(state, o),
    })),
    tone: tier,
    placeTileId: state.pos,
    facts: {
      realm: state.character.realmId >= 0 ? `realm_${state.character.realmId}` : undefined,
      faction: state.character.sectId ?? undefined,
      amount: state.character.spiritStones,
    },
  };
}

function pickByHash<T>(pool: T[], seed: number, beatId: string, salt: number): T {
  let h = 0;
  for (let i = 0; i < beatId.length; i++) h = (Math.imul(h, 31) + beatId.charCodeAt(i)) >>> 0;
  const idx = Math.floor(hash01(seed, salt, h) * pool.length) % pool.length;
  return pool[idx];
}

function fillTemplate(tpl: string, title: string, body: string): string {
  return tpl.replace('{title}', title).replace('{text}', body);
}

/**
 * 离线渲染：同一 NarrativeBeat + 同一 seed 输出恒定。
 * 只做词库变体拼接，不修改任何数值/选项数量。
 */
export function renderBeatOffline(beat: NarrativeBeat, seed: number): RenderedBeat {
  const v: NarrativeVariants = VARIANT_BY_TONE[beat.tone] ?? VARIANT_BY_TONE.calm;
  const titleTpl = pickByHash(v.titles, seed, beat.beatId, 11);
  const opener = pickByHash(v.openers, seed, beat.beatId, 23);
  const title = clampLen(fillTemplate(titleTpl, beat.title, beat.body), NARRATIVE_TITLE_MAX);
  const body = clampLen(fillTemplate(opener, beat.title, beat.body), NARRATIVE_BODY_MAX);
  const labels = beat.choices.map((choice, i) => {
    const prefix = v.choicePrefixes[(i + seed + beat.beatId.length) % v.choicePrefixes.length];
    const raw = prefix ? `${prefix}${choice.label}` : choice.label;
    return clampLen(raw, NARRATIVE_LABEL_MAX);
  });
  return { title, body, labels };
}

/** 结算旁白（离线）：根据成功/失败与语气挑一句短评 */
export function renderOutcomeLine(beat: NarrativeBeat, success: boolean, seed: number): string {
  const v = VARIANT_BY_TONE[beat.tone] ?? VARIANT_BY_TONE.calm;
  const pool = success ? v.successLines : v.failureLines;
  return pickByHash(pool, seed, beat.beatId, success ? 37 : 41);
}

/** 禁止词校验（离线/在线共用）：输出不得含脚本/URL/标记注入 */
export const NARRATIVE_BANNED = ['script', 'http', '<', '>', '${'] as const;

export interface NarrativeIssue {
  field: string;
  message: string;
}

/** 校验渲染结果（长度 + 禁用词 + 选项数量），返回问题列表 */
export function validateRenderedBeat(
  rendered: Partial<RenderedBeat>,
  beat: NarrativeBeat,
): NarrativeIssue[] {
  const issues: NarrativeIssue[] = [];
  if (typeof rendered.title !== 'string' || rendered.title.length === 0) {
    issues.push({ field: 'title', message: '标题为空' });
  } else if (rendered.title.length > NARRATIVE_TITLE_MAX) {
    issues.push({ field: 'title', message: `标题超过 ${NARRATIVE_TITLE_MAX} 字` });
  }
  if (typeof rendered.body !== 'string' || rendered.body.length === 0) {
    issues.push({ field: 'body', message: '正文为空' });
  } else if (rendered.body.length > NARRATIVE_BODY_MAX) {
    issues.push({ field: 'body', message: `正文超过 ${NARRATIVE_BODY_MAX} 字` });
  }
  if (!Array.isArray(rendered.labels)) {
    issues.push({ field: 'labels', message: '选项缺失' });
  } else {
    if (rendered.labels.length !== beat.choices.length) {
      issues.push({ field: 'labels', message: '选项数量与节拍不一致' });
    }
    rendered.labels.forEach((l, i) => {
      if (typeof l !== 'string' || l.length === 0) {
        issues.push({ field: `labels[${i}]`, message: '选项为空' });
      } else if (l.length > NARRATIVE_LABEL_MAX) {
        issues.push({ field: `labels[${i}]`, message: `选项超过 ${NARRATIVE_LABEL_MAX} 字` });
      }
    });
  }
  const texts = [rendered.title ?? '', rendered.body ?? '', ...(rendered.labels ?? [])];
  for (const t of texts) {
    for (const banned of NARRATIVE_BANNED) {
      if (t.includes(banned)) {
        issues.push({ field: 'text', message: `包含禁用词 ${banned}` });
      }
    }
  }
  return issues;
}
