// 万劫问仙 · 规则内核批量模拟器（P28 阶段 8）
// 特征：
// - 脱离全局 RNG 耦合：所有随机都来自显式种子的 createRng，AI 由 ScriptedAiProvider 确定性应答
// - 跑真实规则层：创角/世界生成/采集/炼丹/炼器/符箓/阵法/御兽/即时战斗/破境/天劫/轮回传承/图鉴
// - 输出可复算的汇总与哈希；同一 seed/games 永远得到同一 hash
import { AiRuntime } from '../ai/runtime';
import {
  generateCombatIntro,
  generateDialogue,
  generateEncounter,
  generateNpc,
  generateOutcome,
  generatePoiIntro,
} from '../ai/director';
import type { SceneContext } from '../ai/prompts';
import { ScriptedAiProvider, type ScriptedAiRecord } from '../ai/providers/scripted';
import type { AiProvider } from '../ai/types';
import { DEFAULT_AI_CONFIG } from '../ai/config';
import { AGE_MS_PER_YEAR, REALMS, lifespanFor, realmName } from '../core/constants';
import {
  bottleRipen,
  claimSystemTask,
  elderConsult,
  pigToggle,
  signIn,
  spaceHarvest,
  spacePlant,
  systemTasks,
} from '../core/golden';
import { ensureCave, upgradeCave, cavePlant, caveHarvest, caveMatureIn, CAVE_CROPS } from '../core/cave';
import { bossReward } from '../core/boss';
import { createCustomSpell, ensureCustomSpells, MAX_CUSTOM_SPELLS } from '../core/customSpells';
import { relieveDemon, seclude } from '../core/cultivation';
import {
  BEAST_MAX_INTIMACY,
  PILLS,
  TALISMANS,
  WEAPONS,
  alchemyAttempt,
  beastDrops,
  consumeTalisman,
  ensureArts,
  feedBeast,
  forgeAttempt,
  gatherAtPoi,
  hasAll,
  itemCount,
  pillKey,
  recordBeastCandidate,
  setFormation,
  talismanAttempt,
  tameBeast,
  usePill,
  weaponAttackBonus,
  addItem,
} from '../core/arts';
import {
  applyBeastSkillEffect,
  beastAttackTotal,
  beastElement,
  beastEvolutionCheck,
  beastSkillOf,
  evolveBeast,
} from '../core/beasts';
import {
  TRIBULATION_GUARD_MP,
  breakthroughStatus,
  completeTribulation,
  createTribulation,
  takeTribulationWave,
  chooseGuardian,
  clearPendingGuardian,
  guardianOptions,
  pendingGuardianReduce,
} from '../core/breakthrough';
import { notePoiVisit } from '../core/regionEvents';
import { rollCharacter } from '../core/character';
import {
  MAX_ACTIVE_TECHNIQUES,
  availableTechniques,
  canLearnTechnique,
  equipTechnique,
  learnTechnique,
  techniqueAttackBonus,
  techniqueDef,
  unequipTechnique,
  type TechniqueDef,
} from '../core/techniques';
import { buyGood, sellItem, sellableItems } from '../core/market';
import { isTeleportActivated, teleportPois, teleportTo } from '../core/teleport';
import { codexIdForInventoryKey, codexProgress, recordCodexEntry, syncCodexFromState } from '../core/codex';
import {
  ENEMY_NAMES,
  allEnemiesDead,
  castBasicAttack,
  damageEnemy,
  castSkill,
  combatReward,
  createCombatState,
  enemyKindsForPoi,
  nearestEnemy,
  playerSkills,
  spawnEnemies,
  tickCombat,
  type CombatReward,
  type EnemyKind,
} from '../core/combat';
import {
  DEFAULT_DIFFICULTY,
  difficultyLabel,
  difficultySpawnOptions,
  normalizeDifficulty,
  type DifficultyId,
} from '../core/difficulty';
import {
  addJournal,
  addMemory,
  advanceAge,
  applyEffects,
  createNewGame,
  hourOfDay,
  timeOfDayLabel,
  forceBreakthrough,
} from '../core/game';
import {
  LEGACY_TALENTS,
  applyLegacyToState,
  canUnlockTalent,
  hasTalent,
  recordPastLife,
  unlockTalent,
  REINCARNATION_SHOP,
  buyShopItem,
  canBuyShopItem,
} from '../core/reincarnation';
import { createRng, hashString, type Rng } from '../core/rng';
import { SECT_QUESTS, TOURNAMENT_ROUNDS, holdTournament, joinSect, sectForElement, sectQuestCheck, takeSectQuest, attackTerritory, collectTerritory, ensureSectTerritories, TERRITORIES, territoryRaidCheck, rivalOf, joinSect as simJoinSect, sectChallenge, sectGift } from '../core/sect';
import { defaultMeta } from '../core/save';
import type { GameState, MetaState } from '../core/types';
import { POI_DEFS, biomeAt, biomeName, type Poi, type World } from '../world/world';

export const SIM_VERSION = 'p28-sim-1';

export interface SimulateOptions {
  /** 连续转世的局数（每一局是一世） */
  games?: number;
  /** 总种子：同 seed/games 必得同一结果 */
  seed?: number;
  /** 单世最多步数 */
  maxSteps?: number;
  /** 每步消耗的寿元（年） */
  yearsPerStep?: number;
  /** 注入自定义 Provider（默认 ScriptedAiProvider） */
  provider?: AiProvider;
  /** 战斗难度（默认 standard） */
  difficulty?: DifficultyId;
}

export interface LifeResult {
  index: number;
  name: string;
  ended: boolean;
  cause: string;
  realmIndex: number;
  realm: string;
  age: number;
  steps: number;
  encounters: number;
  combats: number;
  wins: number;
  breakthroughs: number;
  tribulations: number;
  tribulationsPassed: number;
  tribulationGuards: number;
  discoveries: number;
  regionChains: number;
  gathers: number;
  crafted: number;
  trades: number;
  /** 经由传送阵传送的次数 */
  teleports: number;
  /** 拜入的宗门 id */
  sectId: string | null;
  /** 完成的宗门任务数 */
  sectQuests: number;
  /** 参加宗门大比次数 */
  tournaments: number;
  /** 大比夺冠次数 */
  tournamentWins: number;
  /** 在藏经阁习得的功法数 */
  techniquesLearned: number;
  /** 灵兽在战斗中施展兽技的次数 */
  beastSkills: number;
  reactions: number;
  /** 金手指主动使用/领奖次数 */
  goldenUses: number;
  /** 闭关修炼次数 */
  seclusions: number;
  customCreated: number;
  bossKills: number;
  bossEnrages: number;
  /** 魔君专属掉落入囊件数 */
  bossDrops: number;
  /** 领地出征胜场 */
  territoryWins: number;
  /** 领地收益灵石 */
  territoryStones: number;
  /** 领地遇袭次数 */
  territoryRaids: number;
  /** 击退袭击次数 */
  territoryRepels: number;
  /** 领地失守次数 */
  territoryLost: number;
  /** 转投他门次数 */
  sectSwitches: number;
  /** 迎战敌宗使者次数 */
  sectChallenges: number;
  /** 击退使者次数 */
  sectChallengeWins: number;
  /** 收取结盟大礼次数 */
  sectGifts: number;
  shopBuys: number;
  /** 洞府晋升次数 */
  caveUpgrades: number;
  /** 灵田收获次数 */
  caveHarvests: number;
  /** 走火入魔次数 */
  devilBacklash: number;
  /** 战斗落败次数 */
  losses: number;
  legacy: number;
  aiCalls: number;
}

export interface RealmBucket {
  realmIndex: number;
  realm: string;
  count: number;
  ratio: number;
}

export interface SimulationSummary {
  version: string;
  games: number;
  seed: number;
  yearsPerStep: number;
  maxSteps: number;
  /** 战斗难度 */
  difficulty: DifficultyId;
  /** 战斗难度中文名 */
  difficultyName: string;
  elapsedMs: number;
  /** 单次 AI 调用平均耗时（毫秒，含脚本化 Provider 的进程内开销） */
  msPerAiCall: number;
  /** 平均每世耗时（毫秒） */
  msPerLife: number;
  aiCalls: number;
  promptChars: number;
  completionChars: number;
  /** 粗略 token 估算（4 字符约 1 token，仅离线统计） */
  approxTokens: number;
  ended: number;
  causes: Record<string, number>;
  realms: RealmBucket[];
  avgRealm: number;
  minRealm: number;
  maxRealm: number;
  avgAge: number;
  avgSteps: number;
  totals: {
    encounters: number;
    combats: number;
    wins: number;
    breakthroughs: number;
    tribulations: number;
    tribulationsPassed: number;
    tribulationGuards: number;
    discoveries: number;
    regionChains: number;
    gathers: number;
    crafted: number;
    trades: number;
    teleports: number;
    sectQuests: number;
    tournaments: number;
    tournamentWins: number;
    techniquesLearned: number;
    beastSkills: number;
    reactions: number;
    goldenUses: number;
    seclusions: number;
  customCreated: number;
  bossKills: number;
  bossEnrages: number;
  bossDrops: number;
  territoryWins: number;
  territoryStones: number;
  territoryRaids: number;
  territoryRepels: number;
  territoryLost: number;
  sectSwitches: number;
  sectChallenges: number;
  sectChallengeWins: number;
  sectGifts: number;
  shopBuys: number;
  caveUpgrades: number;
  caveHarvests: number;
    devilBacklash: number;
    losses: number;
    legacyPoints: number;
  };
  codexFound: number;
  codexTotal: number;
  lives: LifeResult[];
  hash: string;
}

export interface SimulationRun {
  summary: SimulationSummary;
  records: ScriptedAiRecord[];
  meta: MetaState;
}

function sceneFor(state: GameState, world: World, poi: Poi): SceneContext {
  const bx = Math.max(0, Math.min(world.width - 1, Math.floor(poi.x)));
  const by = Math.max(0, Math.min(world.height - 1, Math.floor(poi.y)));
  const biome = biomeAt(world, bx, by);
  return {
    locationName: poi.name,
    biomeName: biomeName(biome),
    poiKind: poi.kind,
    x: Math.round(poi.x),
    y: Math.round(poi.y),
    timeOfDay: timeOfDayLabel(hourOfDay(state)),
  };
}

/** 记录背包里所有可入图鉴的条目 */
function recordInventoryCodex(state: GameState, meta: MetaState): void {
  for (const key of Object.keys(state.inventory ?? {})) {
    const id = codexIdForInventoryKey(key);
    if (id) recordCodexEntry(meta, id);
  }
}

/** 尝试炼丹并立刻服下增长类丹药 */
function tryAlchemy(state: GameState, meta: MetaState, rng: Rng): number {
  let crafted = 0;
  const order = ['pill_break', 'pill_qi', 'pill_spirit', 'pill_heal'] as const;
  for (const pillId of order) {
    const def = PILLS.find((p) => p.id === pillId);
    if (!def) continue;
    if (!hasAll(state, def.need)) continue;
    const res = alchemyAttempt(state, pillId, 0.35 + rng.next() * 0.35);
    if (!res.ok || !res.quality) continue;
    crafted += 1;
    const key = pillKey(pillId, res.quality);
    const cid = codexIdForInventoryKey(key);
    if (cid) recordCodexEntry(meta, cid);
    if (def.effect.kind === 'cultivation') {
      usePill(state, key);
    }
  }
  return crafted;
}

/** 尝试炼器 / 布阵 / 画符 */
function tryArts(state: GameState, meta: MetaState): number {
  let crafted = 0;
  const arts = ensureArts(state);
  if (!arts.weapon) {
    const w =
      WEAPONS.find((x) => x.id === 'sword_cold' && hasAll(state, x.need)) ??
      WEAPONS.find((x) => x.id === 'sword_iron' && hasAll(state, x.need));
    if (w) {
      const res = forgeAttempt(state, w.id, [0.5, 0.5, 0.5]);
      if (res.ok) {
        crafted += 1;
        recordCodexEntry(meta, `weapon:${w.id}`);
      }
    }
  }
  if (!arts.formation && itemCount(state, 'crystal') >= 1 && state.character.spiritStones >= 20) {
    const id = state.character.realmIndex >= 3 ? 'hu_shen' : 'ju_ling';
    const res = setFormation(state, id);
    if (res.ok) {
      crafted += 1;
      recordCodexEntry(meta, `formation:${id}`);
    }
  }
  for (const t of TALISMANS) {
    if (!hasAll(state, t.need)) continue;
    const res = talismanAttempt(state, t.id, [...t.runes]);
    if (res.ok) {
      crafted += 1;
      recordCodexEntry(meta, `talisman:${t.id}`);
    }
  }
  return crafted;
}

/** 尝试驯服战斗后留下的候选灵兽，并喂养 / 进化当前出战灵兽 */
function tryTame(state: GameState, meta: MetaState, rng: Rng): boolean {
  const arts = ensureArts(state);
  let acted = false;
  const kind = arts.candidates.find((k) => !arts.stable.some((b) => b.kind === k));
  if (kind && itemCount(state, 'core') >= 1) {
    const res = tameBeast(state, kind, rng);
    if (res.ok) {
      recordCodexEntry(meta, `beast:${kind}`);
      acted = true;
    }
  }
  const beast = arts.beast;
  if (beast && beast.intimacy < BEAST_MAX_INTIMACY) {
    const food =
      itemCount(state, 'herb_fire') >= 4 ? 'herb_fire' : itemCount(state, 'herb_dew') >= 6 ? 'herb_dew' : null;
    if (food && feedBeast(state, food).ok) acted = true;
  }
  if (beast && beastEvolutionCheck(state).ok) {
    if (evolveBeast(state).ok) acted = true;
  }
  return acted;
}

/** 在坊市做一笔买卖：灵石充裕时先换法宝，再买丹药；灵材富余时卖掉一件 */
function trySeclusion(state: GameState, rng: Rng, step: number): { seclusions: number; backlash: number } {
  if (step % 50 !== 0) return { seclusions: 0, backlash: 0 };
  const roll = rng.next();
  const tier = roll < 0.6 ? 'sit' : roll < 0.9 ? 'short' : 'long';
  const res = seclude(state, tier);
  return { seclusions: 1, backlash: res.backlash ? 1 : 0 };
}

function tryCreateCustom(state: GameState, rng: Rng): number {
  if (ensureCustomSpells(state).length >= MAX_CUSTOM_SPELLS) return 0;
  const element = rng.pick(['metal', 'wood', 'water', 'fire', 'earth'] as const);
  const form = rng.pick(['bolt', 'nova', 'swift'] as const);
  const res = createCustomSpell(state, '', element, form);
  return res.ok ? 1 : 0;
}

function tryCave(state: GameState, rng: Rng): { upgrades: number; harvests: number } {
  const cave = ensureCave(state);
  let upgrades = 0;
  let harvests = 0;
  if (rng.chance(0.4) && upgradeCave(state).ok) upgrades += 1;
  cave.plots.forEach((plot, i) => {
    if (!plot.crop) {
      const owned = CAVE_CROPS.filter((c) => (state.inventory[c] ?? 0) > 0);
      if (owned.length > 0) cavePlant(state, i, rng.pick(owned));
    } else if (caveMatureIn(state, plot) <= 0) {
      if (caveHarvest(state, i).ok) harvests += 1;
    }
  });
  return { upgrades, harvests };
}

function tryTerritory(state: GameState): { wins: number; stones: number; raids: number; repels: number; lost: number } {
  let wins = 0;
  let stones = 0;
  const collected = collectTerritory(state);
  if (collected.ok) stones += collected.stones ?? 0;
  const raid = territoryRaidCheck(state);
  const raids = raid.ok ? 1 : 0;
  const repels = raid.ok && raid.repelled ? 1 : 0;
  const lost = raid.ok && !raid.repelled ? 1 : 0;
  ensureSectTerritories(state);
  const held = new Set(state.sect?.territoriesHeld ?? []);
  for (const def of TERRITORIES) {
    if (held.has(def.id)) continue;
    if (attackTerritory(state, def.id).ok) wins += 1;
    break;
  }
  return { wins, stones, raids, repels, lost };
}

function tryDiplomacy(state: GameState, rng: Rng): { switches: number; challenges: number; wins: number; gifts: number } {
  let switches = 0;
  let challenges = 0;
  let wins = 0;
  let gifts = 0;
  const gift = sectGift(state);
  if (gift.ok) gifts += 1;
  const ch = sectChallenge(state);
  if (ch.ok) {
    challenges += 1;
    if (ch.won) wins += 1;
  }
  const rival = rivalOf(state);
  if (rival && state.sect?.id && state.character.spiritStones > 300 && rng.chance(0.02)) {
    if (simJoinSect(state, rival.id).ok) switches += 1;
  }
  return { switches, challenges, wins, gifts };
}

function tryGolden(state: GameState): number {
  let uses = 0;
  const id = state.character.goldenFinger;
  if (id === 'elder') {
    if (elderConsult(state).ok) uses += 1;
  } else if (id === 'signin') {
    if (signIn(state).ok) uses += 1;
  } else if (id === 'bottle') {
    if (bottleRipen(state).ok) uses += 1;
  } else if (id === 'space') {
    if (itemCount(state, 'herb_dew') > 0 && spacePlant(state, 0, 'herb_dew').ok) uses += 1;
    if (spaceHarvest(state, 0).ok) uses += 1;
  } else if (id === 'system') {
    for (const t of systemTasks(state)) {
      if (t.claimable && claimSystemTask(state, t.id).ok) uses += 1;
    }
  } else if (id === 'pig') {
    if (pigToggle(state).ok) uses += 1;
  }
  return uses;
}

function tryMarket(state: GameState, rng: Rng): number {
  let trades = 0;
  const stones = (): number => state.character.spiritStones;
  const arts = ensureArts(state);
  const weaponId = arts.weapon?.id;
  if (stones() >= 260 && weaponId !== 'seal_crystal') {
    if (buyGood(state, 'w_seal_crystal').ok) trades += 1;
  } else if (stones() >= 220 && weaponId !== 'sword_cold' && weaponId !== 'seal_crystal') {
    if (buyGood(state, 'w_sword_cold').ok) trades += 1;
  }
  if (stones() >= 130) {
    const pillId = breakthroughStatus(state).ready
      ? 'p_pill_break'
      : rng.next() < 0.6
        ? 'p_pill_qi'
        : rng.next() < 0.5
          ? 'p_pill_spirit'
          : 'p_pill_heal';
    if (buyGood(state, pillId).ok) trades += 1;
  }
  for (const item of sellableItems(state)) {
    if (item.category === 'material' && item.count >= 10) {
      if (sellItem(state, item.key, 1).ok) trades += 1;
      break;
    }
  }
  return trades;
}

export interface SimCombatResult {
  won: boolean;
  ticks: number;
  kills: number;
  /** 胜利时的战利品（灵石 / 修为） */
  reward: CombatReward;
  /** 本场灵兽施展兽技的次数 */
  beastSkills: number;
  /** 本场五行反应次数 */
  reactions: number;
  bossKills: number;
  bossEnrages: number;
}

/** 用真实战斗规则打一场：逼近最近的敌人、按键位依次施放技能、结算敌人攻击 */
export function simulateCombat(state: GameState, kinds: EnemyKind[], rng: Rng): SimCombatResult {
  const c = state.character;
  const combat = createCombatState();
  combat.active = true;
  const bossSpawned = kinds.includes('demonLord') && rng.chance(0.25);
  combat.enemies = spawnEnemies(kinds, state.position, c.realmIndex, rng, { ...difficultySpawnOptions(state.difficulty), boss: bossSpawned });
  const rewardFor = (enemies: Array<{ kind: EnemyKind; elite: boolean }>): CombatReward =>
    combatReward(enemies, state.difficulty);
  const skills = playerSkills(c, state.arts);
  const dt = 0.05;
  const maxTicks = 2400;
  let beastSkills = 0;
  let bossEnrages = 0;
  let reactions = 0;
  let beastSkillTimer = 0;
  for (let ticks = 0; ticks < maxTicks; ticks++) {
    if (allEnemiesDead(combat)) {
      return { won: true, ticks, kills: combat.enemiesDefeated, reward: rewardFor(combat.enemies), beastSkills, reactions, bossKills: bossSpawned ? 1 : 0, bossEnrages };
    }
    const target = nearestEnemy(combat, state.position, 40);
    if (target) {
      const dx = target.x - state.position.x;
      const dy = target.y - state.position.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1.5) {
        const step = Math.min(dist - 1.5, 4.4 * dt);
        state.position.x += (dx / dist) * step;
        state.position.y += (dy / dist) * step;
      }
    }
    const aim = target ? { x: target.x, y: target.y } : { x: state.position.x, y: state.position.y };
    const bonus = weaponAttackBonus(state) + beastAttackTotal(state) + techniqueAttackBonus(state);

    if (c.hp < c.maxHp * 0.45) {
      castSkill(combat, c, skills, 'heal', state.position, aim, rng, bonus);
    }
    if (combat.sword.intent >= 100) {
      castSkill(combat, c, skills, 'swordIntent', state.position, aim, rng, bonus);
    }
    if (target) {
      castSkill(combat, c, skills, 'swordFly', state.position, aim, rng, bonus);
      const spellRes = castSkill(combat, c, skills, 'spell', state.position, aim, rng, bonus);
      if (spellRes.ok) reactions += spellRes.hits.filter((h) => h.reaction).length;
      for (let ci = 0; ci < 2; ci++) {
        if (!ensureCustomSpells(state)[ci]) continue;
        const cres = castSkill(combat, c, skills, ci === 0 ? 'custom1' : 'custom2', state.position, aim, rng, bonus);
        if (cres.ok) reactions += cres.hits.filter((h) => h.reaction).length;
      }
      castSkill(combat, c, skills, 'sword', state.position, aim, rng, bonus);
      castSkill(combat, c, skills, 'talisman', state.position, aim, rng, bonus);
      castBasicAttack(combat, c, aim, rng, bonus);
    }

    // 灵兽兽技：按冷却自动施展，附加眩晕/灼烧/冻结/破甲
    if (state.arts.beast) {
      beastSkillTimer -= dt;
      if (beastSkillTimer <= 0) {
        const skill = beastSkillOf(state.arts.beast);
        const skillTarget = skill ? nearestEnemy(combat, state.position, 7) : null;
        if (skill && skillTarget) {
          beastSkillTimer = skill.cooldown;
          const bBonus = beastAttackTotal(state);
          const res = damageEnemy(combat, skillTarget, (bBonus + c.realmIndex * 3) * skill.damageMult, rng, {
            element: beastElement(state.arts.beast.kind),
          });
          applyBeastSkillEffect(skillTarget, skill);
          beastSkills += 1;
          if (res.reaction) reactions += 1;
        } else {
          beastSkillTimer = 0.5;
        }
      }
    }

    const tick = tickCombat(combat, state.position, c, dt, rng);
    bossEnrages += tick.enrages.length;
    if (tick.damageToPlayer > 0) {
      let dmg = tick.damageToPlayer;
      if (itemCount(state, 'tali_guard') > 0 && consumeTalisman(state, 'tali_guard')) {
        dmg = Math.max(1, Math.round(dmg * 0.85));
      }
      c.hp = Math.max(1, c.hp - dmg);
      if (c.hp <= 1) return { won: false, ticks, kills: combat.enemiesDefeated, reward: { stones: 0, cultivation: 0 }, beastSkills, reactions, bossKills: 0, bossEnrages };
    }
    if (allEnemiesDead(combat)) {
      return { won: true, ticks, kills: combat.enemiesDefeated, reward: rewardFor(combat.enemies), beastSkills, reactions, bossKills: bossSpawned ? 1 : 0, bossEnrages };
    }
  }
  const won = allEnemiesDead(combat);
  return {
    won,
    ticks: maxTicks,
    kills: combat.enemiesDefeated,
    reward: won ? rewardFor(combat.enemies) : { stones: 0, cultivation: 0 },
    beastSkills,
    reactions,
    bossKills: won && bossSpawned ? 1 : 0,
    bossEnrages,
  };
}

function summarize(lives: LifeResult[], meta: MetaState, ctx: {
  games: number;
  seed: number;
  yearsPerStep: number;
  maxSteps: number;
  difficulty: DifficultyId;
  elapsedMs: number;
  aiCalls: number;
  promptChars: number;
  completionChars: number;
}): SimulationSummary {
  const realms: RealmBucket[] = REALMS.map((r, i) => ({
    realmIndex: i,
    realm: r.name,
    count: lives.filter((l) => l.realmIndex === i).length,
    ratio: 0,
  }));
  for (const b of realms) b.ratio = lives.length > 0 ? b.count / lives.length : 0;
  const causes: Record<string, number> = {};
  for (const l of lives) causes[l.cause] = (causes[l.cause] ?? 0) + 1;
  const totals = {
    encounters: 0,
    combats: 0,
    wins: 0,
    breakthroughs: 0,
    tribulations: 0,
    tribulationsPassed: 0,
    tribulationGuards: 0,
    discoveries: 0,
    regionChains: 0,
    gathers: 0,
    crafted: 0,
    trades: 0,
    teleports: 0,
    sectQuests: 0,
    tournaments: 0,
    tournamentWins: 0,
    techniquesLearned: 0,
    beastSkills: 0,
    reactions: 0,
    goldenUses: 0,
    seclusions: 0, customCreated: 0, bossKills: 0, bossEnrages: 0, caveUpgrades: 0, caveHarvests: 0, bossDrops: 0, territoryWins: 0, territoryStones: 0, territoryRaids: 0, territoryRepels: 0, territoryLost: 0, sectSwitches: 0, sectChallenges: 0, sectChallengeWins: 0, sectGifts: 0, shopBuys: 0,
    devilBacklash: 0,
    losses: 0,
    legacyPoints: 0,
  };
  for (const l of lives) {
    totals.encounters += l.encounters;
    totals.combats += l.combats;
    totals.wins += l.wins;
    totals.losses += l.losses;
    totals.breakthroughs += l.breakthroughs;
    totals.tribulations += l.tribulations;
    totals.tribulationsPassed += l.tribulationsPassed;
    totals.tribulationGuards += l.tribulationGuards;
    totals.discoveries += l.discoveries;
    totals.regionChains += l.regionChains;
    totals.gathers += l.gathers;
    totals.crafted += l.crafted;
    totals.trades += l.trades;
    totals.teleports += l.teleports;
    totals.sectQuests += l.sectQuests;
    totals.tournaments += l.tournaments;
    totals.tournamentWins += l.tournamentWins;
    totals.techniquesLearned += l.techniquesLearned;
    totals.beastSkills += l.beastSkills;
    totals.reactions += l.reactions;
    totals.goldenUses += l.goldenUses;
    totals.seclusions += l.seclusions;
    totals.customCreated += l.customCreated;
    totals.bossKills += l.bossKills;
    totals.bossEnrages += l.bossEnrages;
    totals.caveUpgrades += l.caveUpgrades;
    totals.caveHarvests += l.caveHarvests;
    totals.bossDrops += l.bossDrops;
    totals.territoryWins += l.territoryWins;
    totals.territoryStones += l.territoryStones;
    totals.territoryRaids += l.territoryRaids;
    totals.territoryRepels += l.territoryRepels;
    totals.territoryLost += l.territoryLost;
    totals.sectSwitches += l.sectSwitches;
    totals.sectChallenges += l.sectChallenges;
    totals.sectChallengeWins += l.sectChallengeWins;
    totals.sectGifts += l.sectGifts;
    totals.shopBuys += l.shopBuys;
    totals.devilBacklash += l.devilBacklash;
    totals.legacyPoints += l.legacy;
  }
  const avg = (arr: number[]): number =>
    arr.length === 0 ? 0 : Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 100) / 100;
  const codex = codexProgress(meta);
  const base = {
    version: SIM_VERSION,
    games: ctx.games,
    seed: ctx.seed,
    yearsPerStep: ctx.yearsPerStep,
    maxSteps: ctx.maxSteps,
    difficulty: ctx.difficulty,
    difficultyName: difficultyLabel(ctx.difficulty),
    aiCalls: ctx.aiCalls,
    promptChars: ctx.promptChars,
    completionChars: ctx.completionChars,
    approxTokens: Math.ceil((ctx.promptChars + ctx.completionChars) / 4),
    ended: lives.filter((l) => l.ended).length,
    causes,
    realms,
    avgRealm: avg(lives.map((l) => l.realmIndex)),
    minRealm: lives.length ? Math.min(...lives.map((l) => l.realmIndex)) : 0,
    maxRealm: lives.length ? Math.max(...lives.map((l) => l.realmIndex)) : 0,
    avgAge: avg(lives.map((l) => l.age)),
    avgSteps: avg(lives.map((l) => l.steps)),
    totals,
    codexFound: codex.found,
    codexTotal: codex.total,
    lives,
  };
  const hash = String(hashString(JSON.stringify({
    version: base.version,
    games: base.games,
    seed: base.seed,
    yearsPerStep: base.yearsPerStep,
    maxSteps: base.maxSteps,
    difficulty: base.difficulty,
    aiCalls: base.aiCalls,
    ended: base.ended,
    causes: base.causes,
    realms: base.realms.map((r) => ({ i: r.realmIndex, c: r.count })),
    totals: base.totals,
    codexFound: base.codexFound,
    lives: lives.map((l) => [
      l.index, l.ended, l.cause, l.realmIndex, l.age, l.steps, l.encounters, l.combats, l.wins, l.losses,
      l.breakthroughs, l.tribulations, l.tribulationsPassed, l.tribulationGuards, l.discoveries, l.regionChains, l.gathers, l.crafted, l.trades,
      l.teleports, l.sectId, l.sectQuests, l.tournaments, l.tournamentWins, l.techniquesLearned, l.beastSkills, l.reactions, l.goldenUses, l.seclusions, l.devilBacklash, l.customCreated, l.bossKills, l.bossEnrages, l.caveUpgrades, l.caveHarvests, l.bossDrops, l.territoryWins, l.territoryStones, l.territoryRaids, l.territoryRepels, l.territoryLost, l.sectSwitches, l.sectChallenges, l.sectChallengeWins, l.sectGifts, l.shopBuys, l.legacy,
    ]),
  })));
  return {
    ...base,
    elapsedMs: ctx.elapsedMs,
    msPerAiCall: ctx.aiCalls > 0 ? Math.round((ctx.elapsedMs / ctx.aiCalls) * 1000) / 1000 : 0,
    msPerLife: ctx.games > 0 ? Math.round((ctx.elapsedMs / ctx.games) * 100) / 100 : 0,
    hash,
  };
}

/** 功法强度评分（用于自动抉择修习与替换） */
function techniqueScore(def: TechniqueDef): number {
  switch (def.effect.kind) {
    case 'attack':
      return def.effect.value * 8;
    case 'hpMax':
      return def.effect.value * 100;
    case 'mpMax':
      return def.effect.value * 80;
    case 'cultivation':
      return def.effect.value * 100;
    case 'gather':
      return def.effect.value * 20;
  }
}

/** 在藏经阁用宗门贡献修习功法：先补满运转位，再修习更强功法并替换最弱一门 */
function tryTechniques(state: GameState): number {
  let learned = 0;
  const tech = state.techniques;
  if (!tech) return 0;
  // 1) 已学未运转的功法按强度补满运转位
  const unEquipped = tech.learned
    .filter((id) => !tech.equipped.includes(id))
    .sort((a, b) => {
      const da = techniqueDef(a);
      const db = techniqueDef(b);
      return (db ? techniqueScore(db) : 0) - (da ? techniqueScore(da) : 0);
    });
  for (const id of unEquipped) {
    if (tech.equipped.length >= MAX_ACTIVE_TECHNIQUES) break;
    equipTechnique(state, id);
  }
  // 2) 尝试修习更强的功法
  for (let guard = 0; guard < 2; guard++) {
    const candidates = availableTechniques(state)
      .filter((d) => !tech.learned.includes(d.id) && canLearnTechnique(state, d.id).ok)
      .sort((a, b) => techniqueScore(b) - techniqueScore(a));
    const target = candidates[0];
    if (!target) break;
    const equippedDefs = tech.equipped
      .map((id) => techniqueDef(id))
      .filter((d): d is TechniqueDef => !!d)
      .sort((a, b) => techniqueScore(a) - techniqueScore(b));
    const lowest = equippedDefs[0];
    if (tech.equipped.length >= MAX_ACTIVE_TECHNIQUES && lowest && techniqueScore(target) <= techniqueScore(lowest)) {
      break;
    }
    const res = learnTechnique(state, target.id);
    if (!res.ok) break;
    learned += 1;
    if (!tech.equipped.includes(target.id)) {
      if (lowest) unequipTechnique(state, lowest.id);
      equipTechnique(state, target.id);
    }
  }
  return learned;
}

export async function simulate(opts: SimulateOptions = {}): Promise<SimulationRun> {
  const startedAt = Date.now();
  const games = Math.max(1, Math.floor(opts.games ?? 50));
  const seed = (opts.seed ?? 20261231) >>> 0;
  const maxSteps = Math.max(10, Math.floor(opts.maxSteps ?? 2500));
  const yearsPerStep = Math.max(1, Math.floor(opts.yearsPerStep ?? 3));
  const difficulty = normalizeDifficulty(opts.difficulty ?? DEFAULT_DIFFICULTY);
  const scripted = opts.provider ? null : new ScriptedAiProvider();
  const provider: AiProvider = opts.provider ?? scripted!;
  const runtime = new AiRuntime({
    // 离线模拟不依赖真实密钥；注入自定义 provider 后不会发起网络请求
    config: { ...DEFAULT_AI_CONFIG, provider: 'mock' },
    provider,
    cacheTtlMs: 0,
    retryDelayMs: 0,
  });

  const meta = defaultMeta();
  const lives: LifeResult[] = [];

  for (let g = 0; g < games; g++) {
    const lifeRng = createRng((seed + g * 101) >>> 0);
    const draft = rollCharacter((seed + g * 7919) >>> 0);
    draft.name = `模拟道友${g + 1}`;
    const { state, world } = createNewGame(draft, (seed + g * 104729) >>> 0, difficulty);
    if (meta.pastLives.length > 0) applyLegacyToState(state, meta);
    // 按五行灵根拜入对应宗门
    joinSect(state, sectForElement(state.character.element).id);

    const callsBefore = runtime.calls;
    let encounters = 0;
    let combats = 0;
    let wins = 0;
    let breakthroughs = 0;
    let tribulations = 0;
    let tribulationsPassed = 0;
    let tribulationGuards = 0;
    let discoveries = 0;
    let regionChains = 0;
    let gathers = 0;
    let crafted = 0;
    let trades = 0;
    let teleports = 0;
    let sectQuests = 0;
    let tournaments = 0;
    let tournamentWins = 0;
    let techniquesLearned = 0;
    let beastSkills = 0;
    let reactions = 0;
    let goldenUses = 0;
  let customCreated = 0;
  let bossKills = 0;
  let caveUpgrades = 0;
  let caveHarvests = 0;
  let bossDrops = 0;
  let territoryWins = 0;
  let territoryStones = 0;
  let territoryRaids = 0;
  let territoryRepels = 0;
  let territoryLost = 0;
  let sectSwitches = 0;
  let sectChallenges = 0;
  let sectChallengeWins = 0;
  let sectGifts = 0;
  let shopBuys = 0;
  let bossEnrages = 0;
    let seclusions = 0;
    let devilBacklash = 0;
    let losses = 0;
    let steps = 0;
    let ended = false;
    let cause = '步数上限';
    const visited = new Set<string>();

    for (let step = 0; step < maxSteps; step++) {
      steps = step + 1;
      const st = state;
      st.playTimeMs += AGE_MS_PER_YEAR * yearsPerStep * 0.5;
      st.turn += 1;

      // 选一个地标作为当前停留点（按固定顺序轮转，确保种类多样）
      const poi = world.pois[(g + step) % world.pois.length];
      st.position = { x: poi.x + 0.5, y: poi.y + 0.5 };
      const scene = sceneFor(st, world, poi);

      if (!st.discoveredPoiIds.includes(poi.id)) {
        st.discoveredPoiIds.push(poi.id);
        discoveries += 1;
        recordCodexEntry(meta, `poi:${poi.kind}`);
        addJournal(st, '发现地标', `你来到${poi.name}（${POI_DEFS[poi.kind].label}）。`, 'explore');
      }
      if (!visited.has(poi.id)) {
        visited.add(poi.id);
        st.visitedPoiIds.push(poi.id);
      }
      const chainRes = notePoiVisit(st, poi.kind);
      if (chainRes) regionChains += 1;

      // 1) 采集
      if (poi.kind === 'herb' || poi.kind === 'vein' || poi.kind === 'den') {
        const gr = gatherAtPoi(st, poi, lifeRng);
        if (gr && gr.items.length > 0) relieveDemon(st, 1);
        if (gr && gr.items.length > 0) {
          gathers += 1;
          recordInventoryCodex(st, meta);
        }
      }

      // 2) 社交：非敌对地标首次到访时与 NPC 对话
      if (!POI_DEFS[poi.kind].hostile && step % 3 === 0) {
        const intro = await generatePoiIntro(runtime, st, scene, poi.name, POI_DEFS[poi.kind].label);
        const npc = await generateNpc(runtime, st, scene, POI_DEFS[poi.kind].role);
        const reply = await generateDialogue(runtime, st, scene, npc, [], '请教此地风物。');
        addMemory(st, reply.memory);
        addJournal(st, `${intro.title} · ${npc.name}`, reply.reply, 'explore');
      }

      // 3) 遭遇与因果（AI 只提案，效果由规则层白名单结算）
      if (step % 2 === 0) {
        const enc = await generateEncounter(runtime, st, scene, '自由探索');
        const choice = enc.choices[step % enc.choices.length];
        const outcome = await generateOutcome(runtime, st, scene, enc, choice);
        applyEffects(st, outcome.effects);
        addMemory(st, outcome.memory);
        addJournal(st, enc.title, outcome.outcome, 'event');
        encounters += 1;
      }

      // 4) 战斗：敌对地标（每 4 步一次）或固定周期遇敌
      if (POI_DEFS[poi.kind].hostile && step % 4 === 0) {
        const kinds = enemyKindsForPoi(poi.kind, lifeRng, st.character.realmIndex);
        await generateCombatIntro(runtime, st, scene, ENEMY_NAMES[kinds[0]] ?? '妖物');
        const res = simulateCombat(st, kinds, lifeRng);
        bossKills += res.bossKills;
        bossEnrages += res.bossEnrages;
        if (res.won && res.bossKills > 0) {
          const br = bossReward(st, res.bossEnrages > 0, 'demonLord');
          for (const it of br.items) {
            addItem(st, it.id as never, it.count);
            bossDrops += it.count;
          }
        }
        combats += 1;
        beastSkills += res.beastSkills;
        reactions += res.reactions;
        if (res.won) {
          wins += 1;
          // 战利品：与游戏内 finishCombat 一致（敌人种类 × 精英 × 难度）
          st.character.spiritStones += res.reward.stones;
          st.character.cultivation += res.reward.cultivation;
          for (const k of kinds) {
            recordCodexEntry(meta, `enemy:${k}`);
            if (k === 'wolf' || k === 'tiger' || k === 'serpent') {
              recordCodexEntry(meta, `beast:${k}`);
              recordBeastCandidate(st, k);
            }
          }
          for (const drop of beastDrops(kinds, lifeRng)) {
            st.inventory[drop.id] = (st.inventory[drop.id] ?? 0) + drop.count;
            recordInventoryCodex(st, meta);
          }
          tryTame(st, meta, lifeRng);
        } else {
          losses += 1;
        }
        addJournal(st, `遭遇 ${kinds.map((k) => ENEMY_NAMES[k]).join('、')}`, res.won ? '战斗胜利' : '力战不敌，重伤退走', 'combat');
        // 战后调息
        st.character.hp = Math.min(st.character.maxHp, st.character.hp + Math.round(st.character.maxHp * 0.25));
        st.character.mp = Math.min(st.character.maxMp, st.character.mp + Math.round(st.character.maxMp * 0.25));
      }

      // 5) 百艺：炼丹 / 炼器 / 阵法 / 符箓
      crafted += tryAlchemy(st, meta, lifeRng);
      crafted += tryArts(st, meta);

      // 5b) 坊市：停留坊市时买卖法宝、丹药与多余灵材
      if (poi.kind === 'market') {
        const before = st.character.spiritStones;
        const t = tryMarket(st, lifeRng);
        if (t > 0) {
          trades += t;
          recordInventoryCodex(st, meta);
          addJournal(
            st,
            '坊市交易',
            `在${poi.name}买卖 ${t} 笔，灵石 ${before} → ${st.character.spiritStones}。`,
            'event',
          );
        }
      }

      // 5c) 宗门：每 4 步完成一项可接的宗门任务；每逢特定步数参加宗门大比
      if (step % 4 === 0) {
        for (const q of SECT_QUESTS) {
          if (!sectQuestCheck(st, q.id).ok) continue;
          const res = takeSectQuest(st, q.id);
          if (res.ok) {
            sectQuests += 1;
            recordInventoryCodex(st, meta);
            addJournal(st, '宗门任务', res.msg, 'event');
          }
          break;
        }
      }
      if (step > 0 && step % 40 === 0) {
        const before = st.character.spiritStones;
        const res = holdTournament(st);
        if (res.rounds > 0) {
          tournaments += 1;
          if (res.wins === TOURNAMENT_ROUNDS) tournamentWins += 1;
          if (res.wins > 0) {
            addJournal(
              st,
              '宗门大比',
              `${res.msg}（灵石 ${before} → ${st.character.spiritStones}）`,
              'event',
            );
          }
        }
      }

      // 5d) 藏经阁：每 3 步以宗门贡献修习功法，运转位未满自动运转，满了则换下最弱一门
      if (step % 3 === 0) {
        const learnedNow = tryTechniques(st);
        if (learnedNow > 0) {
          techniquesLearned += learnedNow;
          addJournal(st, '藏经阁', `研习功法 ${learnedNow} 门，当前运转：${(st.techniques?.equipped ?? []).length} 门。`, 'event');
        }
      }

      // 5f) 金手指：按自身路线主动使用（请教/签到/催熟/种植收获/领任务/藏锋切换）
      goldenUses += tryGolden(st);
      if (step % 10 === 0) { const cr = tryCave(st, lifeRng); caveUpgrades += cr.upgrades; caveHarvests += cr.harvests; }
      if (step % 15 === 0) { const tr = tryTerritory(st); territoryWins += tr.wins; territoryStones += tr.stones; territoryRaids += tr.raids; territoryRepels += tr.repels; territoryLost += tr.lost; }
      if (step % 25 === 0) { const dp = tryDiplomacy(st, lifeRng); sectSwitches += dp.switches; sectChallenges += dp.challenges; sectChallengeWins += dp.wins; sectGifts += dp.gifts; }
      customCreated += tryCreateCustom(st, lifeRng);

      // 5g) 修炼闭关：每 12 步选一档闭关（快进岁月、涨修为、淬灵根体质、积心魔）
      {
        const sc = trySeclusion(st, lifeRng, step);
        seclusions += sc.seclusions;
        devilBacklash += sc.backlash;
      }

      // 5e) 传送阵：停留于传送阵时，若另有已激活传送阵且灵石足够，则付路费传送
      if (poi.kind === 'teleport' && step % 5 === 0) {
        const target = teleportPois(world).find(
          (p) => p.id !== poi.id && isTeleportActivated(st, p.id),
        );
        if (target) {
          const res = teleportTo(st, world, poi.id, target.id);
          if (res.ok) teleports += 1;
        }
      }

      // 6) 破境与天劫
      const bt = breakthroughStatus(st);
      if (bt.ready) {
        if (!bt.needsTribulation) {
          const next = forceBreakthrough(st);
          if (next) {
            st.character.cultivation = Math.max(0, st.character.cultivation - bt.need);
            breakthroughs += 1;
          }
        } else {
          const guardAvail = guardianOptions(st).filter((o) => o.id !== 'guard_none' && o.available);
          if (guardAvail.length && lifeRng.chance(0.7)) {
            const pick = guardAvail.sort((a, b) => b.reduce - a.reduce)[0];
            if (chooseGuardian(st, pick.id).ok) tribulationGuards += 1;
          }
          const guardianReduce = pendingGuardianReduce(st);
          clearPendingGuardian(st);
          const trib = createTribulation(st);
          tribulations += 1;
          let guard = 0;
          while (!trib.finished && guard++ < 64) {
            const action = trib.mp >= TRIBULATION_GUARD_MP ? 'guard' : 'resist';
            takeTribulationWave(st, trib, action, {
              talentReduce: (hasTalent(meta, 'talent_tribulation') ? 0.2 : 0) + (typeof st.flags.legacyTribulationReduce === 'number' ? st.flags.legacyTribulationReduce : 0),
              guardianReduce,
            });
          }
          if (trib.finished && trib.success) {
            const before = st.character.realmIndex;
            completeTribulation(st, trib);
            if (st.character.realmIndex > before) {
              breakthroughs += 1;
              tribulationsPassed += 1;
            }
          }
        }
      }

      // 7) 寿元推进
      const ageEnded = advanceAge(st, AGE_MS_PER_YEAR * yearsPerStep);

      if (st.character.realmIndex >= REALMS.length - 1) {
        ended = true;
        cause = '登临绝巅，飞升而去';
        break;
      }
      if (ageEnded || st.character.age >= lifespanFor(st.character.realmIndex)) {
        ended = true;
        cause = '寿元耗尽，坐化归道';
        break;
      }
    }

    // 一世结算：图鉴同步 → 前世记录 → 自动领悟传承天赋
    syncCodexFromState(meta, state);
    recordInventoryCodex(state, meta);
    for (let r = 0; r <= state.character.realmIndex; r++) recordCodexEntry(meta, `realm:${r}`);
    const life = recordPastLife(state, meta, cause);
    for (const t of LEGACY_TALENTS) {
      if (canUnlockTalent(meta, t.id)) unlockTalent(meta, t.id);
    }
    for (const item of REINCARNATION_SHOP) {
      while (canBuyShopItem(meta, item.id) && lifeRng.chance(0.5)) {
        if (buyShopItem(meta, item.id).ok) shopBuys += 1;
        else break;
      }
    }

    const callsAfter = runtime.calls;
    lives.push({
      index: g + 1,
      name: state.character.name,
      ended,
      cause,
      realmIndex: state.character.realmIndex,
      realm: realmName(state.character.realmIndex),
      age: state.character.age,
      steps,
      encounters,
      combats,
      wins,
      breakthroughs,
      tribulations,
      tribulationsPassed,
      tribulationGuards,
      discoveries,
      regionChains,
      gathers,
      crafted,
      trades,
      teleports,
      sectId: state.sect?.id ?? null,
      sectQuests,
      tournaments,
      tournamentWins,
      techniquesLearned,
      beastSkills,
      reactions,
      goldenUses,
      seclusions,
      customCreated, bossKills, bossEnrages, caveUpgrades, caveHarvests, bossDrops, territoryWins, territoryStones, territoryRaids, territoryRepels, territoryLost, sectSwitches, sectChallenges, sectChallengeWins, sectGifts, shopBuys, devilBacklash,
      losses,
      legacy: life.legacy,
      aiCalls: callsAfter - callsBefore,
    });
  }

  const stats = scripted
    ? scripted.getStats()
    : { calls: runtime.calls, promptChars: 0, completionChars: 0 };
  const summary = summarize(lives, meta, {
    games,
    seed,
    yearsPerStep,
    maxSteps,
    difficulty,
    elapsedMs: Date.now() - startedAt,
    aiCalls: stats.calls,
    promptChars: stats.promptChars,
    completionChars: stats.completionChars,
  });
  return { summary, records: scripted ? scripted.records : [], meta };
}
