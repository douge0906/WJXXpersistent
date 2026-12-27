// 万劫问仙 · 事件导演（Storyteller）
// 负责：事件严重度分级、紧张度推进、冷却/节奏硬规则、权重计算、保底判断。
import { EVENT_TEMPLATES } from '../content/events';
import { EVENT_COOLDOWN, RECENT_EVENT_MEMORY, TENSION_PER_SEVERITY, TENSION_DECAY_PER_MONTH, TENSION_MAX, TENSION_STORM_BOOST, TENSION_CALM_SUPPRESS, CALM_STREAK_FORCE_STIR, CALM_GUARANTEE_MONTHS, getRealm } from './constants';
import type { EventCategory, EventTemplate, GameState, Severity, WorldTile } from './types';
import { eventWeightBias, tileAt } from './world';

/** 当前所在地格（避免与 engine 循环依赖） */
function currentTile(state: GameState): WorldTile | undefined {
  return tileAt(state.world ?? [], state.pos ?? -1);
}

/** 是否已可突破（避免与 engine 循环依赖） */
function canBreakthrough(state: GameState): boolean {
  return state.character.cultivation >= getRealm(state.character.realmId).cultivationNeeded && state.character.realmId < 9;
}

/** 事件类别 → 严重度 */
export function severityOf(category: EventCategory): Severity {
  if (category === 'daily') return 'calm';
  if (category === 'adventure' || category === 'sect') return 'stir';
  return 'storm';
}

/** 当前回合是否有到期未兑现的因果（用于 karma 类模板加权） */
export function hasDueKarma(state: GameState): boolean {
  return (state.karma ?? []).some((k) => !k.resolved && !k.failed && k.dueTurn <= state.turn);
}

/** 当月无事件时调用：紧张度自然衰减 */
export function decayTension(state: GameState): void {
  state.tension = Math.max(0, (state.tension ?? 0) - TENSION_DECAY_PER_MONTH);
}

/** 事件结算后调用：按严重度加紧张度并更新节奏记录 */
export function registerEventOutcome(state: GameState, template: EventTemplate): void {
  const sev = severityOf(template.category);
  const delta = TENSION_PER_SEVERITY[sev];
  state.tension = Math.max(0, Math.min(TENSION_MAX, (state.tension ?? 0) + delta));
  state.lastSeverity = sev;
  state.recentEvents = [...(state.recentEvents ?? []), template.id].slice(-RECENT_EVENT_MEMORY);
  state.calmStreak = sev === 'calm' ? (state.calmStreak ?? 0) + 1 : 0;
  state.lastEventTurn = state.turn;
}

/** 是否应当强制触发事件（平静保底）：距上次事件 ≥ CALM_GUARANTEE_MONTHS 月 */
export function shouldGuaranteeEvent(state: GameState): boolean {
  return state.turn - (state.lastEventTurn ?? 0) >= CALM_GUARANTEE_MONTHS;
}

/**
 * 按当前状态过滤可触发模板：
 * - 基础条件（once / 境界 / 年龄 / 标记 / 冷却）
 * - 硬规则：连续 2 个 calm 后排除 calm；上一事件是 storm 时排除 storm
 */
export function filterCandidates(state: GameState, templates: EventTemplate[] = EVENT_TEMPLATES): EventTemplate[] {
  const c = state.character;
  const lastSeverity = state.lastSeverity ?? null;
  const calmStreak = state.calmStreak ?? 0;
  const base = templates.filter((t) => {
    if (t.once && state.usedTemplates.includes(t.id)) return false;
    if (t.minRealm !== undefined && c.realmId < t.minRealm) return false;
    if (t.maxRealm !== undefined && c.realmId > t.maxRealm) return false;
    if (t.minAge !== undefined && c.age < t.minAge) return false;
    if (t.maxAge !== undefined && c.age > t.maxAge) return false;
    if (t.requiresFlag && !c.flags[t.requiresFlag]) return false;
    if (t.excludesFlag && c.flags[t.excludesFlag]) return false;
    const last = state.templateLastTurn[t.id];
    if (last !== undefined && state.turn - last < EVENT_COOLDOWN) return false;
    const sev = severityOf(t.category);
    if (calmStreak >= CALM_STREAK_FORCE_STIR && sev === 'calm') return false;
    if (lastSeverity === 'storm' && sev === 'storm') return false;
    return true;
  });
  // 近期不重复：最近 RECENT_EVENT_MEMORY 个事件内的模板不再抽取；
  // 若池子被压得太小（<2 个候选），逐级缩短记忆窗口直至放宽到全量。
  const recent = state.recentEvents ?? [];
  if (recent.length === 0) return base;
  for (let keep = Math.min(recent.length, RECENT_EVENT_MEMORY); keep > 0; keep = Math.floor(keep / 2)) {
    const banned = new Set(recent.slice(-keep));
    const pool = base.filter((t) => !banned.has(t.id));
    if (pool.length >= 2 || keep === 1) return pool.length > 0 ? pool : base;
  }
  return base;
}

/** 模板在当前状态下的权重 */
export function templateWeight(state: GameState, t: EventTemplate, tile: ReturnType<typeof currentTile>): number {
  const tileMatch = t.tileTypes ? (tile && t.tileTypes.includes(tile.type) ? 2.0 : 0.25) : 1;
  let w = t.weight * tileMatch * eventWeightBias(t.category, tile);
  const sev = severityOf(t.category);
  const tension = state.tension ?? 0;
  // 导演修正：紧张度高 → storm 更常见、calm 被压制
  if (sev === 'storm') w *= 1 + (tension / 100) * TENSION_STORM_BOOST;
  if (sev === 'calm' && tension > 60) w *= TENSION_CALM_SUPPRESS;
  if (t.category === 'heart_demon' && state.character.heartDemon >= 40) w *= 2;
  if (t.category === 'tribulation' && canBreakthrough(state)) w *= 2;
  if (t.tags?.includes('karma') && hasDueKarma(state)) w *= 2.5;
  return w;
}

/** 计算带权候选列表（供 pickEvent 与测试使用） */
export function weightedCandidates(state: GameState, templates: EventTemplate[] = EVENT_TEMPLATES): { t: EventTemplate; weight: number }[] {
  const tile = currentTile(state);
  return filterCandidates(state, templates).map((t) => ({ t, weight: templateWeight(state, t, tile) }));
}
