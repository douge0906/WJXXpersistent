import { EVENT_TEMPLATES, getTemplate } from '../content/events';
import { hasProposals, proposalCandidates } from '../ai/proposal';
import { loadSettings } from './save';
import {
  breakthroughSuccessChance,
  CULTIVATE_BASE,
  ENERGY_COST,
  ENERGY_MAX,
  ENERGY_PER_MONTH,
  getRealm,
  HEART_DEMON_DEATH_THRESHOLD,
  HEART_DEMON_EVENT_THRESHOLD,
  MONTHS_PER_YEAR,
  RETREAT_EFFICIENCY,
  SAVE_VERSION,
  WANDER_EVENT_CHANCE,
} from './constants';
import { createCharacter, rollCharacter, type CharacterDraft } from './character';
import { performCheck, randInt, rollD100, weightedPick, type RngState } from './rng';
import {
  generateWorld,
  isAdjacent,
  startPos,
  tileAt,
  tileLabel,
} from './world';
import { generateFactions, generateNpcs } from './npc';
import { applySocial, tickWorld, type SocialAction } from './social';
import { initWorldState, effectiveTileQi, addChronicle } from './world-sim';
import { initDirectorState, directorPickCandidates, tickForeshadow, settleForeshadow, openForeshadow } from './director';
import { recordRipple } from './player-agency';
import { initFactionStates } from './factions';
import { activeBonds, applyBondAction, bondCultivationMultiplier, onLifeEnded, tickBonds, type BondAction } from './bonds';
import { advanceChainOnResolved } from './chains';
import { evaluateAchievements, getAchievement, recordAchievementProgress, unlockAchievements } from './achievements';
import {
  acceptSectTaskInPlace,
  activeSectTask,
  applyExamOutcome,
  applyTaskOutcome,
  availableSectTasks,
  canEnterGrandExam,
  canExchange,
  canJoinSectHere,
  contributeInPlace,
  defaultSectState,
  exchangeInPlace,
  joinSectInPlace,
  leaveSectInPlace,
  promoteSectInPlace,
  sectOf,
  updateSectMonthly,
} from './sect';
import { GRAND_EXAM, SECT_TASK_BY_ID } from '../content/sects';
import { decayTension, registerEventOutcome, shouldGuaranteeEvent } from './storyteller';
import { resolveEnding } from '../content/endings';
import { BEAST_BY_ID, ENEMY_TEMPLATES, TECHNIQUE_BY_ID, TREASURE_BY_ID, shopEntries } from '../content/items';
import { breakthroughBonusOf, buyEntry as buyShopEntry, effectiveAttributes, grantBeast, grantTechnique, grantTreasure, useDailyPill } from './items';
import {
  combatDefeatPenalty,
  combatVictoryReward,
  createCombatState,
  stepCombat,
  WANDER_ENCOUNTER_CHANCE,
  WANDER_ENCOUNTER_MIN_DANGER,
  type CombatAction,
} from './combat';
import type { Character, CombatState, DiceRoll, Effect, EventOption, EventTemplate, GameState, LogEntry, MetaProgress, WorldTile } from './types';
import { aggregateTalentEffects, TALENT_WEIGHTS } from './talents';
import {
  allocationCost,
  applyAllocationToDraft,
  defaultMeta,
  echoStonesFor,
  normalizeMeta,
  unlockEnding,
  validateAllocation,
  type ReincarnationAllocation,
} from './meta';

export const SAVE_VERSION_LOCAL = SAVE_VERSION;

export type TurnAction = 'cultivate' | 'rest' | 'wander' | 'breakthrough';

function cloneState(s: GameState): GameState {
  return {
    ...s,
    character: {
      ...s.character,
      attributes: { ...s.character.attributes },
      spiritRoot: { ...s.character.spiritRoot },
      techniques: [...s.character.techniques],
      treasures: [...s.character.treasures],
      pills: { ...(s.character.pills ?? {}) },
      flags: { ...s.character.flags },
      talents: [...(s.character.talents ?? [])],
    },
    meta: {
      ...(s.meta ?? defaultMeta()),
      endings: [...(s.meta?.endings ?? [])],
      endingLives: { ...(s.meta?.endingLives ?? {}) },
      achievements: [...(s.meta?.achievements ?? [])],
      achievementProgress: { ...(s.meta?.achievementProgress ?? {}) },
    },
    pendingCombat: s.pendingCombat
      ? {
          ...s.pendingCombat,
          player: { ...s.pendingCombat.player, techniques: [...s.pendingCombat.player.techniques], treasures: [...s.pendingCombat.player.treasures] },
          enemy: { ...s.pendingCombat.enemy, techniques: [...s.pendingCombat.enemy.techniques], treasures: [...s.pendingCombat.enemy.treasures] },
          log: [...s.pendingCombat.log],
          source: s.pendingCombat.source ? { ...s.pendingCombat.source } : undefined,
        }
      : null,
    sectState: {
      ...(s.sectState ?? defaultSectState(s.year)),
      tasks: (s.sectState?.tasks ?? []).map((t) => ({ ...t })),
    },
    usedTemplates: [...s.usedTemplates],
    templateLastTurn: { ...s.templateLastTurn },
    recentEvents: [...(s.recentEvents ?? [])],
    logs: [...s.logs],
    stats: { ...s.stats },
    pendingEvent: s.pendingEvent ? { ...s.pendingEvent } : null,
    world: s.world ? s.world.map((t) => ({ ...t })) : [],
    factions: (s.factions ?? []).map((f) => ({ ...f, territory: [...f.territory] })),
    npcs: (s.npcs ?? []).map((n) => ({
      ...n,
      memories: n.memories.map((m) => ({ ...m })),
      goals: (n.goals ?? []).map((g) => ({ ...g, steps: (g.steps ?? []).map((st) => ({ ...st })) })),
      agentMemories: (n.agentMemories ?? []).map((m) => ({ ...m })),
    })),
    tileResources: s.tileResources ? s.tileResources.map((r) => ({ ...r })) : undefined,
    qiTides: s.qiTides ? s.qiTides.map((t) => ({ ...t })) : undefined,
    factionStates: s.factionStates
      ? s.factionStates.map((f) => ({
          ...f,
          positions: { ...f.positions },
          territoryTileIds: [...f.territoryTileIds],
          resourceTileIds: [...f.resourceTileIds],
          stance: { ...f.stance },
          activeWorldEventIds: [...f.activeWorldEventIds],
        }))
      : undefined,
    worldEvents: s.worldEvents ? s.worldEvents.map((e) => ({ ...e, scope: { ...e.scope } })) : undefined,
    relationshipEdges: s.relationshipEdges
      ? s.relationshipEdges.map((e) => ({
          ...e,
          trustAsym: { ...e.trustAsym },
          events: (e.events ?? []).map((ev) => ({ ...ev })),
        }))
      : undefined,
    chronicle: s.chronicle ? s.chronicle.map((c) => ({ ...c, scope: { ...c.scope } })) : undefined,
    rumors: s.rumors ? s.rumors.map((r) => ({ ...r })) : undefined,
    market: s.market ? { ...s.market, prices: { ...s.market.prices }, history: { ...s.market.history } } : undefined,
    playerOpinions: s.playerOpinions ? s.playerOpinions.map((o) => ({ ...o })) : undefined,
    foreshadows: s.foreshadows ? s.foreshadows.map((f) => ({ ...(f as Record<string, unknown>) })) : undefined,
    karma: (s.karma ?? []).map((k) => ({ ...k })),
    lastRoll: s.lastRoll ? { ...s.lastRoll } : null,
    lastResolution: s.lastResolution
      ? { ...s.lastResolution, lines: [...s.lastResolution.lines], roll: s.lastResolution.roll ? { ...s.lastResolution.roll } : null }
      : null,
    breakthroughFlash: s.breakthroughFlash ? { ...s.breakthroughFlash } : null,
  };
}

function addLog(state: GameState, text: string, kind: LogEntry['kind']): void {
  state.logs.push({ year: state.year, month: state.month, age: state.character.age, text, kind });
  if (state.logs.length > 200) state.logs.splice(0, state.logs.length - 200);
}

function takeRng(state: GameState): RngState {
  return { seed: state.seed, counter: state.rngCounter };
}
function putRng(state: GameState, r: RngState): void {
  state.rngCounter = r.counter;
}

/** 生成一份开局草稿（可多次重掷） */
export function makeDraft(seed: number, counter: number, talentCount = 1): { draft: CharacterDraft; counter: number } {
  const r = rollCharacter({ seed, counter });
  const tr = rollTalentIds(seed, r.next.counter, talentCount);
  return { draft: { ...r.draft, talents: tr.talents }, counter: tr.counter };
}

/** 确定性抽取不重复天赋（角色创建重掷 / 轮回新一世共用） */
export function rollTalentIds(seed: number, counter: number, count: number): { talents: string[]; counter: number } {
  let rng: RngState = { seed, counter };
  const talents: string[] = [];
  const n = Math.max(0, Math.min(Math.floor(count), TALENT_WEIGHTS.length));
  const pool = [...TALENT_WEIGHTS];
  for (let i = 0; i < n; i++) {
    const picked = weightedPick(rng, pool);
    rng = picked.next;
    talents.push(pool[picked.index].id);
    pool.splice(picked.index, 1);
  }
  return { talents, counter: rng.counter };
}

/** 用草稿正式开局 */
export function startGame(seed: number, counter: number, draft: CharacterDraft, meta?: MetaProgress): GameState {
  const metaStart = normalizeMeta(meta ?? defaultMeta());
  const aiEnabled = loadSettings().aiProposalEnabled;
  const draftStart: CharacterDraft = {
    ...draft,
    attributes: { ...draft.attributes },
    spiritRoot: { ...draft.spiritRoot },
    talents: [...(draft.talents ?? [])],
  };
  const character = createCharacter(draft);
  const world = generateWorld(seed);
  const factions = generateFactions(world, seed);
  const npcs = generateNpcs(world, factions, seed);
  const m = normalizeMeta(metaStart);
  m.lives += 1;
  const state: GameState = {
    version: SAVE_VERSION_LOCAL,
    seed,
    rngCounter: counter,
    phase: 'playing',
    character,
    year: 0,
    month: 1,
    energy: ENERGY_PER_MONTH,
    retreatYears: 0,
    pendingEvent: null,
    usedTemplates: [],
    templateLastTurn: {},
    turn: 0,
    lastRoll: null,
    lastResolution: null,
    breakthroughFlash: null,
    logs: [],
    dead: false,
    deathReason: '',
    stats: { eventsResolved: 0, breakthroughs: 0, combats: 0, tribulations: 0, karmaResolved: 0 },
    legacyPoints: 0,
    endingId: null,
    world,
    pos: startPos(world),
    factions,
    npcs,
    karma: [],
    tension: 0,
    lastSeverity: null,
    recentEvents: [],
    calmStreak: 0,
    lastEventTurn: 0,
    pendingCombat: null,
    sectState: defaultSectState(0),
    meta: m,
    replayOrigin: {
      seed,
      counter,
      draft: draftStart,
      metaStart: normalizeMeta(metaStart),
      aiEnabled,
    },
  };
  addLog(state, `${character.name}，${character.origin}出身，${character.spiritRoot.name}。十六岁这年，你踏上了问仙之路。`, 'system');
  if (m.lives >= 2) {
    addLog(state, `第 ${m.lives} 世。旧梦未尽，前世余韵犹在。`, 'system');
  }
  initWorldState(state);
  initFactionStates(state);
  initDirectorState(state);
  return state;
}

/** 玩家当前所在地格 */
export interface ReplaySessionOpts {
  /** 关闭 AI 提案池，保证重放不受设置或动态提案影响 */
  disableAi?: boolean;
}

/** 从存档/账本给定的开局参数重建一局（确定性，不读取设置与提案池） */
export function startReplaySession(
  seed: number,
  counter: number,
  draft: CharacterDraft,
  metaStart: MetaProgress,
  opts: ReplaySessionOpts = {},
): GameState {
  const state = startGame(seed, counter, draft, metaStart);
  // 重放会话默认关闭 AI 提案池，保证确定性；需要按提案池重放时显式传 disableAi: false
  if (opts.disableAi !== false && state.replayOrigin) {
    state.replayOrigin.aiEnabled = false;
  }
  return state;
}

export function currentTile(state: GameState): WorldTile | undefined {
  return tileAt(state.world ?? [], state.pos ?? -1);
}

/** 修炼效率（含灵根、悟性、心境、所在地灵气） */
export function cultivationRate(state: GameState): number {
  const c = state.character;
  const attrs = effectiveAttributes(c);
  const root = c.spiritRoot.speed;
  const comp = 0.8 + attrs.comprehension / 250; // 0.8 - 1.2
  const mood = 0.8 + attrs.mood / 250;
  const demon = 1 - c.heartDemon / 250;
  const qi = effectiveTileQi(state, currentTile(state));
  const te = aggregateTalentEffects(c.talents);
  const late = te.lateBloomAge > 0 && c.age >= te.lateBloomAge ? te.lateBloomMult : 1;
  const base = root * comp * mood * demon * qi * te.cultivationMult * te.rootSpeedMult * late * te.qiMult * bondCultivationMultiplier(state);
  return Math.max(0.2, base);
}

/** 移动到相邻地格：耗 1 精力；不合法或精力不足时原样返回 */
export function moveTo(state: GameState, tileId: number): GameState {
  if (state.dead || state.phase === 'event' || state.phase === 'combat' || state.phase === 'dead') return state;
  if (state.energy < ENERGY_COST.wander) return state;
  if (!isAdjacent(state.world ?? [], state.pos, tileId)) return state;
  const s = cloneState(state);
  s.pos = tileId;
  s.energy -= ENERGY_COST.wander;
  const t = tileAt(s.world, tileId);
  if (t) addLog(s, `行至${t.name}（${tileLabelOf(s, tileId)}），灵气 ${t.qi}，危险 ${t.danger}。`, 'system');
  checkDeath(s);
  autoAdvanceIfExhausted(s);
  return s;
}

function tileLabelOf(state: GameState, tileId: number): string {
  return tileLabel(tileAt(state.world ?? [], tileId));
}

/** 突破成功率预览 */
export function breakthroughChance(state: GameState): number {
  const c = state.character;
  const realm = getRealm(c.realmId);
  if (c.realmId >= 9) return 0;
  const attrs = effectiveAttributes(c);
  const te = aggregateTalentEffects(c.talents);
  const extra = (c.spiritRoot.breakthroughBonus ?? 0) + (attrs.physique - 50) * 0.1 + breakthroughBonusOf(c) + te.breakthroughBonus;
  return breakthroughSuccessChance(realm.breakthroughBase, 0, attrs.mood, c.heartDemon, extra);
}

export function canBreakthrough(state: GameState): boolean {
  return state.character.cultivation >= getRealm(state.character.realmId).cultivationNeeded && state.character.realmId < 9;
}

function checkDeath(state: GameState): void {
  if (state.phase === 'dead') return;
  const c = state.character;
  if (c.heartDemon >= HEART_DEMON_DEATH_THRESHOLD) {
    state.dead = true;
    state.deathReason = '心魔反噬，走火入魔';
  } else if (c.age > c.lifespan) {
    state.dead = true;
    state.deathReason = '寿元耗尽，坐化而终';
  }
  // 天生灵体：每世首次身死可免死一次（仅寿元/心魔）
  if (state.dead && c.deathSaves > 0) {
    c.deathSaves -= 1;
    state.dead = false;
    state.deathReason = '';
    c.hp = Math.max(1, Math.round(c.maxHp * 0.3));
    if (c.heartDemon >= HEART_DEMON_DEATH_THRESHOLD) c.heartDemon = 60;
    if (c.age > c.lifespan) c.lifespan = c.age + 5;
    addLog(state, '天赋护体，死中得活。你从鬼门关前被硬生生拉了回来。', 'breakthrough');
  }
  if (state.dead) {
    state.phase = 'dead';
    state.legacyPoints = computeLegacyPoints(state);
    const ending = resolveEnding(state);
    state.endingId = ending.id;
    addLog(state, `${state.deathReason}。${c.name}享年 ${c.age} 岁，止步${getRealm(c.realmId).name}境。`, 'death');
    const meta = normalizeMeta(state.meta);
    meta.lives = Math.max(meta.lives, 1);
    meta.bestRealm = Math.max(meta.bestRealm, c.realmId);
    meta.totalEvents = Math.max(meta.totalEvents, state.stats.eventsResolved);
    const bondEnd = onLifeEnded(state);
    if (bondEnd.bonusLegacy !== 0) {
      state.legacyPoints = Math.max(0, state.legacyPoints + bondEnd.bonusLegacy);
      for (const line of bondEnd.lines) addLog(state, line, 'death');
    }
    meta.legacyPoints += state.legacyPoints;
    meta.prevRealm = c.realmId;
    meta.prevEndingId = ending.id;
    let nextMeta = unlockEnding(meta, ending.id, meta.lives);
    nextMeta = recordAchievementProgress(nextMeta, state);
    const ach = unlockAchievements(nextMeta, evaluateAchievements(state, nextMeta), state);
    if (ach.unlocked.length > 0 && ach.reward > 0) {
      state.legacyPoints += ach.reward;
      nextMeta = { ...ach.meta, legacyPoints: nextMeta.legacyPoints + ach.reward };
      for (const id of ach.unlocked) {
        const def = getAchievement(id);
        if (def) addLog(state, `成就【${def.title}】达成：${def.description} 传承点 +${def.legacyReward}。`, 'death');
      }
    } else {
      nextMeta = ach.meta;
      for (const id of ach.unlocked) {
        const def = getAchievement(id);
        if (def) addLog(state, `成就【${def.title}】达成：${def.description}。`, 'death');
      }
    }
    state.meta = nextMeta;
  }
}

export function computeLegacyPoints(state: GameState): number {
  const c = state.character;
  return c.realmId * 10 + Math.floor(state.stats.eventsResolved / 2) + Math.floor(Math.max(0, c.karma) / 5);
}

/** 应用一个效果到角色（不含 RNG） */
function applyEffect(state: GameState, eff: Effect | undefined, lines: string[]): void {
  if (!eff) return;
  const c = state.character;
  if (eff.attrs) {
    for (const [k, v] of Object.entries(eff.attrs)) {
      const key = k as keyof Character['attributes'];
      c.attributes[key] = Math.max(1, Math.min(100, c.attributes[key] + (v as number)));
    }
  }
  if (eff.spiritStones) c.spiritStones = Math.max(0, c.spiritStones + eff.spiritStones);
  if (eff.lifespan) c.lifespan = Math.max(c.age + 1, c.lifespan + eff.lifespan);
  if (eff.cultivation) {
    const need = getRealm(c.realmId).cultivationNeeded;
    c.cultivation = Math.max(0, Math.min(need, c.cultivation + eff.cultivation));
  }
  if (eff.heartDemon) c.heartDemon = Math.max(0, Math.min(100, c.heartDemon + eff.heartDemon));
  if (eff.karma) c.karma += eff.karma;
  if (eff.hp) c.hp = Math.max(0, Math.min(c.maxHp, c.hp + eff.hp));
  if (eff.maxHp) c.maxHp = Math.max(10, c.maxHp + eff.maxHp);
  if (eff.learnTechnique) {
    if (grantTechnique(c, eff.learnTechnique)) {
      lines.push(`习得法诀【${TECHNIQUE_BY_ID[eff.learnTechnique]?.name ?? eff.learnTechnique}】。`);
    }
  }
  if (eff.gainTreasure) {
    if (grantTreasure(c, eff.gainTreasure)) {
      lines.push(`获得灵宝【${TREASURE_BY_ID[eff.gainTreasure]?.name ?? eff.gainTreasure}】。`);
    }
  }
  if (eff.gainBeast) {
    if (grantBeast(c, eff.gainBeast)) {
      lines.push(`收服灵兽【${BEAST_BY_ID[eff.gainBeast]?.name ?? eff.gainBeast}】。`);
    }
  }
  if (eff.sectJoin) {
    const r = joinSectInPlace(state, eff.sectJoin);
    if (r.ok) lines.push(...r.lines);
  }
  if (eff.sectLeave) {
    const r = leaveSectInPlace(state);
    if (r.ok) lines.push(...r.lines);
  }
  if (eff.sectContribution) {
    c.sectContribution = Math.max(0, c.sectContribution + eff.sectContribution);
    lines.push(`宗门贡献 +${eff.sectContribution}。`);
  }
  if (eff.flag) c.flags[eff.flag.key] = eff.flag.value;
  if (eff.death) {
    state.dead = true;
    state.deathReason = eff.log ?? '劫数难逃';
  }
  if (eff.log) lines.push(eff.log);
}

/** 选出一个可触发的事件模板（由事件导演决定过滤与权重） */
function pickEvent(state: GameState, rng: RngState): { template: EventTemplate; next: RngState } | null {
  // P9：设置开启且存在已校验提案时，把提案作为候选模板纳入导演；结算仍走既有白名单效果。
  const aiEnabled = state.replayOrigin ? state.replayOrigin.aiEnabled : loadSettings().aiProposalEnabled;
  const useAi = aiEnabled && hasProposals();
  const templates = useAi ? [...EVENT_TEMPLATES, ...proposalCandidates()] : EVENT_TEMPLATES;
  const items = directorPickCandidates(state, templates);
  if (items.length === 0) return null;
  const picked = weightedPick(rng, items.map((it) => ({ weight: it.weight, t: it.t })));
  return { template: items[picked.index].t, next: picked.next };
}

export function optionAvailable(state: GameState, opt: EventOption): boolean {
  const req = opt.requires;
  if (!req) return true;
  const c = state.character;
  if (req.minRealm !== undefined && c.realmId < req.minRealm) return false;
  if (req.minStones !== undefined && c.spiritStones < req.minStones) return false;
  if (req.minAttr) {
    for (const [k, v] of Object.entries(req.minAttr)) {
      if (c.attributes[k as keyof Character['attributes']] < (v as number)) return false;
    }
  }
  if (req.flag && !c.flags[req.flag]) return false;
  if (opt.requiresSect && c.sectId !== opt.requiresSect) return false;
  if (opt.requiresNoSect && c.sectId) return false;
  if (opt.requiresSectRank !== undefined && (!c.sectId || c.sectRank < opt.requiresSectRank)) return false;
  return true;
}

/**
 * 推进一个月：月份循环、跨年加岁、回复精力、检查死亡。
 * 返回是否已死。
 */
export function advanceMonth(state: GameState): boolean {
  const c = state.character;
  state.year += 1;
  state.turn += 1;
  state.month = (state.year % MONTHS_PER_YEAR) + 1;
  c.month = state.month - 1;
  if (state.month === 1) {
    c.age += 1;
  }
  state.energy = Math.min(ENERGY_MAX, state.energy + ENERGY_PER_MONTH);
  decayTension(state);
  tickWorld(state);
  tickForeshadow(state);
  updateSectMonthly(state);
  for (const line of tickBonds(state, state.turn)) addLog(state, line, 'event');
  checkDeath(state);
  return state.dead;
}

/** 社交行动：耗 1 精力，作用于指定 NPC */
export function socialize(state: GameState, npcId: number, action: SocialAction): GameState {
  if (state.dead || state.phase === 'event' || state.phase === 'combat' || state.phase === 'dead') return state;
  if (state.energy < 1) return state;
  const s = cloneState(state);
  let rng = takeRng(s);
  const r = applySocial(s, npcId, action, rng);
  rng = r.next;
  putRng(s, rng);
  if (!r.ok) return state;
  s.energy -= 1;
  for (const line of r.lines) addLog(s, line, 'event');
  checkDeath(s);
  autoAdvanceIfExhausted(s);
  return s;
}

/** 情缘行动：师徒/道侣/结义/断缘，耗 1 精力 */
export function makeBond(state: GameState, npcId: number, action: BondAction): GameState {
  if (state.dead || state.phase === 'event' || state.phase === 'combat' || state.phase === 'dead') return state;
  if (state.energy < 1) return state;
  const s = cloneState(state);
  const r = applyBondAction(s, npcId, action);
  if (!r.ok) return state;
  s.energy -= 1;
  for (const line of r.lines) addLog(s, line, 'event');
  checkDeath(s);
  autoAdvanceIfExhausted(s);
  return s;
}

/** 当前有效情缘（供 UI 展示） */
export function currentBonds(state: GameState) {
  return activeBonds(state);
}

/** 结束本月：直接推进到下一个月（未用精力可结转，上限 5） */
export function endMonth(state: GameState): GameState {
  if (state.dead || state.phase === 'event' || state.phase === 'combat' || state.phase === 'dead') return state;
  const s = cloneState(state);
  advanceMonth(s);
  return s;
}

/** 玩家行动：修炼 / 静养 / 游历（抽事件） / 突破。每次耗 1 精力，精力耗尽自动过月。 */
export function doAction(state: GameState, action: TurnAction): GameState {
  if (state.dead || state.phase === 'event' || state.phase === 'combat' || state.phase === 'dead') return state;
  const cost = ENERGY_COST[action];
  if (state.energy < cost) return state;
  const s = cloneState(state);

  if (action === 'breakthrough') {
    if (!canBreakthrough(s)) return state;
    s.energy -= cost;
    const r = attemptBreakthroughInternal(s);
    autoAdvanceIfExhausted(r);
    return r;
  }
  if (action === 'cultivate') {
    const rate = cultivationRate(s);
    const gain = Math.max(1, Math.round(CULTIVATE_BASE * rate));
    const c = s.character;
    const need = getRealm(c.realmId).cultivationNeeded;
    c.cultivation = Math.min(need, c.cultivation + gain);
    s.energy -= cost;
    addLog(s, `静室打坐一月，修为 +${gain}（${c.cultivation}/${need}）。`, 'system');
    checkDeath(s);
    autoAdvanceIfExhausted(s);
    return s;
  }
  if (action === 'rest') {
    const c = s.character;
    c.attributes.mood = Math.min(100, c.attributes.mood + 3);
    c.heartDemon = Math.max(0, c.heartDemon - 3);
    c.hp = Math.min(c.maxHp, c.hp + 10);
    s.energy -= cost;
    addLog(s, '静养一月，心境 +3，心魔 -3，气血恢复。', 'system');
    checkDeath(s);
    autoAdvanceIfExhausted(s);
    return s;
  }
  // wander：耗 1 精力，按概率触发事件；平静保底时必出
  s.energy -= cost;
  let rng = takeRng(s);
  const chance = rollD100(rng);
  rng = chance.next;
  const guaranteed = shouldGuaranteeEvent(s);
  const triggered = guaranteed || chance.value <= Math.round(WANDER_EVENT_CHANCE * 100);
  const picked = triggered ? pickEvent(s, rng) : null;
  if (picked) rng = picked.next;
  putRng(s, rng);
  if (!picked) {
    // 未触发事件：危险地格有 12% 概率遭遇战
    const tile = currentTile(s);
    if (tile && tile.danger >= WANDER_ENCOUNTER_MIN_DANGER) {
      const enc = rollD100(rng);
      rng = enc.next;
      putRng(s, rng);
      if (enc.value <= Math.round(WANDER_ENCOUNTER_CHANCE * 100)) {
        const pool = ENEMY_TEMPLATES.filter((e) => tile.danger >= 3 || e.kind !== 'cultivator');
        const pickRoll = rollD100(rng);
        rng = pickRoll.next;
        putRng(s, rng);
        const enemy = pool[(pickRoll.value - 1) % pool.length];
        startCombatInternal(s, enemy.id, { type: 'wander' }, { realmOffset: tile.danger >= 3 ? 1 : 0, kind: enemy.kind });
        return s;
      }
    }
    addLog(s, '外出游历一月，山野如常，未见奇事。', 'system');
    checkDeath(s);
    autoAdvanceIfExhausted(s);
    return s;
  }
  s.pendingEvent = { templateId: picked.template.id, year: s.year, month: s.month };
  s.phase = 'event';
  return s;
}

/** 精力耗尽且不在事件中时，自动进入下个月 */
function autoAdvanceIfExhausted(s: GameState): void {
  if (s.energy > 0) return;
  if (s.dead || s.phase !== 'playing') return;
  advanceMonth(s);
}

/**
 * 闭关快进：可选 1 / 3 / 10 年，按 85% 效率逐月自动修炼。
 * 修为满当前境界、寿元耗尽或死亡时提前出关。
 */
export function retreat(state: GameState, years: number): GameState {
  if (state.dead || state.phase === 'event' || state.phase === 'combat' || state.phase === 'dead') return state;
  if (!Number.isFinite(years) || years < 1) return state;
  const s = cloneState(state);
  const c = s.character;
  const totalMonths = Math.round(years * MONTHS_PER_YEAR);
  const rate = cultivationRate(s) * RETREAT_EFFICIENCY;
  const perMonth = Math.max(1, Math.round(CULTIVATE_BASE * rate * ENERGY_PER_MONTH));
  let done = 0;
  let gained = 0;
  for (let m = 0; m < totalMonths; m++) {
    const need = getRealm(c.realmId).cultivationNeeded;
    if (c.cultivation >= need) break;
    const gain = Math.min(need - c.cultivation, perMonth);
    c.cultivation += gain;
    gained += gain;
    done++;
    advanceMonth(s);
    if (s.dead) break;
  }
  s.retreatYears += Math.round((done / MONTHS_PER_YEAR) * 10) / 10;
  const months = done;
  const y = Math.floor(months / MONTHS_PER_YEAR);
  const mm = months % MONTHS_PER_YEAR;
  const span = y > 0 ? `${y}年${mm > 0 ? mm + '个月' : ''}` : `${mm}个月`;
  if (s.dead) {
    addLog(s, `闭关${span}，修为 +${gained}，却在关中途坐化。`, 'death');
  } else if (done < totalMonths) {
    addLog(s, `闭关${span}，修为 +${gained}，修为已满，出关准备突破。`, 'system');
  } else {
    addLog(s, `闭关${span}，修为 +${gained}（${c.cultivation}/${getRealm(c.realmId).cultivationNeeded}）。`, 'system');
  }
  return s;
}

/** 结算当前待选事件的一个选项 */
export function resolveEventOption(state: GameState, optionId: string): GameState {
  if (state.phase !== 'event' || !state.pendingEvent) return state;
  const template = getTemplate(state.pendingEvent.templateId);
  if (!template) {
    const s = cloneState(state);
    s.pendingEvent = null;
    s.phase = 'playing';
    return s;
  }
  const option = template.options.find((o) => o.id === optionId);
  if (!option || !optionAvailable(state, option)) return state;

  const s = cloneState(state);
  const lines: string[] = [];
  let rng = takeRng(s);

  // 立即代价
  applyEffect(s, option.cost, lines);

  // 战斗选项：先结算代价，再进入战斗；胜负效果在战斗结束时应用
  if (option.combat) {
    putRng(s, rng);
    startCombatInternal(
      s,
      option.combat.enemy,
      { type: 'event', templateId: template.id, optionId: option.id },
      { realmOffset: option.combat.realmOffset ?? 0, kind: option.combat.kind, attackScale: option.combat.attackScale },
    );
    return s;
  }

  let roll: DiceRoll | null = null;
  if (option.check) {
    const attrValue = effectiveAttributes(s.character)[option.check.attr];
    const r = performCheck(rng, option.check, attrValue, 0);
    roll = r.roll;
    rng = r.next;
    if (roll.success) {
      applyEffect(s, option.success, lines);
    } else {
      applyEffect(s, option.failure, lines);
      const te = aggregateTalentEffects(s.character.talents);
      if (te.failCultivation > 0) {
        const need = getRealm(s.character.realmId).cultivationNeeded;
        s.character.cultivation = Math.min(need, s.character.cultivation + te.failCultivation);
        lines.push(`灾星入命：检定失败，修为 +${te.failCultivation}。`);
      }
    }
  } else {
    applyEffect(s, option.success, lines);
  }

  putRng(s, rng);
  if (!s.dead) {
    const chainLine = advanceChainOnResolved(template.id, s.character.flags);
    if (chainLine) lines.push(chainLine);
  }
  s.stats.eventsResolved += 1;
  s.templateLastTurn[template.id] = s.turn;
  if (template.once) s.usedTemplates.push(template.id);
  registerEventOutcome(s, template);
  applyDirectorResolution(s, template.id, template.title, lines);
  s.lastRoll = roll;
  s.lastResolution = { title: template.title, lines: [...lines], roll };
  addLog(s, `【${template.title}】${option.label}：${lines.join(' ')}`, 'event');
  s.pendingEvent = null;
  s.phase = 'playing';

  // 心魔阈值触发
  if (s.character.heartDemon >= HEART_DEMON_EVENT_THRESHOLD && s.character.heartDemon < HEART_DEMON_DEATH_THRESHOLD) {
    addLog(s, '心魔渐重，你隐约听见心底有声音在低语……', 'event');
  }
  checkDeath(s);
  return s;
}


/** P16：结算后处理伏笔兑现与开启（只写展示态与伏笔数组，不改任何数值） */
function applyDirectorResolution(s: GameState, templateId: string, title: string, lines: string[]): void {
  const settled = settleForeshadow(s, templateId);
  if (settled) {
    lines.push(settled.hint);
    addChronicle(s, { scope: {}, kind: 'event', title: `伏笔兑现 · ${title}`, text: settled.hint, importance: 2 });
  }
  const opened = openForeshadow(s, templateId);
  if (opened) {
    addLog(s, `你心中隐约记下一桩事：${opened.hint}`, 'event');
  }
}

/** 尝试突破到下一境界（内部：不扣精力、不自动过月） */
function attemptBreakthroughInternal(s: GameState): GameState {
  if (s.dead || !canBreakthrough(s)) return s;
  const c = s.character;
  const realm = getRealm(c.realmId);
  const nextRealm = getRealm(c.realmId + 1);
  const chance = breakthroughChance(s);
  let rng = takeRng(s);
  const d = rollD100(rng);
  rng = d.next;
  const success = d.value <= Math.round(chance * 100);
  // 破境丹：突破后消耗
  if (c.flags['pill_breakthrough_bonus']) delete c.flags['pill_breakthrough_bonus'];

  const lifespanBefore = c.lifespan;
  if (success) {
    c.realmId += 1;
    c.stage = 1;
    c.cultivation = 0;
    c.lifespan = nextRealm.lifespan;
    c.maxHp += 20;
    c.hp = Math.min(c.maxHp, c.hp + 20);
    s.stats.breakthroughs += 1;
    recordRipple(s, { kind: 'breakthrough', text: `${s.character.name}突破至${nextRealm.name}境`, severity: 3 });
    const text = `突破至${nextRealm.name}境！寿元 ${lifespanBefore} → ${nextRealm.lifespan}。`;
    s.breakthroughFlash = {
      realmName: nextRealm.name,
      lifespanBefore,
      lifespanAfter: nextRealm.lifespan,
      text,
    };
    addLog(s, text, 'breakthrough');
  } else {
    c.cultivation = Math.max(0, c.cultivation - Math.round(realm.cultivationNeeded * 0.4));
    c.heartDemon = Math.min(100, c.heartDemon + 10);
    addLog(s, `冲击${nextRealm.name}境失败，修为倒退，心魔 +10。`, 'breakthrough');
  }
  putRng(s, rng);
  return s;
}

/** 尝试突破（公开接口：耗 1 精力，精力耗尽自动过月） */
export function attemptBreakthrough(state: GameState): GameState {
  if (state.dead || state.phase === 'event' || state.phase === 'combat' || state.phase === 'dead') return state;
  if (!canBreakthrough(state)) return state;
  if (state.energy < ENERGY_COST.breakthrough) return state;
  const s = cloneState(state);
  s.energy -= ENERGY_COST.breakthrough;
  attemptBreakthroughInternal(s);
  checkDeath(s);
  autoAdvanceIfExhausted(s);
  return s;
}

/** 关闭突破结算条 */
export function dismissBreakthroughFlash(state: GameState): GameState {
  if (!state.breakthroughFlash) return state;
  const s = cloneState(state);
  s.breakthroughFlash = null;
  return s;
}

/** 关闭事件结算（公示骰面板） */
export function dismissResolution(state: GameState): GameState {
  if (!state.lastResolution) return state;
  const s = cloneState(state);
  s.lastResolution = null;
  return s;
}

// ── 战斗集成 ──────────────────────────────────────────────

/** 开始一场战斗（内部：不扣精力，不改 phase 以外的东西） */
function startCombatInternal(
  s: GameState,
  enemyTemplateId: string,
  source: NonNullable<CombatState['source']>,
  opts: { realmOffset?: number; kind?: CombatState['enemyKind']; attackScale?: number } = {},
): void {
  const cs = createCombatState(s, enemyTemplateId, {
    realmOffset: opts.realmOffset ?? 0,
    attackScale: opts.attackScale,
    source,
    enemyKind: opts.kind,
  });
  s.pendingCombat = cs;
  s.phase = 'combat';
  addLog(s, `遭遇${cs.enemy.name}，战斗开始。`, 'combat');
}

/** 由事件选项进入战斗时保留的选项上下文 */
function finishCombat(s: GameState, outcome: 'won' | 'lost' | 'fled'): void {
  const cs = s.pendingCombat;
  if (!cs) return;
  const c = s.character;
  cs.finished = true;
  cs.playerWon = outcome === 'won';
  const lines: string[] = [];
  const title = cs.enemy.name;

  // 气血同步回角色
  c.hp = Math.max(0, Math.min(c.maxHp, cs.player.hp));

  if (outcome === 'won') {
    const reward = combatVictoryReward(s, cs);
    const need = getRealm(c.realmId).cultivationNeeded;
    c.cultivation = Math.min(need, c.cultivation + reward.cultivation);
    c.spiritStones += reward.stones;
    s.stats.combats += 1;
    lines.push(`击败${cs.enemy.name}：修为 +${reward.cultivation}，灵石 +${reward.stones}。`);
  } else if (outcome === 'lost') {
    const pen = combatDefeatPenalty(s, cs);
    c.hp = 1;
    c.cultivation = Math.max(0, c.cultivation - pen.cultivationLoss);
    c.spiritStones = Math.max(0, c.spiritStones - pen.stonesLoss);
    lines.push(`败于${cs.enemy.name}：气血仅余 1，修为 -${pen.cultivationLoss}，灵石 -${pen.stonesLoss}。`);
    if (pen.lethal) {
      s.dead = true;
      s.deathReason = `死于${cs.enemy.name}之手`;
      lines.push(`你重伤不治，${s.deathReason}。`);
    }
    // 天生灵体：战死同样可免死一次
    if (s.dead && c.deathSaves > 0) {
      c.deathSaves -= 1;
      s.dead = false;
      s.deathReason = '';
      c.hp = Math.max(1, Math.round(c.maxHp * 0.3));
      lines.push('天赋护体，死中得活。你从鬼门关前被硬生生拉了回来。');
    }
  } else {
    lines.push(`从${cs.enemy.name}手下脱身，未分胜负。`);
  }

  // 事件战斗：应用选项的胜负效果并补记事件统计
  const src = cs.source;
  if (src && src.type === 'sectTask') {
    const taskDef = SECT_TASK_BY_ID[src.taskId];
    if (taskDef) {
      applyTaskOutcome(s, taskDef, outcome === 'won', lines);
      addLog(s, `【宗门任务·${taskDef.name}】${lines.join(' ')}`, 'event');
    }
  } else if (src && src.type === 'grandExam') {
    applyExamOutcome(s, outcome !== 'lost', lines);
    addLog(s, `【宗门大比】${lines.join(' ')}`, 'event');
  } else if (src && src.type === 'event') {
    const tpl = getTemplate(src.templateId);
    const opt = tpl?.options.find((o) => o.id === src.optionId);
    if (tpl && opt) {
      if (outcome === 'won') applyEffect(s, opt.success, lines);
      else if (outcome === 'lost') applyEffect(s, opt.failure, lines);
      else applyEffect(s, opt.failure, lines);
      if (!s.dead) {
        const chainLine = advanceChainOnResolved(tpl.id, s.character.flags);
        if (chainLine) lines.push(chainLine);
      }
      s.stats.eventsResolved += 1;
      s.templateLastTurn[tpl.id] = s.turn;
      if (tpl.once) s.usedTemplates.push(tpl.id);
      registerEventOutcome(s, tpl);
      applyDirectorResolution(s, tpl.id, tpl.title, lines);
      addLog(s, `【${tpl.title}】${opt.label}：${lines.join(' ')}`, 'event');
    }
  } else {
    addLog(s, `【${title}】${lines.join(' ')}`, 'combat');
  }

  // P18：战斗结果写入涟漪，供 NPC 间口耳相传
  if (outcome === 'won') recordRipple(s, { kind: 'battle_win', text: `${c.name}击败了${cs.enemy.name}`, severity: 2 });
  else if (outcome === 'lost') recordRipple(s, { kind: 'battle_lose', text: `${c.name}败于${cs.enemy.name}之手`, severity: 2 });

  // 战败后至少保留 1 点气血（除非判定致死）
  if (outcome === 'lost' && !s.dead) c.hp = Math.max(1, Math.min(c.maxHp, c.hp));

  s.pendingCombat = null;
  s.phase = 'playing';
  s.lastResolution = { title: outcome === 'won' ? `战 胜 · ${title}` : outcome === 'lost' ? `败 北 · ${title}` : `脱 身 · ${title}`, lines, roll: null };
  checkDeath(s);
}

/** 玩家在战斗中选择一个行动 */
export function combatPlayerAction(state: GameState, action: CombatAction): GameState {
  if (state.phase !== 'combat' || !state.pendingCombat) return state;
  const s = cloneState(state);
  const cs = s.pendingCombat!;
  let rng = takeRng(s);
  const res = stepCombat(cs, action, s.character, rng);
  rng = res.rng;
  putRng(s, rng);
  if (res.outcome === 'ongoing') {
    return s;
  }
  finishCombat(s, res.outcome);
  return s;
}

/** 一键自动战斗（模拟与测试用：优先法诀，其次攻击，残血用回春丹） */
export function autoCombat(state: GameState): GameState {
  if (state.phase !== 'combat' || !state.pendingCombat) return state;
  let s = state;
  let guard = 0;
  while (s.phase === 'combat' && s.pendingCombat && guard < 200) {
    guard++;
    const cs = s.pendingCombat;
    const c = s.character;
    let action: CombatAction = { type: 'attack' };
    if (cs.player.hp <= cs.player.maxHp * 0.3 && (c.pills['pill_heal'] ?? 0) > 0) {
      action = { type: 'pill', pillId: 'pill_heal' };
    } else {
      const tech = cs.player.techniques
        .map((id) => TECHNIQUE_BY_ID[id])
        .find((t) => t?.combatEffect && cs.player.mana >= t.combatEffect.manaCost);
      if (tech) action = { type: 'technique', techniqueId: tech.id };
    }
    s = combatPlayerAction(s, action);
  }
  return s;
}

/** 坊市购买（包装 items.buyEntry，供 UI/模拟调用） */
export function buyFromShop(state: GameState, entryId: string): GameState {
  const entry = shopEntries().find((e) => e.id === entryId);
  if (!entry) return state;
  return buyShopEntry(state, entry);
}

/** 平时服丹 */
export function takePill(state: GameState, pillId: string): GameState {
  if (state.dead || state.phase === 'event' || state.phase === 'combat' || state.phase === 'dead') return state;
  return useDailyPill(state, pillId);
}

// ── 宗门集成（P6）────────────────────────────────────────────

/** 加入宗门（耗 1 精力；需在山门/对应地格） */
export function joinSect(state: GameState, sectId: string): GameState {
  if (state.dead || state.phase === 'event' || state.phase === 'combat' || state.phase === 'dead') return state;
  if (state.energy < 1) return state;
  if (!sectOf(sectId)) return state;
  if (!canJoinSectHere(state, sectId)) return state;
  const s = cloneState(state);
  const r = joinSectInPlace(s, sectId);
  if (!r.ok) return state;
  s.energy -= 1;
  recordRipple(s, { kind: 'sect_join', text: `${s.character.name}拜入${sectOf(sectId)?.name ?? '宗门'}`, sectId, severity: 2 });
  for (const line of r.lines) addLog(s, line, 'event');
  autoAdvanceIfExhausted(s);
  return s;
}

/** 退出宗门 */
export function leaveSect(state: GameState): GameState {
  if (state.dead || state.phase === 'event' || state.phase === 'combat' || state.phase === 'dead') return state;
  const s = cloneState(state);
  const sectId = s.character.sectId;
  const r = leaveSectInPlace(s);
  if (!r.ok) return state;
  recordRipple(s, { kind: 'sect_leave', text: `${s.character.name}离开${sectOf(sectId)?.name ?? '原宗门'}`, sectId: sectId ?? undefined, severity: 2 });
  for (const line of r.lines) addLog(s, line, 'event');
  return s;
}

/** 晋升（不耗精力，每回合一次） */
export function promoteSect(state: GameState): GameState {
  if (state.dead || state.phase === 'event' || state.phase === 'combat' || state.phase === 'dead') return state;
  const s = cloneState(state);
  const r = promoteSectInPlace(s);
  if (!r.ok) return state;
  for (const line of r.lines) addLog(s, line, 'event');
  return s;
}

/** 捐献灵石换贡献（不耗精力） */
export function contributeStones(state: GameState, stones: number): GameState {
  if (state.dead || state.phase === 'event' || state.phase === 'combat' || state.phase === 'dead') return state;
  const s = cloneState(state);
  const r = contributeInPlace(s, stones);
  if (!r.ok) return state;
  for (const line of r.lines) addLog(s, line, 'event');
  return s;
}

/** 贡献兑换 */
export function exchangeSectReward(state: GameState, entryId: string): GameState {
  if (state.dead || state.phase === 'event' || state.phase === 'combat' || state.phase === 'dead') return state;
  const s = cloneState(state);
  const r = exchangeInPlace(s, entryId);
  if (!r.ok) return state;
  for (const line of r.lines) addLog(s, line, 'event');
  return s;
}

/** 可接取任务 */
export function listSectTasks(state: GameState) {
  return availableSectTasks(state);
}

/** 接取宗门任务（耗 1 精力） */
export function acceptSectTask(state: GameState, templateId: string): GameState {
  if (state.dead || state.phase === 'event' || state.phase === 'combat' || state.phase === 'dead') return state;
  if (state.energy < 1) return state;
  const s = cloneState(state);
  const r = acceptSectTaskInPlace(s, templateId);
  if (!r.ok) return state;
  s.energy -= 1;
  for (const line of r.lines) addLog(s, line, 'event');
  autoAdvanceIfExhausted(s);
  return s;
}

/** 执行当前进行中的宗门任务（耗 1 精力；战斗任务进入战斗） */
export function doSectTask(state: GameState): GameState {
  if (state.dead || state.phase === 'event' || state.phase === 'combat' || state.phase === 'dead') return state;
  if (state.energy < 1) return state;
  const active = activeSectTask(state);
  if (!active) return state;
  const { def } = active;
  const s = cloneState(state);
  const lines: string[] = [];

  if (def.kind === 'donate') {
    const cost = def.stonesCost ?? 0;
    if (s.character.spiritStones < cost) return state;
    s.character.spiritStones -= cost;
    applyTaskOutcome(s, def, true, lines);
    s.energy -= 1;
    addLog(s, `【宗门任务·${def.name}】${lines.join(' ')}`, 'event');
    checkDeath(s);
    autoAdvanceIfExhausted(s);
    return s;
  }
  if (def.kind === 'combat' && def.enemy) {
    s.energy -= 1;
    startCombatInternal(s, def.enemy, { type: 'sectTask', taskId: def.id }, { realmOffset: def.enemyRealmOffset ?? 0, kind: 'rogue' });
    return s;
  }
  // check 任务
  let rng = takeRng(s);
  const check = def.check ?? { attr: 'comprehension' as const, dc: 45 };
  const attrValue = effectiveAttributes(s.character)[check.attr];
  const r = performCheck(rng, check, attrValue, 0);
  rng = r.next;
  putRng(s, rng);
  const roll = r.roll;
  applyTaskOutcome(s, def, roll.success, lines);
  s.energy -= 1;
  s.lastRoll = roll;
  s.lastResolution = { title: `宗门任务 · ${def.name}`, lines: [...lines], roll };
  addLog(s, `【宗门任务·${def.name}】${roll.success ? '完成' : '未竟'}：${lines.join(' ')}`, 'event');
  checkDeath(s);
  autoAdvanceIfExhausted(s);
  return s;
}

/** 大比报名（耗 1 精力，进入战斗） */
export function enterGrandExam(state: GameState): GameState {
  if (state.dead || state.phase === 'event' || state.phase === 'combat' || state.phase === 'dead') return state;
  const check = canEnterGrandExam(state);
  if (!check.ok) return state;
  const s = cloneState(state);
  s.energy -= GRAND_EXAM.energyCost;
  const rank = s.character.sectRank;
  startCombatInternal(s, GRAND_EXAM.enemy, { type: 'grandExam' }, { realmOffset: rank >= 3 ? 1 : 0, kind: 'cultivator' });
  return s;
}

/** 宗门信息摘要（UI 用） */
export function sectExchangeEntries(state: GameState) {
  const sect = sectOf(state.character.sectId);
  if (!sect) return [];
  return sect.exchange.map((e) => ({ entry: e, check: canExchange(state, e) }));
}

/** 预览转世分配（不耗 RNG，供 UI 校验与显示花费） */
export function previewReincarnate(state: GameState, allocation?: ReincarnationAllocation) {
  const meta = normalizeMeta(state.meta);
  const v = validateAllocation(meta.legacyPoints, allocation);
  return {
    available: meta.legacyPoints,
    cost: v.cost,
    ok: v.ok,
    reason: v.reason,
    echoStones: meta.lives >= 1 ? echoStonesFor(meta.prevRealm) : 0,
    talentCount: meta.lives >= 1 ? 2 : 1,
  };
}

/** 死亡后进入下一世：消费传承点、生成天赋、发放前世回响 */
export function reincarnate(state: GameState, allocation?: ReincarnationAllocation): GameState {
  const meta = normalizeMeta(state.meta);
  const v = validateAllocation(meta.legacyPoints, allocation);
  const alloc = v.ok ? allocation : undefined;
  const spent = v.ok ? allocationCost(alloc) : 0;
  const remaining = Math.max(0, meta.legacyPoints - spent);
  const prevRealm = Math.max(meta.prevRealm, state.character.realmId);
  const prevLives = Math.max(meta.lives, 1);
  const newSeed = (state.seed * 1664525 + 1013904223) >>> 0;
  const talentCount = prevLives >= 1 ? 2 : 1;
  const r = makeDraft(newSeed, state.rngCounter, talentCount);
  let draft = r.draft;
  // 应用传承点分配（属性上限 100；灵石兑换上限 20 点 = 40 灵石）
  if (alloc) draft = applyAllocationToDraft(draft, alloc);
  const nextMeta: MetaProgress = {
    ...meta,
    lives: prevLives,
    legacyPoints: remaining,
    prevRealm,
    bestRealm: Math.max(meta.bestRealm, prevRealm),
    totalEvents: Math.max(meta.totalEvents, state.stats.eventsResolved),
    prevEndingId: state.endingId ?? meta.prevEndingId,
  };
  const s = startGame(newSeed, r.counter, draft, nextMeta);
  // 跨世重放：沿用前世固化的 AI 提案开关，保证 reincarnate 命令可确定性重放
  if (s.replayOrigin && state.replayOrigin) {
    s.replayOrigin.aiEnabled = state.replayOrigin.aiEnabled;
  }
  // 注意：传承点余额只保存在 meta.legacyPoints，避免下次死亡重复累加
  // 前世回响（第 2 世起：专属事件标记 + 按前世境界的少量灵石，总灵石不超 60）
  if (prevLives >= 1) {
    s.character.flags['past_life_echo'] = true;
    const echo = echoStonesFor(prevRealm);
    if (echo > 0) {
      const room = Math.max(0, 60 - s.character.spiritStones);
      const gained = Math.min(echo, room);
      s.character.spiritStones += gained;
      if (gained > 0) addLog(s, `前世回响：旧梦残影未散，你莫名多出 ${gained} 块灵石。`, 'system');
    }
  }
  addLog(s, `轮回转世。前世传承 ${meta.legacyPoints} 点，此世用去 ${spent} 点，余 ${remaining} 点。`, 'system');
  return s;
}

/** 把草稿写入状态（用于角色创建界面确认） */
export function draftToCharacter(draft: CharacterDraft): Character {
  return createCharacter(draft);
}

export { randInt };
