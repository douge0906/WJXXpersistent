import { SAVE_KEY, SETTINGS_KEY, SAVE_VERSION, ENERGY_PER_MONTH, getRealm } from './constants';
import { generateWorld, startPos } from './world';
import { generateFactions, generateNpcs } from './npc';
import { defaultSectState } from './sect';
import { defaultMeta, loadMeta, mergeMeta, normalizeMeta, saveMeta } from './meta';
import { normalizeLedger } from './replay';
import { findOriginDesc } from './character';
import { initWorldState } from './world-sim';
import { initFactionStates } from './factions';
import { mirrorMemories } from './agent';
import type { GameSettings, GameState } from './types';

export const DEFAULT_SETTINGS: GameSettings = {
  sound: true,
  fontSize: 'normal',
  aiProposalEnabled: true,
  showSeed: true,
  aiMode: 'rule',
  aiEndpoint: '',
  aiModel: '',
  aiBudgetPerTurn: 2,
  aiDailyCallCap: 60,
};

export interface SaveEnvelope {
  version: number;
  savedAt: number;
  state: GameState;
}

export function serializeSave(state: GameState): string {
  const env: SaveEnvelope = { version: SAVE_VERSION, savedAt: Date.now(), state };
  return JSON.stringify(env);
}

/** 把 v1 存档（1 回合 = 1 年）迁移到 v2（1 回合 = 1 月） */
export function migrateV1(old: any): GameState {
  const c = old.character ?? {};
  const oldRealm = getRealm(c.realmId ?? 0);
  // v1 修为上限是 100，按比例折算到新境界需求
  const ratio = Math.max(0, Math.min(1, (c.cultivation ?? 0) / 100));
  const newCultivation = Math.floor(ratio * oldRealm.cultivationNeeded);
  const yearMonths = (old.year ?? 0) * 12;
  return {
    ...old,
    version: SAVE_VERSION,
    year: yearMonths,
    month: (yearMonths % 12) + 1,
    energy: ENERGY_PER_MONTH,
    retreatYears: 0,
    character: {
      ...c,
      month: yearMonths % 12,
      cultivation: newCultivation,
    },
    templateLastTurn: {},
    logs: [],
  } as GameState;
}

/** 兜底补全字段（任意版本迁移后统一调用） */
export function normalizeState(s: any): GameState {
  if (typeof s.month !== 'number') s.month = ((s.year ?? 0) % 12) + 1;
  if (typeof s.energy !== 'number') s.energy = ENERGY_PER_MONTH;
  if (typeof s.retreatYears !== 'number') s.retreatYears = 0;
  if (typeof s.character.month !== 'number') s.character.month = (s.month - 1) % 12;
  if (!Array.isArray(s.world) || s.world.length === 0) {
    s.world = generateWorld(s.seed ?? 0);
    s.pos = startPos(s.world);
  }
  if (typeof s.pos !== 'number') s.pos = startPos(s.world);
  if (!Array.isArray(s.factions) || s.factions.length === 0) s.factions = generateFactions(s.world, s.seed ?? 0);
  if (!Array.isArray(s.npcs) || s.npcs.length === 0) s.npcs = generateNpcs(s.world, s.factions, s.seed ?? 0);
  if (!Array.isArray(s.karma)) s.karma = [];
  if (!s.stats) s.stats = { eventsResolved: 0, breakthroughs: 0, combats: 0, tribulations: 0, karmaResolved: 0 };
  if (typeof s.stats.karmaResolved !== 'number') s.stats.karmaResolved = 0;
  if (typeof s.stats.combats !== 'number') s.stats.combats = 0;
  if (typeof s.tension !== 'number') s.tension = 0;
  if (s.lastSeverity !== 'calm' && s.lastSeverity !== 'stir' && s.lastSeverity !== 'storm') s.lastSeverity = null;
  if (!Array.isArray(s.recentEvents)) s.recentEvents = [];
  if (typeof s.calmStreak !== 'number') s.calmStreak = 0;
  if (typeof s.lastEventTurn !== 'number') s.lastEventTurn = 0;
  if (!s.character.pills || typeof s.character.pills !== 'object') s.character.pills = {};
  if (!Array.isArray(s.character.techniques)) s.character.techniques = [];
  if (!Array.isArray(s.character.treasures)) s.character.treasures = [];
  if (!s.character.flags || typeof s.character.flags !== 'object') s.character.flags = {};
  if (!s.pendingCombat) s.pendingCombat = null;
  if (s.phase === 'combat' && !s.pendingCombat) s.phase = 'playing';
  if (!s.sectState || typeof s.sectState !== 'object') {
    s.sectState = defaultSectState(typeof s.year === 'number' ? s.year : 0);
  } else {
    const base = defaultSectState(typeof s.year === 'number' ? s.year : 0);
    s.sectState = { ...base, ...s.sectState, tasks: Array.isArray(s.sectState.tasks) ? s.sectState.tasks : [] };
  }
  if (!Array.isArray(s.character.talents)) s.character.talents = [];
  if (typeof s.character.deathSaves !== 'number') s.character.deathSaves = 0;
  s.meta = normalizeMeta(s.meta);
  // P14：回放字段兜底（旧存档无账本时置空；有账本则做结构校验）
  if (s.replayOrigin !== undefined) {
    const ro = s.replayOrigin;
    if (!ro || typeof ro !== 'object' || typeof ro.seed !== 'number' || typeof ro.counter !== 'number' || !ro.draft || !ro.metaStart) {
      s.replayOrigin = undefined;
    }
  }
  if (s.replay !== undefined) {
    const ledger = normalizeLedger(s.replay);
    if (ledger) s.replay = ledger;
    else s.replay = undefined;
  }
  // P15：世界模拟状态兜底（旧存档补齐地格资源/潮汐/事件/编年史/传闻/势力运行态/关系边）
  if (!Array.isArray(s.tileResources) || !Array.isArray(s.qiTides) || !Array.isArray(s.worldEvents)) {
    initWorldState(s);
  } else {
    initWorldState(s);
  }
  if (!Array.isArray(s.factionStates) || s.factionStates.length === 0) {
    initFactionStates(s);
  }
  if (!Array.isArray(s.npcs)) s.npcs = [];
  // P16：导演伏笔层兜底（旧存档补齐，伏笔数组参与回放指纹）
  if (!Array.isArray(s.foreshadows)) s.foreshadows = [];
  // P18：玩家评价与涟漪队列兜底
  if (!Array.isArray(s.playerOpinions)) s.playerOpinions = [];
  if (!Array.isArray(s.rippleQueue)) s.rippleQueue = [];
  for (const npc of s.npcs) {
    if (!Array.isArray(npc.goals)) npc.goals = [];
    if (!Array.isArray(npc.agentMemories)) npc.agentMemories = [];
    if (typeof npc.opinionOfPlayer !== 'number') npc.opinionOfPlayer = 0;
    if (typeof npc.homeTileId !== 'number') npc.homeTileId = npc.locationId;
    mirrorMemories(npc);
  }
  s.version = SAVE_VERSION;
  return s as GameState;
}

export function parseSave(raw: string): GameState | null {
  try {
    const env = JSON.parse(raw) as SaveEnvelope;
    if (!env || typeof env !== 'object' || !env.state) return null;
    const s = env.state as any;
    if (!s.character || typeof s.seed !== 'number') return null;
    if (env.version === 1) return normalizeState(migrateV1(s));
    if (env.version === 2) return normalizeState(migrateV2(s));
    if (env.version === 3) return normalizeState(migrateV3(s));
    if (env.version === 4) return normalizeState(migrateV4(s));
    if (env.version === 5) return normalizeState(migrateV5(s));
    if (env.version === 6) return normalizeState(migrateV6(s));
    if (env.version === 7) return normalizeState(migrateV7(s));
    if (env.version === 8) return normalizeState(migrateV8(s));
    if (env.version === 9) return normalizeState(migrateV9(s));
    if (env.version !== SAVE_VERSION) return null;
    return normalizeState(s);
  } catch {
    return null;
  }
}

/** 把 v2 存档（无世界地图）迁移到 v3：按 seed 重新生成地图并放到出生格 */
export function migrateV2(old: any): GameState {
  const world = generateWorld(old.seed ?? 0);
  return {
    ...old,
    version: SAVE_VERSION,
    world,
    pos: startPos(world),
  } as GameState;
}

/** 把 v3 存档（无 NPC/势力/因果）迁移到 v4：按 seed 补全世界账本 */
export function migrateV3(old: any): GameState {
  const world = Array.isArray(old.world) && old.world.length > 0 ? old.world : generateWorld(old.seed ?? 0);
  const factions = generateFactions(world, old.seed ?? 0);
  const npcs = generateNpcs(world, factions, old.seed ?? 0);
  return {
    ...old,
    version: SAVE_VERSION,
    world,
    pos: typeof old.pos === 'number' ? old.pos : startPos(world),
    factions,
    npcs,
    karma: [],
    stats: { ...(old.stats ?? {}), karmaResolved: 0 },
  } as GameState;
}

/** 把 v4 存档（无导演状态）迁移到 v5：补全导演字段 */
export function migrateV4(old: any): GameState {
  const s = {
    ...old,
    version: SAVE_VERSION,
    tension: 0,
    lastSeverity: null,
    recentEvents: [],
    calmStreak: 0,
    lastEventTurn: typeof old.turn === 'number' ? old.turn : 0,
  } as GameState;
  // 复用 v5 的兜底补全逻辑
  if (typeof s.month !== 'number') s.month = ((s.year ?? 0) % 12) + 1;
  if (typeof s.energy !== 'number') s.energy = ENERGY_PER_MONTH;
  if (typeof s.retreatYears !== 'number') s.retreatYears = 0;
  if (typeof s.character.month !== 'number') s.character.month = (s.month - 1) % 12;
  if (!Array.isArray(s.world) || s.world.length === 0) {
    s.world = generateWorld(s.seed ?? 0);
    s.pos = startPos(s.world);
  }
  if (typeof s.pos !== 'number') s.pos = startPos(s.world);
  if (!Array.isArray(s.factions) || s.factions.length === 0) s.factions = generateFactions(s.world, s.seed ?? 0);
  if (!Array.isArray(s.npcs) || s.npcs.length === 0) s.npcs = generateNpcs(s.world, s.factions, s.seed ?? 0);
  if (!Array.isArray(s.karma)) s.karma = [];
  if (!s.stats) s.stats = { eventsResolved: 0, breakthroughs: 0, combats: 0, tribulations: 0, karmaResolved: 0 };
  if (typeof s.stats.karmaResolved !== 'number') s.stats.karmaResolved = 0;
  return s;
}

/** 把 v5 存档（无物品/战斗字段）迁移到 v6 */
export function migrateV5(old: any): GameState {
  return normalizeState({
    ...old,
    version: SAVE_VERSION,
    character: {
      ...old.character,
      pills: { ...(old.character?.pills ?? {}) },
      techniques: [...(old.character?.techniques ?? [])],
      treasures: [...(old.character?.treasures ?? [])],
      flags: { ...(old.character?.flags ?? {}) },
    },
    pendingCombat: null,
  });
}

/** 把 v6 存档（无宗门字段）迁移到 v7：补全宗门状态 */
export function migrateV6(old: any): GameState {
  return normalizeState({
    ...old,
    version: SAVE_VERSION,
    sectState: defaultSectState(typeof old.year === 'number' ? old.year : 0),
  });
}

/** 把 v7 存档（无轮回/天赋字段）迁移到 v8 */
export function migrateV7(old: any): GameState {
  return normalizeState({
    ...old,
    version: SAVE_VERSION,
    meta: defaultMeta(),
    character: {
      ...old.character,
      talents: [],
      deathSaves: 0,
    },
  });
}

/** 把 v8 存档（无回放账本）迁移到 v9：保留字段，置空账本 */
export function migrateV8(old: any): GameState {
  const s = normalizeState(old);
  const c = s.character;
  s.replayOrigin = {
    seed: s.seed,
    counter: 0,
    draft: {
      name: c.name,
      origin: c.origin,
      originDesc: findOriginDesc(c.origin),
      spiritRoot: { ...c.spiritRoot },
      attributes: { ...c.attributes },
      spiritStones: c.spiritStones,
      talents: [...(c.talents ?? [])],
    },
    metaStart: normalizeMeta(s.meta),
  };
  s.replay = undefined;
  return s;
}

/** 把 v9 存档（无世界模拟状态）迁移到 v10：补全世界模拟/CD/代理/势力运行态 */
export function migrateV9(old: any): GameState {
  const s = normalizeState(old);
  initWorldState(s);
  initFactionStates(s);
  for (const npc of s.npcs ?? []) {
    if (!Array.isArray(npc.goals)) npc.goals = [];
    if (!Array.isArray(npc.agentMemories)) npc.agentMemories = [];
    if (typeof npc.opinionOfPlayer !== 'number') npc.opinionOfPlayer = 0;
    if (typeof npc.homeTileId !== 'number') npc.homeTileId = npc.locationId;
    mirrorMemories(npc);
  }
  s.version = SAVE_VERSION;
  return s;
}

/** localStorage 封装（Node 测试环境下静默降级） */
function storage(): Storage | null {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    /* ignore */
  }
  return null;
}

export function saveGame(state: GameState): boolean {
  const st = storage();
  if (!st) return false;
  try {
    const saved = loadMeta();
    const merged = mergeMeta(state.meta, saved);
    state.meta = merged;
    st.setItem(SAVE_KEY, serializeSave(state));
    saveMeta(merged);
    return true;
  } catch {
    return false;
  }
}

export function loadGame(): GameState | null {
  const st = storage();
  if (!st) return null;
  try {
    const raw = st.getItem(SAVE_KEY);
    if (raw) {
      const s = parseSave(raw);
      if (s) {
        s.meta = mergeMeta(loadMeta(), s.meta);
        return s;
      }
    }
    // 兼容 v1 旧键
    const legacyRaw = st.getItem('wanjie-save-v1');
    if (legacyRaw) {
      const legacy = parseSave(legacyRaw);
      if (legacy) return legacy;
    }
    const v2Raw = st.getItem('wanjie-save-v2');
    if (v2Raw) {
      const v2 = parseSave(v2Raw);
      if (v2) return v2;
    }
    const v3Raw = st.getItem('wanjie-save-v3');
    if (v3Raw) {
      const v3 = parseSave(v3Raw);
      if (v3) return v3;
    }
    const v4Raw = st.getItem('wanjie-save-v4');
    if (v4Raw) {
      const v4 = parseSave(v4Raw);
      if (v4) return v4;
    }
    const v5Raw = st.getItem('wanjie-save-v5');
    if (v5Raw) {
      const v5 = parseSave(v5Raw);
      if (v5) return v5;
    }
    const v6Raw = st.getItem('wanjie-save-v6');
    if (v6Raw) {
      const v6 = parseSave(v6Raw);
      if (v6) return v6;
    }
    const v7Raw = st.getItem('wanjie-save-v7');
    if (v7Raw) {
      const v7 = parseSave(v7Raw);
      if (v7) return v7;
    }
    const v8Raw = st.getItem('wanjie-save-v8');
    if (v8Raw) {
      const v8 = parseSave(v8Raw);
      if (v8) return v8;
    }
    const v9Raw = st.getItem('wanjie-save-v9');
    if (v9Raw) {
      const v9 = parseSave(v9Raw);
      if (v9) return v9;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearSave(): void {
  const st = storage();
  if (!st) return;
  try {
    st.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
}

export function hasSave(): boolean {
  return loadGame() !== null;
}

export function loadSettings(): GameSettings {
  const st = storage();
  if (!st) return { ...DEFAULT_SETTINGS };
  try {
    const raw = st.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function sanitizeSettings(raw: any): GameSettings {
  const base = { ...DEFAULT_SETTINGS };
  if (!raw || typeof raw !== 'object') return base;
  const fontSize = raw.fontSize === 'small' || raw.fontSize === 'normal' || raw.fontSize === 'large'
    ? raw.fontSize
    : base.fontSize;
  const modes = ['rule', 'openai', 'ollama', 'dsh'] as const;
  const aiMode = modes.includes(raw.aiMode) ? (raw.aiMode as GameSettings['aiMode']) : base.aiMode;
  const aiEndpoint = typeof raw.aiEndpoint === 'string' && /^https?:\/\//i.test(raw.aiEndpoint.trim())
    ? raw.aiEndpoint.trim().slice(0, 300)
    : base.aiEndpoint;
  const aiModel = typeof raw.aiModel === 'string' ? raw.aiModel.trim().slice(0, 80) : base.aiModel;
  const aiBudgetPerTurn = typeof raw.aiBudgetPerTurn === 'number' && Number.isFinite(raw.aiBudgetPerTurn)
    ? Math.max(0, Math.min(100, Math.floor(raw.aiBudgetPerTurn)))
    : base.aiBudgetPerTurn;
  const aiDailyCallCap = typeof raw.aiDailyCallCap === 'number' && Number.isFinite(raw.aiDailyCallCap)
    ? Math.max(0, Math.min(5000, Math.floor(raw.aiDailyCallCap)))
    : base.aiDailyCallCap;
  return {
    sound: typeof raw.sound === 'boolean' ? raw.sound : base.sound,
    fontSize,
    aiProposalEnabled: typeof raw.aiProposalEnabled === 'boolean' ? raw.aiProposalEnabled : base.aiProposalEnabled,
    showSeed: typeof raw.showSeed === 'boolean' ? raw.showSeed : base.showSeed,
    aiMode,
    aiEndpoint,
    aiModel,
    aiBudgetPerTurn,
    aiDailyCallCap,
  };
}

export function saveSettings(settings: GameSettings): void {
  const st = storage();
  if (!st) return;
  try {
    st.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
}
