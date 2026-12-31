// 万劫问仙 · 游戏状态与规则层（新局、日志、记忆、效果结算、突破）
import {
  AGE_MS_PER_YEAR,
  REALMS,
  SAVE_VERSION,
  TRIBULATION_FROM_REALM,
  lifespanFor,
  realmName,
} from './constants';
import { createCharacter } from './character';
import { DEFAULT_DIFFICULTY, normalizeDifficulty, type DifficultyId } from './difficulty';
import { syncTechniqueStats, techniqueCultivationMult } from './techniques';
import { fingerCultivationMult, fingerStoneMult, recordSystemStones } from './golden';
import { caveCultivationMult } from './cave';
import { generateWorld, findSpawn, type World } from '../world/world';
import type { CharacterDraft, GameState, JournalEntry } from './types';
import type { GameEffect } from '../ai/schemas';

export const WORLD_SIZE = 160;
const JOURNAL_CAP = 80;
const MEMORY_CAP = 40;

/** 创建一局新游戏（世界种子确定、可存档回放） */
export function createNewGame(
  draft: CharacterDraft,
  seed?: number,
  difficulty: DifficultyId = DEFAULT_DIFFICULTY,
): { state: GameState; world: World } {
  const s = (seed ?? ((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0)) >>> 0;
  const world = generateWorld(s, WORLD_SIZE, WORLD_SIZE);
  const spawn = findSpawn(world);
  const character = createCharacter(draft);
  const state: GameState = {
    version: SAVE_VERSION,
    seed: s,
    createdAt: Date.now(),
    playTimeMs: 0,
    turn: 0,
    character,
    world: { width: world.width, height: world.height, seed: s },
    position: { x: spawn.x + 0.5, y: spawn.y + 0.5 },
    discoveredPoiIds: [],
    visitedPoiIds: [],
    journal: [],
    memories: [],
    aiLog: [],
    flags: {},
    inventory: character.goldenFinger === 'bottle' ? { herb_sun: 1 } : {},
    arts: { weapon: null, formation: null, beast: null, stable: [], candidates: [], tamed: [], customSpells: [] },
    sect: { id: null, contribution: 0, questsDone: 0, tournaments: 0, tournamentWins: 0, joinedAt: 0 },
    techniques: { learned: [], equipped: [] },
    difficulty: normalizeDifficulty(difficulty),
  };
  return { state, world };
}

export function addJournal(
  state: GameState,
  title: string,
  text: string,
  kind: JournalEntry['kind'] = 'story',
): JournalEntry {
  const entry: JournalEntry = {
    id: `j_${state.journal.length + 1}_${Date.now().toString(36)}`,
    title,
    text,
    at: Date.now(),
    kind,
  };
  state.journal.push(entry);
  if (state.journal.length > JOURNAL_CAP) state.journal.splice(0, state.journal.length - JOURNAL_CAP);
  return entry;
}

export function addMemory(state: GameState, text: string): void {
  const t = text.trim();
  if (!t) return;
  state.memories.push({ at: Date.now(), text: t.slice(0, 160) });
  if (state.memories.length > MEMORY_CAP) state.memories.splice(0, state.memories.length - MEMORY_CAP);
}

/**
 * 把 AI 生成的效果按白名单结算到角色身上，返回可直接展示的摘要行。
 * 规则层负责 clamp（AI 只能提案，数值由这里裁决）。
 */
export function applyEffects(state: GameState, effects: GameEffect[]): string[] {
  const c = state.character;
  const lines: string[] = [];
  // 阵法加成：聚灵阵（正修为 ×1.25）、护身阵（负气血 ×0.75）、聚财阵（正灵石 ×1.25）
  const formation = state.arts?.formation ?? null;
  for (const e of effects) {
    let amt = Math.round(e.amount);
    if (!Number.isFinite(amt) || amt === 0) continue;
    if (e.type === 'cultivation' && amt > 0 && formation === 'ju_ling') amt = Math.round(amt * 1.25);
    if (e.type === 'cultivation' && amt > 0) amt = Math.round(amt * techniqueCultivationMult(state));
    if (e.type === 'cultivation' && amt > 0) amt = Math.round(amt * fingerCultivationMult(state));
    if (e.type === 'cultivation' && amt > 0) amt = Math.round(amt * caveCultivationMult(state));
    if (e.type === 'spiritStones' && amt > 0) amt = Math.round(amt * fingerStoneMult(state));
    if (e.type === 'hp' && amt < 0 && formation === 'hu_shen') amt = Math.round(amt * 0.75);
    if (e.type === 'spiritStones' && amt > 0 && formation === 'ju_cai') amt = Math.round(amt * 1.25);
    switch (e.type) {
      case 'hp': {
        const before = c.hp;
        c.hp = Math.max(1, Math.min(c.maxHp, c.hp + amt));
        const diff = c.hp - before;
        if (diff !== 0) lines.push(`气血 ${diff > 0 ? '+' : ''}${diff}`);
        break;
      }
      case 'mp': {
        const before = c.mp;
        c.mp = Math.max(0, Math.min(c.maxMp, c.mp + amt));
        const diff = c.mp - before;
        if (diff !== 0) lines.push(`灵力 ${diff > 0 ? '+' : ''}${diff}`);
        break;
      }
      case 'cultivation': {
        const before = c.cultivation;
        c.cultivation = Math.max(0, c.cultivation + amt);
        const diff = c.cultivation - before;
        if (diff !== 0) lines.push(`修为 ${diff > 0 ? '+' : ''}${diff}`);
        break;
      }
      case 'spiritStones': {
        const before = c.spiritStones;
        c.spiritStones = Math.max(0, c.spiritStones + amt);
        const diff = c.spiritStones - before;
        if (diff > 0) recordSystemStones(state, diff);
        if (diff !== 0) lines.push(`灵石 ${diff > 0 ? '+' : ''}${diff}`);
        break;
      }
      case 'karma': {
        const before = c.karma;
        c.karma = Math.max(-100, Math.min(100, c.karma + amt));
        const diff = c.karma - before;
        if (diff !== 0) lines.push(`因果 ${diff > 0 ? '+' : ''}${diff}`);
        break;
      }
    }
  }
  return lines;
}

/** 直接踏入下一境界（不校验修为，天劫通过后由 breakthrough.completeTribulation 调用） */
export function forceBreakthrough(state: GameState): string | null {
  const c = state.character;
  if (c.realmIndex >= REALMS.length - 1) return null;
  c.realmIndex += 1;
  syncTechniqueStats(state);
  c.hp = c.maxHp;
  c.mp = c.maxMp;
  return realmName(c.realmIndex);
}

/**
 * 检查是否可自动突破境界；突破成功返回新境界名。
 * 踏入元婴（TRIBULATION_FROM_REALM）及以上须渡天劫，这里不自动突破，由 core/breakthrough 的渡劫流程处理。
 */
export function tryBreakthrough(state: GameState): string | null {
  const c = state.character;
  if (c.realmIndex >= REALMS.length - 1) return null;
  if (c.realmIndex >= TRIBULATION_FROM_REALM) return null;
  const need = REALMS[c.realmIndex].cultivationNeeded;
  if (c.cultivation < need) return null;
  c.cultivation -= need;
  return forceBreakthrough(state);
}

/**
 * 按游玩时间推进寿元（1 岁 = AGE_MS_PER_YEAR 毫秒），返回是否寿元已尽。
 * 累计毫秒保存在 state.flags.ageMs，跨存档可恢复。
 */
export function advanceAge(state: GameState, dtMs: number): boolean {
  const c = state.character;
  if (dtMs <= 0) return c.age >= lifespanFor(c.realmIndex);
  const acc = (typeof state.flags.ageMs === 'number' ? state.flags.ageMs : 0) + dtMs;
  const years = Math.floor(acc / AGE_MS_PER_YEAR);
  state.flags.ageMs = acc - years * AGE_MS_PER_YEAR;
  if (years > 0) {
    c.age += years;
    c.ageMonths = (c.ageMonths + 0) % 12;
  }
  return c.age >= lifespanFor(c.realmIndex);
}

/** 游戏内时辰（0–23），每 10 分钟现实游玩时间循环一日 */
export function hourOfDay(state: GameState): number {
  const hours = (state.playTimeMs / 600000) * 24;
  return ((hours + 6) % 24 + 24) % 24;
}

export function timeOfDayLabel(hour: number): string {
  if (hour < 5) return '深夜';
  if (hour < 7) return '拂晓';
  if (hour < 11) return '清晨';
  if (hour < 14) return '正午';
  if (hour < 17) return '午后';
  if (hour < 19) return '黄昏';
  if (hour < 22) return '入夜';
  return '深夜';
}
