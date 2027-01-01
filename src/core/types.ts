// 万劫问仙 · 核心状态类型（2.5D 开放世界 AI 修仙沙盒）
import type { AttrKey, Element } from './constants';
import type { Appearance } from './appearance';
import type { ArtsState } from './arts';
import type { SectState } from './sect';
import type { TechniqueState } from './techniques';
import type { DifficultyId } from './difficulty';
import type { CaveState } from './cave';
import type { ConstitutionId } from './character';

export type Attributes = Record<AttrKey, number>;

export interface CharacterDraft {
  /** 开局随机金手指 id（见 core/constants.GOLDEN_FINGERS） */
  goldenFinger?: string;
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
  /** 开局随机金手指 id（见 core/constants.GOLDEN_FINGERS） */
  goldenFinger?: string;
  /** 心魔值（0–100，闭关与渡心魔劫累积，见 core/cultivation） */
  innerDemon?: number;
  /** 体质（凡体 / 灵体 / 玉体 / 道体，见 core/character.CONSTITUTIONS） */
  constitution?: ConstitutionId;
  /** 灵根淬炼进度（0–100，圆满则灵根升阶） */
  rootProgress?: number;
  /** 体质淬炼进度（0–100，圆满则体质蜕变） */
  constitutionProgress?: number;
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
  /** 最近一次写档时间（多档存档列表展示用） */
  updatedAt?: number;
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
  /** 宗门状态：所属宗门、贡献、位阶与宗门任务 / 大比记录 */
  sect?: SectState;
  /** 功法状态：已习得与正在运转的功法 id（见 core/techniques） */
  techniques?: TechniqueState;
  /** 洞府状态：品阶与灵田（见 core/cave） */
  cave?: CaveState;
  /** 战斗难度（见 core/difficulty），旧存档缺省按 normal 处理 */
  difficulty?: DifficultyId;
  /** 已探索地图掩码（每格 '0'/'1'，按行拼接），用于世界探索状态持久化 */
  exploredMask?: string;
}

/** 前世记录（轮回传承用） */
export interface PastLife {
  id: string;
  name: string;
  realmIndex: number;
  age: number;
  discoverCount: number;
  endedAt: number;
  cause: string;
  /** 此世坐化后结算的传承点 */
  legacy: number;
}

export interface MetaState {
  version: number;
  runs: number;
  bestRealm: number;
  achievements: string[];
  /** 当前可用传承点 */
  legacyPoints: number;
  /** 累世获得传承点 */
  legacyTotal: number;
  /** 已解锁的传承天赋 id（见 core/reincarnation） */
  talents: string[];
  /** 轮回商铺等级（见 core/reincarnation） */
  reincarnationShop?: Record<string, number>;
  /** 前世记录（最近 8 世） */
  pastLives: PastLife[];
  /** 全局图鉴：条目 id → 首次发现时间戳 */
  codex: Record<string, number>;
}
