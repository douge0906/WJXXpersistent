// 万劫问仙 · 全局图鉴（跨轮回累计发现：灵材 / 丹药 / 法宝 / 符箓 / 阵法 / 灵兽 / 敌人 / 地标 / 境界）
import { REALMS, realmName } from './constants';
import {
  BEAST_BASE,
  BEAST_NAMES,
  FORMATIONS,
  ITEM_DEFS,
  ITEM_IDS,
  PILLS,
  TALISMANS,
  WEAPONS,
  ensureArts,
  parsePillKey,
  type BeastKind,
} from './arts';
import { ENEMY_KINDS, ENEMY_NAMES } from './combat';
import { POI_DEFS, type PoiKind } from '../world/world';
import type { GameState, MetaState } from './types';

export type CodexCategoryId =
  | 'material'
  | 'pill'
  | 'weapon'
  | 'talisman'
  | 'formation'
  | 'beast'
  | 'enemy'
  | 'poi'
  | 'realm';

export interface CodexCategoryDef {
  id: CodexCategoryId;
  name: string;
  icon: string;
}

export const CODEX_CATEGORIES: CodexCategoryDef[] = [
  { id: 'material', name: '灵材', icon: 'icon_pill' },
  { id: 'pill', name: '丹药', icon: 'icon_pill' },
  { id: 'weapon', name: '法宝', icon: 'icon_sword' },
  { id: 'talisman', name: '符箓', icon: 'icon_talisman' },
  { id: 'formation', name: '阵法', icon: 'rune_array' },
  { id: 'beast', name: '灵兽', icon: 'beast_wolf' },
  { id: 'enemy', name: '敌修', icon: 'beast_tiger' },
  { id: 'poi', name: '地标', icon: 'rune_talisman' },
  { id: 'realm', name: '境界', icon: 'portrait_hero' },
];

export interface CodexEntry {
  id: string;
  category: CodexCategoryId;
  name: string;
  desc: string;
}

export const POI_KINDS = Object.keys(POI_DEFS) as PoiKind[];

/** 全部图鉴条目（顺序即展示顺序） */
export const CODEX_ENTRIES: CodexEntry[] = [
  ...ITEM_IDS.map((id) => ({
    id: `item:${id}`,
    category: 'material' as const,
    name: ITEM_DEFS[id].name,
    desc: ITEM_DEFS[id].desc,
  })),
  ...PILLS.map((p) => ({ id: `pill:${p.id}`, category: 'pill' as const, name: p.name, desc: p.desc })),
  ...WEAPONS.map((w) => ({ id: `weapon:${w.id}`, category: 'weapon' as const, name: w.name, desc: w.desc })),
  ...TALISMANS.map((t) => ({ id: `talisman:${t.id}`, category: 'talisman' as const, name: t.name, desc: t.desc })),
  ...FORMATIONS.map((f) => ({ id: `formation:${f.id}`, category: 'formation' as const, name: f.name, desc: f.desc })),
  ...(Object.keys(BEAST_NAMES) as BeastKind[]).map((k) => ({
    id: `beast:${k}`,
    category: 'beast' as const,
    name: BEAST_NAMES[k],
    desc: BEAST_BASE[k].desc,
  })),
  ...ENEMY_KINDS.map((k) => ({
    id: `enemy:${k}`,
    category: 'enemy' as const,
    name: ENEMY_NAMES[k],
    desc: `游荡世间的${ENEMY_NAMES[k]}，见之当心。`,
  })),
  ...POI_KINDS.map((k) => ({
    id: `poi:${k}`,
    category: 'poi' as const,
    name: POI_DEFS[k].label,
    desc: `常见人物：${POI_DEFS[k].role}。`,
  })),
  ...REALMS.map((r, i) => ({
    id: `realm:${i}`,
    category: 'realm' as const,
    name: r.name,
    desc: `寿元 ${r.lifespan} 载，突破需修为 ${r.cultivationNeeded}。${i >= 3 ? '踏入此境须渡天劫。' : ''}`,
  })),
];

const ENTRY_MAP: Map<string, CodexEntry> = new Map(CODEX_ENTRIES.map((e) => [e.id, e]));

export function codexEntry(id: string): CodexEntry | undefined {
  return ENTRY_MAP.get(id);
}

export function isCodexKnown(meta: MetaState, id: string): boolean {
  return !!meta.codex && typeof meta.codex[id] === 'number';
}

/** 记录一条图鉴发现；首次发现返回 true */
export function recordCodexEntry(meta: MetaState, id: string, at = Date.now()): boolean {
  if (!ENTRY_MAP.has(id)) return false;
  if (!meta.codex) meta.codex = {};
  if (typeof meta.codex[id] === 'number') return false;
  meta.codex[id] = at;
  return true;
}

export interface CodexProgress {
  found: number;
  total: number;
  byCategory: Record<CodexCategoryId, { found: number; total: number }>;
}

export function codexProgress(meta: MetaState): CodexProgress {
  const byCategory = {} as Record<CodexCategoryId, { found: number; total: number }>;
  for (const c of CODEX_CATEGORIES) byCategory[c.id] = { found: 0, total: 0 };
  let found = 0;
  for (const e of CODEX_ENTRIES) {
    byCategory[e.category].total += 1;
    if (isCodexKnown(meta, e.id)) {
      byCategory[e.category].found += 1;
      found += 1;
    }
  }
  return { found, total: CODEX_ENTRIES.length, byCategory };
}

/** 把背包键（材料 / 丹药（含品质后缀）/ 符箓）换算成图鉴条目 id；未知键返回 null */
export function codexIdForInventoryKey(key: string): string | null {
  const pill = parsePillKey(key);
  if (pill) return `pill:${pill.pill.id}`;
  if (key in ITEM_DEFS) return `item:${key}`;
  if (TALISMANS.some((t) => t.id === key)) return `talisman:${key}`;
  return null;
}

/** 从当前角色状态同步一批图鉴发现（背包、法宝、阵法、灵兽、当前境界），返回本次新发现的条目 id */
export function syncCodexFromState(meta: MetaState, state: GameState, at = Date.now()): string[] {
  const ids = new Set<string>();
  for (const [key, n] of Object.entries(state.inventory ?? {})) {
    if ((n ?? 0) <= 0) continue;
    const id = codexIdForInventoryKey(key);
    if (id) ids.add(id);
  }
  const arts = ensureArts(state);
  if (arts.weapon) ids.add(`weapon:${arts.weapon.id}`);
  if (arts.formation) ids.add(`formation:${arts.formation}`);
  if (arts.beast) ids.add(`beast:${arts.beast.kind}`);
  for (const k of arts.tamed ?? []) ids.add(`beast:${k}`);
  ids.add(`realm:${state.character.realmIndex}`);
  const newly: string[] = [];
  for (const id of ids) {
    if (recordCodexEntry(meta, id, at)) newly.push(id);
  }
  return newly;
}

/** 境界名（用于图鉴摘要展示） */
export function codexRealmLabel(meta: MetaState): string {
  let best = 0;
  for (let i = 0; i < REALMS.length; i++) {
    if (isCodexKnown(meta, `realm:${i}`)) best = i;
  }
  return realmName(best);
}
