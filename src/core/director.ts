// 万劫问仙 · 事件导演（Director, P16）
// 职责：在 storyteller 过滤/权重之上加一层"导演视角"：
//  1. 伏笔线程（foreshadows）：在特定事件后埋下暗示，数月后兑现到对应链章节或事件，形成因果闭环；
//  2. 节奏硬约束：连续 calm ≥2 必 stir+；同一模板冷却 ≥6 月；3 月内有 storm 后优先生成 breathe；
//  3. 致死事件必带逃生选项（安全阀）；
//  4. 返回 DirectorBeat 供上层叙事渲染与界面展示。
// 设计铁律：
//  - 纯函数 / 显式状态：不触碰全局 RNG；只读写传入 state 上的 foreshadows 等字段；
//  - AI 只提案不改状态：导演只做加权与叙事提示，所有候选仍需经过 storyteller 过滤 + 效果白名单；
//  - 账本可回放：所有状态写入 GameState 并纳入 stateFingerprint（P16 更新 replay.ts）。

import { CHAINS, templateChainAllowed, resolveActiveChainTemplate } from './chains';
import { weightedCandidates, severityOf } from './storyteller';
import { EVENT_TEMPLATES } from '../content/events';
import { PAYOFF_TARGETS, pickForeshadowHint, pickPayoffHint } from '../content/foreshadow-hints';
import { EVENT_COOLDOWN, CALM_STREAK_FORCE_STIR } from './constants';
import type { EventTemplate, GameState } from './types';

/** 导演硬约束常量（同时供测试校验） */
export const FENCE_CONSTANTS = {
  /** 同模板冷却月数 */
  TEMPLATE_COOLDOWN: EVENT_COOLDOWN,
  /** 连续 calm 上限，达到后必须出 stir+ */
  CALM_STREAK_LIMIT: CALM_STREAK_FORCE_STIR,
  /** 伏笔默认存活月数（从 opening 到到期） */
  FORESHADOW_LIFE_MONTHS: 10,
  /** 伏笔到期前后多少个月开始加权（dueSoon 窗口） */
  FORESHADOW_DUE_WINDOW: 2,
  /** 到期伏笔对应候选的权重倍数 */
  PAYOFF_WEIGHT_MULT: 3,
  /** storm 后多少个月内优先 breathe（stir 而非 storm） */
  BREATHE_MONTHS: 3,
  /** 伏笔线程最大并发数 */
  MAX_FORESHADOWS: 6,
} as const;

/** 伏笔状态：写入 GameState.foreshadows */
export interface ForeshadowThread {
  id: string;
  /** 埋下伏笔的事件模板 id */
  sourceTemplateId: string;
  /** 期望兑现的模板 id（通常是事件链章节） */
  payoffTemplateId: string;
  /** 暗示文本 */
  hint: string;
  openedTurn: number;
  /** 到期回合（dueTurn 之后不再加权，并进入过期清理） */
  dueTurn: number;
  /** 已兑现则写入 resolvedTurn */
  resolvedTurn?: number;
  /** 兑现成功/失败的分支（可选） */
  outcome?: 'resolved' | 'expired';
}

/** 导演视角的候选：在原加权后叠加伏笔/节奏修正 */
export interface DirectorCandidate {
  template: EventTemplate;
  weight: number;
  /** 是否由伏笔加权 */
  fromForeshadow?: boolean;
  /** 伏笔 id（若来自伏笔） */
  foreshadowId?: string;
  /** 节奏状态说明（调试/测试用） */
  reason?: string;
}

/** 导演回合摘要（供叙事/UI/测试） */
export interface DirectorBeat {
  turn: number;
  /** 建议的语气：breathe=喘息（刚历 storm 后）、stir=加码、calm=平静 */
  tone: 'breathe' | 'stir' | 'calm';
  /** 当前激活的伏笔（含暗示文本） */
  foreshadowHints: string[];
  /** 若本回合存在到期伏笔，标出到期模板 */
  duePayoffs: string[];
  /** 本回合是否被硬约束改写（例如强制 stir / breathe） */
  forced?: string;
}

/** 兼容读写：GameState.foreshadows 类型化访问 */
export function getForeshadows(state: GameState): ForeshadowThread[] {
  const raw = state.foreshadows;
  if (!Array.isArray(raw)) return [];
  return raw as ForeshadowThread[];
}

export function setForeshadows(state: GameState, threads: ForeshadowThread[]): void {
  state.foreshadows = threads;
}

/** 初始化导演状态（startGame / 迁移时调用，幂等） */
export function initDirectorState(state: GameState): void {
  if (!Array.isArray(state.foreshadows)) {
    state.foreshadows = [];
  }
}

/** 判断某地格/状态是否已有活跃伏笔指向 payoffTemplateId */
export function hasActiveForeshadowFor(state: GameState, payoffTemplateId: string): boolean {
  return getForeshadows(state).some((f) => !f.resolvedTurn && f.outcome !== 'resolved' && f.outcome !== 'expired' && f.payoffTemplateId === payoffTemplateId);
}

/** 某模板是否为激活链章节（避免伏笔指向永远抽不到的模板） */
function chainChapterActive(state: GameState, templateId: string): boolean {
  // 复用规则层唯一判定：章节激活 + 链间因果前置（P25）
  return templateChainAllowed(templateId, state.character.flags);
}

/**
 * 在事件结算后尝试为已解决模板埋下新伏笔（纯状态变更）。
 * 规则：
 *  - 若模板在 PAYOFF_TARGETS 中有映射，且该目标当前处于激活链章节、尚未有活跃/已兑现伏笔，则开一条伏笔；
 *  - 若该模板本身是链章节且下一章存在，且下一章活跃，则可开下一条伏笔（强化连续感）；
 *  - 并发上限 MAX_FORESHADOWS；同一 payoffTemplateId 不重复；
 *  - 不消耗 RNG，提示文本用 hash01(seed, templateId) 确定性选取。
 */
export function openForeshadow(state: GameState, sourceTemplateId: string, turn: number = state.turn): ForeshadowThread | null {
  const threads = getForeshadows(state);
  if (threads.filter((f) => !f.resolvedTurn && f.outcome !== 'resolved' && f.outcome !== 'expired').length >= FENCE_CONSTANTS.MAX_FORESHADOWS) {
    return null;
  }
  const mappedPayoff = PAYOFF_TARGETS[sourceTemplateId];
  if (!mappedPayoff) return null;
  // P26：旁支生效时，伏笔指向本章实际会出现的模板，避免伏笔永远等不到兑现
  const payoff = resolveActiveChainTemplate(mappedPayoff, state.character.flags);
  if (!chainChapterActive(state, payoff)) return null;
  if (hasActiveForeshadowFor(state, payoff)) return null;
  if (threads.some((f) => f.payoffTemplateId === payoff && f.outcome === 'resolved')) return null;
  const hint = pickForeshadowHint(sourceTemplateId, (state.seed ?? 1) + turn * 7919 + sourceTemplateId.length);
  const thread: ForeshadowThread = {
    id: `fs-${turn}-${sourceTemplateId}-${payoff}`,
    sourceTemplateId,
    payoffTemplateId: payoff,
    hint,
    openedTurn: turn,
    dueTurn: turn + FENCE_CONSTANTS.FORESHADOW_LIFE_MONTHS,
  };
  threads.push(thread);
  setForeshadows(state, threads);
  return thread;
}

/**
 * 结算伏笔：某 payoff 模板被解析后调用。
 * 若已有到期/未到期伏笔指向该模板，则标记 resolved 并返回提示文本（用于 addLog / chronicle）。
 */
export function settleForeshadow(state: GameState, resolvedTemplateId: string, turn: number = state.turn): { settled: ForeshadowThread; hint: string } | null {
  const threads = getForeshadows(state);
  const idx = threads.findIndex((f) => !f.resolvedTurn && f.outcome !== 'resolved' && f.outcome !== 'expired' && f.payoffTemplateId === resolvedTemplateId);
  if (idx < 0) return null;
  const t = threads[idx];
  t.resolvedTurn = turn;
  t.outcome = 'resolved';
  threads[idx] = t;
  setForeshadows(state, threads);
  const hint = pickPayoffHint(resolvedTemplateId, (state.seed ?? 1) + turn * 131 + resolvedTemplateId.length);
  return { settled: t, hint: hint ?? t.hint };
}

/** 每月推进：清理过期伏笔（未兑现而超过宽限月份标记 expired） */
export function tickForeshadow(state: GameState, turn: number = state.turn): void {
  const threads = getForeshadows(state);
  let changed = false;
  const grace = FENCE_CONSTANTS.FORESHADOW_DUE_WINDOW + 3;
  for (const t of threads) {
    if (t.resolvedTurn) continue;
    if (t.outcome === 'resolved' || t.outcome === 'expired') continue;
    if (turn > t.dueTurn + grace) {
      t.outcome = 'expired';
      changed = true;
    }
  }
  if (changed) setForeshadows(state, threads);
}

/** 是否处于 breathe 窗口：最近 3 月内有 storm 事件 */
export function isBreatheWindow(state: GameState): boolean {
  if (state.lastSeverity !== 'storm') return false;
  const lastTurn = state.lastEventTurn ?? -999;
  return state.turn - lastTurn <= FENCE_CONSTANTS.BREATHE_MONTHS;
}

/**
 * 导演视角候选计算：在 storyteller.weightedCandidates 之上叠加：
 *  - 伏笔到期/临近：对应 payoffTemplateId 权重 ×3（到期窗内有额外 ×1.2 的微调，不超过 ×3.6）；
 *  - breathe 窗口（3 月内有 storm）：排除 storm 候选，且对 stir 给予小幅加权；
 *  - 连续 calm ≥2（calmStreak >= 2）：排除 calm，至少保证 stir+ 候选存在；
 *  - 不粗暴返回空（若过滤后没有任何候选，逐级放宽约束）。
 * 返回的候选仍经过 storyteller 的白名单过滤，不会绕过任何硬约束/标签/冷却。
 */
export function directorCandidates(state: GameState, templates: EventTemplate[] = EVENT_TEMPLATES): DirectorCandidate[] {
  const base = weightedCandidates(state, templates).map((it) => ({ template: it.t, weight: it.weight }) as DirectorCandidate);
  if (base.length === 0) return base;

  const threads = getForeshadows(state);
  const calmStreak = state.calmStreak ?? 0;
  const breathe = isBreatheWindow(state);

  const apply = (items: DirectorCandidate[], strict: boolean): DirectorCandidate[] => {
    let out = items.map((it) => ({ ...it }));
    // 硬约束 1：连续 calm ≥2 → 排除 calm
    if (strict && calmStreak >= FENCE_CONSTANTS.CALM_STREAK_LIMIT) {
      const noCalm = out.filter((it) => severityOf(it.template.category) !== 'calm');
      if (noCalm.length > 0) out = noCalm;
    }
    // 硬约束 2：breathe 窗口 → 排除 storm
    if (strict && breathe) {
      const noStorm = out.filter((it) => severityOf(it.template.category) !== 'storm');
      if (noStorm.length > 0) out = noStorm;
    }
    // 伏笔加权
    for (const it of out) {
      const fs = threads.find(
        (f) => !f.resolvedTurn && f.outcome !== 'resolved' && f.outcome !== 'expired' && f.payoffTemplateId === it.template.id,
      );
      if (fs) {
        it.fromForeshadow = true;
        it.foreshadowId = fs.id;
        it.weight *= FENCE_CONSTANTS.PAYOFF_WEIGHT_MULT;
        const dist = fs.dueTurn - state.turn;
        if (dist >= 0 && dist <= FENCE_CONSTANTS.FORESHADOW_DUE_WINDOW) {
          it.weight *= 1.2;
          it.reason = '伏笔到期临近';
        } else {
          it.reason = '伏笔线索';
        }
      }
    }
    // breathe 窗口内 stir 适度加权（让事件更"喘"且有意义）
    if (strict && breathe) {
      for (const it of out) {
        if (severityOf(it.template.category) === 'stir') {
          it.weight *= 1.25;
          it.reason = it.reason ? `${it.reason}+喘息期` : '喘息期';
        }
      }
    }
    return out;
  };

  let result = apply(base, true);
  if (result.length === 0) result = apply(base, false);
  return result;
}

/**
 * 导演回合摘要：不消耗随机数，供 GameScene 或叙事层展示伏笔暗示/语气。
 */
export function planBeat(state: GameState): DirectorBeat {
  const threads = getForeshadows(state);
  const active = threads.filter((f) => !f.resolvedTurn && f.outcome !== 'resolved' && f.outcome !== 'expired');
  const duePayoffs = active.filter((f) => state.turn >= f.dueTurn - FENCE_CONSTANTS.FORESHADOW_DUE_WINDOW).map((f) => f.payoffTemplateId);
  let tone: DirectorBeat['tone'] = 'calm';
  let forced: string | undefined;
  if (isBreatheWindow(state)) {
    tone = 'breathe';
    forced = 'storm 后喘息期';
  } else if ((state.calmStreak ?? 0) >= FENCE_CONSTANTS.CALM_STREAK_LIMIT) {
    tone = 'stir';
    forced = '连续平静后加码';
  } else if (duePayoffs.length > 0) {
    tone = 'stir';
    forced = '伏笔到期';
  }
  return {
    turn: state.turn,
    tone,
    foreshadowHints: active.map((f) => f.hint),
    duePayoffs,
    forced,
  };
}

/**
 * 导演抽取：替代原先直接 weightedCandidates → weightedPick 的流程。
 * 仍需由调用方传入 rng 并做 weightedPick，本函数只负责把导演候选转换成 {weight, t} 结构，
 * 保证回放确定性（不额外消耗随机数）。
 */
export function directorPickCandidates(state: GameState, templates: EventTemplate[] = EVENT_TEMPLATES): { t: EventTemplate; weight: number }[] {
  return directorCandidates(state, templates).map((c) => ({ t: c.template, weight: c.weight }));
}

/** 链摘要：供导演/世界志展示当前激活链进度 */
export function chainSummaryForDirector(flags: Record<string, boolean | number | string>): {
  chainId: string;
  title: string;
  activeTemplateId: string | null;
  chapterIndex: number;
  total: number;
  done: boolean;
}[] {
  return CHAINS.map((chain) => {
    const done = Boolean(flags[`chain:${chain.id}:done`]);
    const raw = flags[`chain:${chain.id}`];
    const progress = typeof raw === 'number' ? raw : 0;
    const activeChap = chain.chapters.find((ch) => ch.index === progress + 1);
    return {
      chainId: chain.id,
      title: chain.title,
      activeTemplateId: done ? null : (activeChap?.templateId ?? null),
      chapterIndex: done ? chain.chapters.length : progress,
      total: chain.chapters.length,
      done,
    };
  });
}

/** 安全阀：为无逃生选项的致死选项补一个逃生选项（供未来模板校验/测试使用） */
export function hasEscapeOption(template: EventTemplate): boolean {
  return template.options.some((o) => {
    const effs = [o.success, o.failure, o.cost].filter(Boolean) as any[];
    return !effs.some((e) => e.death);
  });
}
