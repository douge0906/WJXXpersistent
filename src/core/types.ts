// 万劫问仙 · 核心状态类型（2.5D 开放世界 AI 修仙沙盒）
import type { AttrKey, Element } from './constants';
import type { Appearance } from './appearance';
import type { ArtsState } from './arts';

export type Attributes = Record<AttrKey, number>;

export interface CharacterDraft {
  name: string;
  gender: 'male' | 'female';
  origin: string;
  spiritRoot: string;
  element: Element;
  attributes: Attributes;
  appearance: Appearance;
}

export interface Character {
  id: string;
  name: string;
  gender: 'male' | 'female';
  origin: string;
  spiritRoot: string;
  element: Element;
  appearance: Appearance;
  realmIndex: number;
  cultivation: number;
  age: number;
  ageMonths: number;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  spiritStones: number;
  karma: number;
  attributes: Attributes;
}

export interface Position {
  x: number;
  y: number;
}

export interface JournalEntry {
  id: string;
  title: string;
  text: string;
  at: number;
  kind: 'story' | 'event' | 'combat' | 'explore' | 'system';
}

export interface MemoryEntry {
  at: number;
  text: string;
}

export interface AiLogEntry {
  id: string;
  kind: string;
  prompt: string;
  response: string;
  ok: boolean;
  error?: string;
  ms: number;
  at: number;
}

export interface WorldSnapshot {
  width: number;
  height: number;
  seed: number;
}

export interface GameState {
  version: number;
  seed: number;
  createdAt: number;
  playTimeMs: number;
  turn: number;
  character: Character;
  world: WorldSnapshot;
  position: Position;
  discoveredPoiIds: string[];
  visitedPoiIds: string[];
  journal: JournalEntry[];
  memories: MemoryEntry[];
  aiLog: AiLogEntry[];
  flags: Record<string, string | number | boolean>;
  /** 背包：材料 / 丹药 / 符箓（键见 core/arts.inventoryLabel） */
  inventory: Record<string, number>;
  /** 百艺状态：法宝、阵法、灵兽、驯服候选与图鉴 */
  arts: ArtsState;
}

export interface MetaState {
  version: number;
  runs: number;
  bestRealm: number;
  achievements: string[];
}
