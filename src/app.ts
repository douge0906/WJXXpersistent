// 万劫问仙 · 应用总控：标题 → 捏脸创角 → 开放式 2.5D 世界探索 + 即时动作战斗 + AI 实时生成（无兜底）
import { getAiRuntime } from './ai';
import {
  generateBeastLegend,
  generateCombatIntro,
  generateDialogue,
  generateEncounter,
  generateNpc,
  generateOutcome,
  generatePoiIntro,
} from './ai/director';
import type { SceneContext } from './ai/prompts';
import type { EncounterChoice, EncounterDef, EncounterOutcome, NpcDef } from './ai/schemas';
import { AiError } from './ai/types';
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
  type CombatState,
  type EnemyKind,
  type EnemyState,
  type SkillDef,
  type SkillId,
} from './core/combat';
import {
  difficultyLabel,
  difficultySpawnOptions,
  normalizeDifficulty,
} from './core/difficulty';
import {
  addJournal,
  addMemory,
  advanceAge,
  applyEffects,
  createNewGame,
  hourOfDay,
  timeOfDayLabel,
  tryBreakthrough,
} from './core/game';
import { generateWorld, encodeExplored, decodeExplored } from './world/world';
import { ensureTechniques, syncTechniqueStats, techniqueAttackBonus } from './core/techniques';
import { createRng, hashString } from './core/rng';
import {
  deleteSaveSlot,
  findFreeSlot,
  getActiveSlot,
  latestSlot,
  listSaveSlots,
  loadGameFromSlot,
  loadMeta,
  saveGame,
  saveMeta,
  setActiveSlot,
  type SaveSlotSummary,
} from './core/save';
import { breakthroughStatus } from './core/breakthrough';
import { codexIdForInventoryKey, recordCodexEntry, syncCodexFromState } from './core/codex';
import { applyLegacyToState, hasTalent, isLifeEnded, recordPastLife } from './core/reincarnation';
import { loadSettings } from './core/settings';
import type { GameState, MetaState } from './core/types';
import {
  TALI_FIRE_BONUS,
  beastDrops,
  consumeTalisman,
  ensureArts,
  escapeDistanceFactor,
  gatherAtPoi,
  recordBeastCandidate,
  talismanCount,
  weaponAttackBonus,
  addItem,
  inventoryLabel,
  type ItemId,
} from './core/arts';
import { BEAST_DEFS, applyBeastSkillEffect, beastAttackTotal, beastElement, beastSkillOf } from './core/beasts';
import { createCreatureModel } from './render/models';
import { createEnemyModel } from './render/models';
import { WorldRender, type ActorHandle, type RenderDebug } from './render/world-render';
import { createCreateScreen } from './ui/create';
import { applyFontScale, clear, el } from './ui/dom';
import {
  buildDialogueModal,
  buildEncounterModal,
  buildErrorModal,
  buildLoadingModal,
  buildOutcomeModal,
  buildStoryModal,
  type DialogueModalHandle,
} from './ui/encounter';
import { createArtsModal } from './ui/arts';
import { createBreakthroughModal } from './ui/breakthrough';
import { createCodexModal } from './ui/codex';
import { createGuideModal, guideSeen } from './ui/guide';
import { createHud, type Hud } from './ui/hud';
import { createMapModal } from './ui/map';
import { createMarketModal } from './ui/market';
import { createSectModal } from './ui/sect';
import { territoryRaidCheck, sectChallenge } from './core/sect';
import { notePoiVisit } from './core/regionEvents';
import { createTeleportModal } from './ui/teleport';
import { createGoldenModal } from './ui/golden';
import { createCaveModal, type CaveModalHandle } from './ui/cave';
import { createSeclusionModal } from './ui/seclusion';
import {
  GOLDEN_FINGERS,
  pigDamageMult,
  recordSystemGather,
  recordSystemVisit,
} from './core/golden';
import { ensureCave } from './core/cave';
import { ensureCustomSpells } from './core/customSpells';
import { BOSS_DROP_NAMES, bossName, bossReward, rollBoss } from './core/boss';
import { demonBlocksBreakthrough, ensureCultivation, innerDemonOf, relieveDemon, seclude } from './core/cultivation';
import { goldenFingerDef } from './core/constants';
import { createDeathModal, createReincarnationModal } from './ui/reincarnation';
import { createLogModal, createSettingsModal } from './ui/settings';
import { createAssetsModal } from './ui/assets';
import { playSfx, unlockAudio } from './ui/sfx';
import { ToastLayer } from './ui/toast';
import { createTitleScreen } from './ui/title';
import { POI_DEFS, biomeAt, biomeName, isWalkable, type Poi, type World } from './world/world';

declare global {
  interface Window {
    __wjxxDebug?: {
      version: string;
      getState(): GameState | null;
      getRender(): RenderDebug | null;
      getCombat(): CombatState;
      getModal(): string | null;
      getLocks(): { modalOpen: boolean; actionLock: boolean; combatActive: boolean };
      getAiConfigured(): boolean;
      getWorldPois(): Array<{ id: string; name: string; kind: string; x: number; y: number }>;
      forceEncounter(trigger?: string): Promise<void>;
      forcePoi(id: string): Promise<void>;
      forceCombat(kinds?: EnemyKind[]): void;
      spawnBoss(): void;
      raidTerritory(): string;
      challengeSect(): string;
      teleportToPoi(id: string): boolean;
      openArts(): boolean;
      openMarket(): boolean;
      openSect(): boolean;
      openTeleport(poiId: string): boolean;
      openBreakthrough(): boolean;
      openGolden(): boolean;
      setGoldenFinger(id: string): boolean;
      openSeclusion(): boolean;
      openCave(): boolean;
      setCaveLevel(level: number): boolean;
      setInnerDemon(n: number): boolean;
      openCodex(): boolean;
      openReincarnation(): boolean;
      gatherNearby(): boolean;
      grantItem(id: string, count?: number): boolean;
      getFxCount(): number;
      spawnFx(kind: string, x: number, y: number, target?: { x: number; y: number }): boolean;
      setWeather(kind: string): boolean;
      punchCamera(power?: number): boolean;
      getMeta(): MetaState;
      getSlots(): SaveSlotSummary[];
      setCultivation(value: number): boolean;
      setRealm(realmIndex: number): boolean;
      setAge(years: number): boolean;
      setHour(hour: number): boolean;
      setDifficulty(id: string): boolean;
      forceDeath(cause?: string): boolean;
    };
  }
}

export interface GameApp {
  destroy(): void;
}

const ENEMY_ICONS: Partial<Record<EnemyKind, string>> = {
  wolf: 'beast_wolf',
  tiger: 'beast_tiger',
  ghost: 'rune_talisman',
  puppet: 'rune_array',
  demonLord: 'icon_sword',
};
const enemyBeastIcon = (kind: EnemyKind): string | null => ENEMY_ICONS[kind] ?? null;

const ENCOUNTER_MIN_DIST = 18;
const ENCOUNTER_EXTRA_DIST = 12;
const ENCOUNTER_COOLDOWN_MS = 6000;
const SAVE_INTERVAL_MS = 20000;
const HUD_INTERVAL_MS = 100;
const EXPLORE_RADIUS = 7;
const DISCOVER_RADIUS = 6;
const ESCAPE_DISTANCE = 22;
const ESCAPE_HOLD_SEC = 3;

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

export function createGameApp(root: HTMLElement): GameApp {
  const runtime = getAiRuntime();
  const appRoot = el('div', { className: 'app-root', attrs: { id: 'app-root' } });
  root.appendChild(appRoot);
  const modalLayer = el('div', { className: 'modal-layer', attrs: { id: 'modal-layer' } });
  appRoot.appendChild(modalLayer);
  const toast = new ToastLayer(appRoot);

  // ---------- 运行时状态 ----------
  let state: GameState | null = null;
  let world: World | null = null;
  let worldRender: WorldRender | null = null;
  let worldScreen: HTMLDivElement | null = null;
  let hud: Hud | null = null;
  let titleEl: HTMLDivElement | null = null;
  let createHandle: { root: HTMLDivElement; destroy(): void } | null = null;
  let settingsWrap: HTMLDivElement | null = null;
  let logsWrap: HTMLDivElement | null = null;
  let assetsWrap: HTMLDivElement | null = null;
  let codexWrap: HTMLDivElement | null = null;
  let reincarnationWrap: HTMLDivElement | null = null;
  let breakthroughWrap: HTMLDivElement | null = null;
  let guideWrap: HTMLDivElement | null = null;
  let pendingCreateSlot: number | null = null;
  let pendingEncounterAfterGuide = false;
  let deathPending = false;
  let combat: CombatState = createCombatState();
  let skills: SkillDef[] = [];
  let beastActor: ActorHandle | null = null;
  let beastAttackTimer = 0;
  let beastSkillTimer = 0;
  let artsWrap: HTMLDivElement | null = null;
  let marketWrap: HTMLDivElement | null = null;
  let sectWrap: HTMLDivElement | null = null;
  let teleportWrap: HTMLDivElement | null = null;
  let goldenWrap: HTMLDivElement | null = null;
  let seclusionWrap: HTMLDivElement | null = null;
  let caveWrap: HTMLDivElement | null = null;
  let rng = createRng(((Date.now() ^ 0x51ed270b) >>> 0) || 1);
  const actorMap = new Map<string, { handle: ActorHandle; lastX: number; lastY: number }>();
  const enemyBars = new Map<string, { wrap: HTMLDivElement; fill: HTMLDivElement }>();
  let enemyBarLayer: HTMLDivElement | null = null;
  let modalOpen = false;
  let actionLock = false;
  let combatEnding = false;
  let rafId = 0;
  let lastFrameTime = 0;
  let lastHudAt = 0;
  let lastExploreAt = 0;
  let lastWeatherAt = 0;
  let lastSaveAt = 0;
  let lastEncounterAt = 0;
  let lastPosX = 0;
  let lastPosY = 0;
  let distanceWalked = 0;
  let nextEncounterAt = ENCOUNTER_MIN_DIST + 4;
  let escapeTimer = 0;
  let destroyed = false;

  // ---------- 通用工具 ----------
  const currentScene = (): SceneContext => {
    const st = state!;
    const w = world!;
    const px = Math.max(0, Math.min(w.width - 1, Math.floor(st.position.x)));
    const py = Math.max(0, Math.min(w.height - 1, Math.floor(st.position.y)));
    const poi = worldRender?.nearestPoi(2.5) ?? null;
    const biome = biomeAt(w, px, py);
    return {
      locationName: poi ? poi.name : biomeName(biome),
      biomeName: biomeName(biome),
      poiKind: poi ? POI_DEFS[poi.kind].label : undefined,
      x: px,
      y: py,
      timeOfDay: timeOfDayLabel(hourOfDay(st)),
    };
  };

  const showLoading = (text: string): void => {
    modalOpen = true;
    worldRender?.setInputEnabled(false);
    clear(modalLayer);
    modalLayer.appendChild(buildLoadingModal(text));
  };

  const closeModal = (): void => {
    clear(modalLayer);
    modalOpen = false;
    worldRender?.setInputEnabled(true);
  };

  /** 同步图鉴（跨轮回元数据），返回新收录条目 id */
  const syncMeta = (st: GameState): string[] => {
    const meta = loadMeta();
    const newly = syncCodexFromState(meta, st);
    saveMeta(meta);
    return newly;
  };

  /** 存档前同步已探索掩码与图鉴 */
  const saveCurrent = (st: GameState): boolean => {
    // 已坐化的一世不再写回存档（避免死亡弹窗期间自动存档重建已移除的存档卷）
    if (st.flags.lifeEnded) return false;
    if (world && world.seed === st.world.seed) st.exploredMask = encodeExplored(world);
    const ok = saveGame(st);
    syncMeta(st);
    return ok;
  };

  /** 一世终了：结算前世、发放传承点、移除已结束的存档卷 */
  const triggerDeath = (cause: string): void => {
    if (!state || deathPending) return;
    deathPending = true;
    modalOpen = true;
    worldRender?.setInputEnabled(false);
    playSfx('death');
    const st = state;
    const meta = loadMeta();
    syncCodexFromState(meta, st);
    meta.bestRealm = Math.max(meta.bestRealm ?? 0, st.character.realmIndex);
    const life = recordPastLife(st, meta, cause);
    addJournal(
      st,
      '一世终了',
      `「${st.character.name}」于 ${st.character.age} 岁坐化（${cause}），结算传承点 +${life.legacy}。`,
      'system',
    );
    st.flags.lifeEnded = true;
    const slot = getActiveSlot();
    deleteSaveSlot(slot);

    let handle: { root: HTMLDivElement; destroy(): void } | null = null;
    handle = createDeathModal({
      life,
      meta,
      onReincarnate: () => {
        handle?.destroy();
        deathPending = false;
        clearScreens();
        pendingCreateSlot = slot;
        showCreate();
      },
      onTitle: () => {
        handle?.destroy();
        deathPending = false;
        showTitle();
      },
    });
    clear(modalLayer);
    modalLayer.appendChild(handle.root);
  };

  /** 破境 / 天劫弹窗（仅游戏内） */
  const openBreakthrough = (): void => {
    if (!state || modalOpen || combat.active || breakthroughWrap) return;
    modalOpen = true;
    worldRender?.setInputEnabled(false);
    clear(modalLayer);
    const meta = loadMeta();
    let handle: { root: HTMLDivElement; destroy(): void } | null = null;
    handle = createBreakthroughModal({
      state,
      talentReduce: (hasTalent(meta, 'talent_tribulation') ? 0.2 : 0) + (typeof state.flags.legacyTribulationReduce === 'number' ? state.flags.legacyTribulationReduce : 0),
      onChanged: (message, kind) => {
        if (!state) return;
        saveCurrent(state);
        if (kind === 'breakthrough') playSfx('breakthrough');
        else if (kind === 'fail') playSfx('fail');
        if (message) toast.show(message);
      },
      onClose: () => {
        handle?.destroy();
        breakthroughWrap = null;
        closeModal();
      },
    });
    breakthroughWrap = handle.root;
    modalLayer.appendChild(handle.root);
  };

  /** 仙途图鉴弹窗（标题与游戏内均可开） */
  const openCodex = (): void => {
    if (codexWrap) return;
    if (state && (modalOpen || combat.active)) return;
    const inGame = !!state;
    if (inGame) {
      modalOpen = true;
      worldRender?.setInputEnabled(false);
    }
    const meta = loadMeta();
    let handle: { root: HTMLDivElement; destroy(): void } | null = null;
    handle = createCodexModal({
      meta,
      onClose: () => {
        handle?.destroy();
        codexWrap?.remove();
        codexWrap = null;
        if (inGame) {
          modalOpen = false;
          worldRender?.setInputEnabled(true);
        }
      },
    });
    codexWrap = el('div', { className: 'overlay-top' }, [handle.root]);
    appRoot.appendChild(codexWrap);
  };

  /** 轮回传承弹窗（标题与游戏内均可开） */
  const openReincarnation = (): void => {
    if (reincarnationWrap) return;
    if (state && (modalOpen || combat.active)) return;
    const inGame = !!state;
    if (inGame) {
      modalOpen = true;
      worldRender?.setInputEnabled(false);
    }
    const meta = loadMeta();
    let handle: { root: HTMLDivElement; destroy(): void } | null = null;
    handle = createReincarnationModal({
      meta,
      onChanged: (message) => {
        saveMeta(meta);
        if (message) toast.show(message);
        playSfx('success');
      },
      onClose: () => {
        handle?.destroy();
        reincarnationWrap?.remove();
        reincarnationWrap = null;
        if (inGame) {
          modalOpen = false;
          worldRender?.setInputEnabled(true);
        }
      },
    });
    reincarnationWrap = el('div', { className: 'overlay-top' }, [handle.root]);
    appRoot.appendChild(reincarnationWrap);
  };

  /** 新手指引（首次踏入此界时展示一次，关闭后触发开局遭遇） */
  const openGuide = (): void => {
    if (guideWrap) return;
    modalOpen = true;
    worldRender?.setInputEnabled(false);
    clear(modalLayer);
    let handle: { root: HTMLDivElement; destroy(): void } | null = null;
    handle = createGuideModal({
      onClose: () => {
        handle?.destroy();
        guideWrap = null;
        closeModal();
        if (pendingEncounterAfterGuide) {
          pendingEncounterAfterGuide = false;
          window.setTimeout(() => {
            if (state && !destroyed) {
              void triggerEncounter('你刚踏入此界，四周灵气浮动，前方似有异象。');
            }
          }, 300);
        }
      },
    });
    guideWrap = handle.root;
    modalLayer.appendChild(handle.root);
  };

  const showAiError = (err: unknown, retry: () => void): void => {
    const e =
      err instanceof AiError
        ? err
        : new AiError('NETWORK', err instanceof Error ? err.message : String(err));
    modalOpen = true;
    worldRender?.setInputEnabled(false);
    clear(modalLayer);
    modalLayer.appendChild(
      buildErrorModal(e, {
        onRetry: () => {
          closeModal();
          retry();
        },
        onSettings: () => openSettings(),
        onClose: () => closeModal(),
      }),
    );
  };

  const showOutcome = (outcome: EncounterOutcome, title: string, lines: string[]): void => {
    modalOpen = true;
    worldRender?.setInputEnabled(false);
    playSfx(title.includes('胜') ? 'success' : 'fail');
    clear(modalLayer);
    modalLayer.appendChild(
      buildOutcomeModal({
        title,
        text: outcome.outcome,
        effects: lines,
        onClose: () => closeModal(),
      }),
    );
  };

  const applyOutcomeEffects = (outcome: EncounterOutcome, title: string): string[] => {
    const st = state!;
    const lines = applyEffects(st, outcome.effects);
    const bt = breakthroughStatus(st);
    if (bt.ready && bt.needsTribulation) {
      // 踏入元婴及以上须渡天劫：不自动突破，提示玩家自行引雷
      lines.push(`修为已足，须渡天劫方可破境 → ${bt.nextRealm}`);
      addJournal(
        st,
        '修为圆满',
        `修为已足，欲入「${bt.nextRealm}」须渡天劫（按 T 或点击「渡劫」）。`,
        'system',
      );
    } else if (demonBlocksBreakthrough(st)) {
      lines.push(`心魔缠身（${Math.round(innerDemonOf(st))}），破境被阻——先去采集、探索或胜战以消解心魔。`);
    } else {
      const realm = tryBreakthrough(st);
      if (realm) {
        lines.push(`境界突破 → ${realm}`);
        addJournal(st, '境界突破', `你破开瓶颈，踏入「${realm}」境。`, 'story');
        playSfx('breakthrough');
      }
    }
    if (outcome.memory) addMemory(st, outcome.memory);
    addJournal(st, title, outcome.outcome, 'event');
    saveCurrent(st);
    return lines;
  };

  // ---------- 弹窗：设置 / 日志 ----------
  const refreshAiBanner = (): void => {
    if (!hud) return;
    hud.setError(
      runtime.isConfigured()
        ? null
        : '尚未配置 AI 接口：请在「天机设置」中填写接口地址、模型与密钥。',
    );
  };

  const openSettings = (): void => {
    if (settingsWrap) return;
    let handle: { root: HTMLDivElement; destroy(): void } | null = null;
    handle = createSettingsModal(runtime, {
      onClose: () => {
        handle?.destroy();
        settingsWrap?.remove();
        settingsWrap = null;
        refreshAiBanner();
      },
      onSaved: (_config, settings) => {
        applyFontScale(settings.fontScale);
        toast.show('天机设置已保存');
      },
    });
    settingsWrap = el('div', { className: 'overlay-top' }, [handle.root]);
    appRoot.appendChild(settingsWrap);
  };

  const openLogs = (): void => {
    if (logsWrap) return;
    let handle: { root: HTMLDivElement; destroy(): void } | null = null;
    handle = createLogModal(runtime, () => {
      handle?.destroy();
      logsWrap?.remove();
      logsWrap = null;
    });
    logsWrap = el('div', { className: 'overlay-top' }, [handle.root]);
    appRoot.appendChild(logsWrap);
  };

  const openAssets = (): void => {
    if (assetsWrap) return;
    let handle: { root: HTMLDivElement; destroy(): void } | null = null;
    handle = createAssetsModal({
      onClose: () => {
        handle?.destroy();
        assetsWrap?.remove();
        assetsWrap = null;
      },
    });
    assetsWrap = el('div', { className: 'overlay-top' }, [handle.root]);
    appRoot.appendChild(assetsWrap);
  };

  // ---------- 百艺弹窗 ----------
  const openArts = (): void => {
    if (!state || modalOpen || combat.active) return;
    if (artsWrap) return;
    let handle: { root: HTMLDivElement; destroy(): void } | null = null;
    handle = createArtsModal({
      state,
      onChange: (message) => {
        if (!state) return;
        saveCurrent(state);
        skills.length = 0;
        skills.push(...playerSkills(state.character, state.arts));
        const customList = ensureCustomSpells(state);
        for (let i = 0; i < 2; i++) {
          const nameEl = document.querySelector(`#skill-custom${i + 1} .skill-name`);
          if (nameEl) nameEl.textContent = customList[i]?.name ?? '未创术法';
        }
        playSfx('success');
        if (message) toast.show(message);
      },
      onRequestLegend: async (beast) => {
        if (!state || !world) return null;
        try {
          const def = BEAST_DEFS[beast.kind];
          const skill = beastSkillOf(beast);
          return await generateBeastLegend(runtime, state, currentScene(), {
            kindName: def.name,
            name: beast.name,
            evolved: !!beast.evolved,
            intimacy: beast.intimacy,
            skillName: skill?.name ?? '无',
          });
        } catch (err) {
          // 关闭百艺面板并交由统一的 AI 错误弹窗处理，重试时再打开百艺
          handle?.destroy();
          artsWrap?.remove();
          artsWrap = null;
          showAiError(err, () => {
            if (!destroyed) openArts();
          });
          return null;
        }
      },
      onClose: () => {
        handle?.destroy();
        artsWrap?.remove();
        artsWrap = null;
        closeModal();
        syncBeastActor();
      },
    });
    modalOpen = true;
    worldRender?.setInputEnabled(false);
    clear(modalLayer);
    artsWrap = handle.root;
    modalLayer.appendChild(handle.root);
  };

  // ---------- 坊市弹窗 ----------
  const openMarket = (force = false): void => {
    if (!state || combat.active) return;
    if (modalOpen && !force) return;
    if (marketWrap) return;
    let handle: { root: HTMLDivElement; destroy(): void } | null = null;
    handle = createMarketModal({
      state,
      onChange: (message) => {
        if (!state) return;
        saveCurrent(state);
        playSfx('coin');
        if (message) toast.show(message);
      },
      onClose: () => {
        handle?.destroy();
        marketWrap?.remove();
        marketWrap = null;
        closeModal();
      },
    });
    modalOpen = true;
    worldRender?.setInputEnabled(false);
    clear(modalLayer);
    marketWrap = handle.root;
    modalLayer.appendChild(marketWrap);
  };

  // ---------- 宗门弹窗 ----------
  const openSect = (force = false): void => {
    if (!state || combat.active) return;
    if (modalOpen && !force) return;
    if (sectWrap) return;
    let handle: { root: HTMLDivElement; destroy(): void } | null = null;
    handle = createSectModal({
      state,
      onChange: (message) => {
        if (!state) return;
        saveCurrent(state);
        playSfx('success');
        if (message) toast.show(message);
      },
      onClose: () => {
        handle?.destroy();
        sectWrap?.remove();
        sectWrap = null;
        closeModal();
      },
    });
    modalOpen = true;
    worldRender?.setInputEnabled(false);
    clear(modalLayer);
    sectWrap = handle.root;
    modalLayer.appendChild(sectWrap);
  };

  // ---------- 传送阵弹窗 ----------
  const openTeleport = (fromPoiId: string, force = false): void => {
    if (!state || !world || combat.active) return;
    if (modalOpen && !force) return;
    if (teleportWrap) return;
    let handle: { root: HTMLDivElement; destroy(): void } | null = null;
    handle = createTeleportModal({
      world,
      state,
      fromPoiId,
      onTeleport: (target, message) => {
        if (worldRender) worldRender.teleport(target.x + 0.5, target.y + 0.5);
        if (state) {
          state.position.x = target.x + 0.5;
          state.position.y = target.y + 0.5;
          saveCurrent(state);
        }
        playSfx('success');
        toast.show(message);
        handle?.destroy();
        teleportWrap?.remove();
        teleportWrap = null;
        closeModal();
      },
      onClose: () => {
        handle?.destroy();
        teleportWrap?.remove();
        teleportWrap = null;
        closeModal();
      },
    });
    modalOpen = true;
    worldRender?.setInputEnabled(false);
    clear(modalLayer);
    teleportWrap = handle.root;
    modalLayer.appendChild(teleportWrap);
  };

  // ---------- 金手指弹窗 ----------
  const openCave = (force = false): void => {
    if (!state || combat.active) return;
    if (modalOpen && !force) return;
    if (caveWrap) return;
    const st = state;
    let handle: CaveModalHandle | null = null;
    handle = createCaveModal({
      state: st,
      onChange: (msg) => {
        saveCurrent(st);
        toast.show(msg);
        playSfx('success');
      },
      onClose: () => {
        handle?.destroy();
        caveWrap?.remove();
        caveWrap = null;
        closeModal();
      },
    });
    modalOpen = true;
    worldRender?.setInputEnabled(false);
    clear(modalLayer);
    caveWrap = handle.root;
    modalLayer.appendChild(caveWrap);
  };

  const openGolden = (force = false): void => {
    if (!state || combat.active) return;
    if (modalOpen && !force) return;
    if (goldenWrap) return;
    let handle: { root: HTMLDivElement; destroy(): void } | null = null;
    handle = createGoldenModal({
      state,
      onChanged: (message) => {
        if (!state) return;
        saveCurrent(state);
        playSfx('success');
        if (message) toast.show(message);
      },
      onClose: () => {
        handle?.destroy();
        goldenWrap?.remove();
        goldenWrap = null;
    seclusionWrap = null;
        closeModal();
      },
    });
    modalOpen = true;
    worldRender?.setInputEnabled(false);
    clear(modalLayer);
    goldenWrap = handle.root;
    modalLayer.appendChild(goldenWrap);
  };

  const openSeclusion = (force = false): void => {
    if (!state || combat.active) return;
    if (modalOpen && !force) return;
    if (seclusionWrap) return;
    let handle: { root: HTMLDivElement; destroy(): void } | null = null;
    handle = createSeclusionModal({
      state,
      onSeclude: (tierId) => {
        if (!state) return '';
        const res = seclude(state, tierId);
        saveCurrent(state);
        playSfx(res.backlash ? 'fail' : 'success');
        toast.show(res.msg);
        return res.msg;
      },
      onClose: () => {
        handle?.destroy();
        seclusionWrap?.remove();
        seclusionWrap = null;
        closeModal();
      },
    });
    modalOpen = true;
    worldRender?.setInputEnabled(false);
    clear(modalLayer);
    seclusionWrap = handle.root;
    modalLayer.appendChild(seclusionWrap);
  };

  // ---------- 采集（灵田 / 矿脉 / 妖穴） ----------
  const gatherNearby = (): void => {
    if (!state || !worldRender || !world) return;
    if (modalOpen || combat.active || actionLock) return;
    const poi = worldRender.nearestPoi(2.2);
    if (!poi) {
      toast.show('附近没有可采集的地标');
      return;
    }
    const res = gatherAtPoi(state, { id: poi.id, kind: poi.kind }, rng);
    if (res === null) {
      toast.show('此处灵材已被采空，稍后再来');
      return;
    }
    if (res.items.length === 0) {
      toast.show('此处没有可采集的灵材');
      return;
    }
    toast.show(res.msg);
    recordSystemGather(state, res.items.length);
    relieveDemon(state, 1);
    playSfx('coin');
    for (const it of res.items) {
      const meta = loadMeta();
      const cid = codexIdForInventoryKey(it.id);
      if (cid && recordCodexEntry(meta, cid)) saveMeta(meta);
    }
    addJournal(state, `采集 ${poi.name}`, res.msg, 'explore');
    addMemory(state, `曾在${poi.name}采得 ${res.msg}`);
    saveCurrent(state);
  };

  // ---------- 灵兽随行 ----------
  const syncBeastActor = (): void => {
    if (!state || !worldRender) return;
    const beast = state.arts?.beast ?? null;
    if (!beast) {
      if (beastActor) {
        worldRender.removeActor(beastActor);
        beastActor = null;
      }
      return;
    }
    if (beastActor) {
      const rig = beastActor.rig.group;
      rig.position.set(worldRender.playerX + 1.1, worldRender.getGroundHeight(worldRender.playerX + 1.1, worldRender.playerY + 0.6), worldRender.playerY + 0.6);
      return;
    }
    const rig = createCreatureModel(beast.kind);
    beastActor = worldRender.addActor(rig, worldRender.playerX + 1.1, worldRender.playerY + 0.6, 0);
  };

  const updateBeastActor = (dt: number, now: number): void => {
    if (!state || !worldRender || !beastActor) return;
    const px = worldRender.playerX;
    const py = worldRender.playerY;
    const tx = px + 1.1;
    const ty = py + 0.6;
    const g = beastActor.rig.group;
    const dx = tx - g.position.x;
    const dz = ty - g.position.z;
    const d = Math.hypot(dx, dz);
    const moving = d > 0.08;
    if (moving) {
      const step = Math.min(d, 4.2 * dt);
      g.position.x += (dx / d) * step;
      g.position.z += (dz / d) * step;
      g.position.y = worldRender.getGroundHeight(g.position.x, g.position.z);
      g.rotation.y = Math.atan2(dx, dz) + Math.PI;
    }
    beastActor.rig.animate(now / 1000, moving);
  };

  const openMap = (): void => {
    if (!world || !state) return;
    if (modalOpen) return;
    let handle: { root: HTMLDivElement; destroy(): void } | null = null;
    handle = createMapModal(world, state, () => {
      handle?.destroy();
      closeModal();
    });
    modalOpen = true;
    worldRender?.setInputEnabled(false);
    clear(modalLayer);
    modalLayer.appendChild(handle.root);
  };

  // ---------- 战斗 ----------
  const removeEnemyActor = (enemyId: string): void => {
    const a = actorMap.get(enemyId);
    if (a && worldRender) worldRender.removeActor(a.handle);
    actorMap.delete(enemyId);
    const bar = enemyBars.get(enemyId);
    if (bar) {
      bar.wrap.remove();
      enemyBars.delete(enemyId);
    }
  };

  const cleanupCombat = (): void => {
    for (const id of Array.from(actorMap.keys())) removeEnemyActor(id);
    for (const [, bar] of enemyBars) bar.wrap.remove();
    enemyBars.clear();
    actorMap.clear();
    combat = createCombatState();
    escapeTimer = 0;
    beastAttackTimer = 0;
    beastSkillTimer = 0;
  };

  const addEnemyBar = (e: EnemyState): void => {
    if (!enemyBarLayer) return;
    const fill = el('div', { className: 'enemy-bar-fill' });
    const bar = el('div', { className: 'enemy-bar' }, [fill]);
    const wrap = el('div', { className: 'enemy-bar-wrap' }, [
      el('div', { className: 'enemy-bar-name', text: e.name }),
      bar,
    ]);
    const beastIcon = enemyBeastIcon(e.kind);
    if (beastIcon) {
      const icon = document.createElement('img');
      icon.className = 'enemy-bar-icon';
      icon.src = `/assets/gen/${beastIcon}.png`;
      icon.alt = e.name;
      wrap.insertBefore(icon, wrap.firstChild);
    }
    enemyBarLayer.appendChild(wrap);
    enemyBars.set(e.id, { wrap, fill });
  };

  const updateEnemyBars = (): void => {
    if (!worldRender) return;
    for (const e of combat.enemies) {
      const bar = enemyBars.get(e.id);
      if (!bar) continue;
      if (!e.alive) {
        bar.wrap.style.display = 'none';
        continue;
      }
      const gy = worldRender.getGroundHeight(e.x, e.y);
      const p = worldRender.worldToScreen(e.x, gy + 2.15, e.y);
      if (!p.visible) {
        bar.wrap.style.display = 'none';
        continue;
      }
      bar.wrap.style.display = '';
      bar.wrap.style.left = `${p.x.toFixed(1)}px`;
      bar.wrap.style.top = `${p.y.toFixed(1)}px`;
      bar.fill.style.width = `${Math.max(0, Math.min(100, (e.hp / e.maxHp) * 100)).toFixed(1)}%`;
    }
  };

  const findWalkableNear = (cx: number, cy: number): { x: number; y: number } => {
    const w = world!;
    if (isWalkable(w, Math.floor(cx), Math.floor(cy))) return { x: cx, y: cy };
    for (let radius = 0.5; radius <= 14; radius += 0.5) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const x = cx + Math.sin(a) * radius;
        const y = cy + Math.cos(a) * radius;
        if (x < 1 || y < 1 || x >= w.width - 1 || y >= w.height - 1) continue;
        if (isWalkable(w, Math.floor(x), Math.floor(y))) return { x, y };
      }
    }
    return { x: cx, y: cy };
  };

  const startCombat = (kinds: EnemyKind[], introText: string, opts?: { boss?: boolean }): void => {
    if (!state || !worldRender || !world) return;
    combat = createCombatState();
    combat.active = true;
    const around = { x: worldRender.playerX, y: worldRender.playerY };
    combat.enemies = spawnEnemies(
      kinds,
      around,
      state.character.realmIndex,
      rng,
      { ...difficultySpawnOptions(state.difficulty), boss: opts?.boss === true },
    );
    for (const e of combat.enemies) {
      const pos = findWalkableNear(e.x, e.y);
      e.x = pos.x;
      e.y = pos.y;
      const rig = createEnemyModel(e.kind);
      // 精英与魔君体型放大，远看即能分辨强度
      if (e.boss) rig.group.scale.setScalar(1.4);
      else if (e.elite) rig.group.scale.setScalar(1.15);
      const handle = worldRender.addActor(rig, e.x, e.y, 0);
      actorMap.set(e.id, { handle, lastX: e.x, lastY: e.y });
      addEnemyBar(e);
    }
    addJournal(state, '遭遇强敌', introText, 'combat');
    playSfx('combat');
    saveCurrent(state);
    refreshAiBanner();
  };

  const spawnFloatText = (text: string, x: number, y: number, z: number, cls: string): void => {
    if (!worldRender || !worldScreen) return;
    const fx = worldScreen.querySelector('#fx-layer') as HTMLElement | null;
    if (!fx) return;
    const p = worldRender.worldToScreen(x, y, z);
    if (!p.visible) return;
    const node = el('div', {
      className: `float-text ${cls}`,
      text,
      style: { left: `${p.x.toFixed(1)}px`, top: `${p.y.toFixed(1)}px` },
    });
    fx.appendChild(node);
    window.setTimeout(() => node.remove(), 950);
  };

  const handleCastResult = (res: {
    ok: boolean;
    hits: Array<{ enemyId: string; damage: number; killed: boolean; relation?: string; reaction?: { name: string; damage: number } }>;
    heal?: number;
    combo?: { name: string; desc: string } | null;
  }): void => {
    if (!res.ok || !state || !worldRender) return;
    for (const h of res.hits) {
      const e = combat.enemies.find((x) => x.id === h.enemyId);
      if (!e) continue;
      const gy = worldRender.getGroundHeight(e.x, e.y);
      spawnFloatText(`-${h.damage}`, e.x, gy + 2.0, e.y, 'float-dmg');
      if (h.relation) {
        spawnFloatText(h.relation, e.x - 0.6, gy + 2.35, e.y, h.relation === '克制' ? 'float-crit' : 'float-info');
      }
      if (h.reaction) {
        spawnFloatText(`${h.reaction.name} -${h.reaction.damage}`, e.x - 0.6, gy + 2.7, e.y, 'float-crit');
      }
      if (h.killed) {
        spawnFloatText(`击倒 ${e.name}`, e.x, gy + 2.45, e.y, 'float-info');
        removeEnemyActor(e.id);
      }
    }
    if (res.heal && res.heal > 0) {
      const px = state.position.x;
      const py = state.position.y;
      spawnFloatText(`+${res.heal}`, px, worldRender.getGroundHeight(px, py) + 2.2, py, 'float-heal');
    }
    if (res.combo) {
      hud?.showCombo(res.combo.name, res.combo.desc);
      const px = state.position.x;
      const py = state.position.y;
      spawnFloatText(`连携·${res.combo.name}`, px, worldRender.getGroundHeight(px, py) + 2.6, py, 'float-crit');
    }
  };

  const flashPlayerHit = (): void => {
    const flash = worldScreen?.querySelector('#player-hit-flash') as HTMLElement | null;
    if (!flash) return;
    flash.classList.add('on');
    window.setTimeout(() => flash.classList.remove('on'), 160);
  };

  const castBasicAt = (aim: { x: number; y: number }): void => {
    if (!state) return;
    const res = castBasicAttack(combat, state.character, aim, rng, Math.round((weaponAttackBonus(state) + techniqueAttackBonus(state)) * pigDamageMult(state)));
    if (res.ok && worldRender && state) {
      const px = worldRender.playerX;
      const py = worldRender.playerY;
      const facing = Math.atan2(aim.x - px, aim.y - py);
      worldRender.spawnFx('slash', px, py, { facing });
      worldRender.punchCamera(0.6);
    }
    handleCastResult(res);
  };

  const castByKey = (skillId: SkillId): void => {
    if (!state || !worldRender) return;
    if (!combat.active) {
      toast.show('附近没有敌人，无需出手');
      return;
    }
    if (skillId === 'custom1' || skillId === 'custom2') {
      const customList = ensureCustomSpells(state);
      const owned = customList[skillId === 'custom1' ? 0 : 1];
      if (!owned) {
        toast.show('尚未自创术法：于百艺「自创」分页悟创。');
        playSfx('fail');
        return;
      }
    }
    const pos = { x: worldRender.playerX, y: worldRender.playerY };
    const target = nearestEnemy(combat, pos, 9);
    const aim = target ? { x: target.x, y: target.y } : pos;
    let bonus = Math.round((weaponAttackBonus(state) + techniqueAttackBonus(state)) * pigDamageMult(state));
    if (skillId === 'talisman') {
      // 离火符：施放镇邪符时自动燃用一张，本次伤害大增
      if (consumeTalisman(state, 'tali_fire')) {
        bonus += TALI_FIRE_BONUS;
        spawnFloatText('离火符', pos.x, worldRender.getGroundHeight(pos.x, pos.y) + 2.4, pos.y, 'float-info');
      }
    }
    const res = castSkill(combat, state.character, skills, skillId, pos, aim, rng, bonus);
    if (!res.ok && res.reason) toast.show(res.reason);
    // 按技能类型播放不同特效
    if (res.ok) {
      const facing = Math.atan2(aim.x - pos.x, aim.y - pos.y);
      if (skillId === 'spell') {
        const el = state.character.element;
        const fxKind = el === 'fire' ? 'fire' : el === 'water' ? 'water' : el === 'wood' ? 'wood' : el === 'metal' ? 'metal' : 'earth';
        worldRender.spawnFx(fxKind, aim.x, aim.y);
        worldRender.spawnFx('hit', aim.x, aim.y);
        if (res.combo) worldRender.spawnFx('combo', aim.x, aim.y, { color: undefined });
        worldRender.punchCamera(0.85);
      } else if (skillId === 'sword') {
        // 剑气斩：近身剑弧 + 指向目标的剑光拖尾
        worldRender.spawnFx('sword', pos.x, pos.y, { facing });
        worldRender.spawnFx('swordTrail', pos.x, pos.y, { target: aim });
        worldRender.punchCamera(1.0);
      } else if (skillId === 'swordIntent') {
        // 剑意·破军：更粗的剑光拖尾、更大范围符阵与更强镜头
        worldRender.spawnFx('sword', pos.x, pos.y, { facing, scale: 1.5 });
        worldRender.spawnFx('swordTrail', pos.x, pos.y, { target: aim, scale: 1.5 });
        worldRender.spawnFx('combo', pos.x, pos.y);
        worldRender.punchCamera(1.6);
      } else if (skillId === 'swordFly') {
        // 飞剑·流光：实体灵剑飞向目标，命中爆散
        worldRender.spawnFx('swordFly', pos.x, pos.y, { target: aim, scale: 1.0 });
        worldRender.spawnFx('hit', aim.x, aim.y);
        worldRender.punchCamera(0.9);
      } else if (skillId === 'talisman') {
        worldRender.spawnFx('talisman', pos.x, pos.y);
        worldRender.punchCamera(0.45);
      } else if (skillId === 'heal') {
        worldRender.spawnFx('heal', pos.x, pos.y);
        worldRender.punchCamera(0.3);
      }
    }
    handleCastResult(res);
  };

  async function finishCombat(victory: boolean): Promise<void> {
    if (combatEnding || !state) return;
    if (combat.enemies.length === 0) {
      combat.active = false;
      return;
    }
    combatEnding = true;
    combat.active = false;
    escapeTimer = 0;
    const enemyNames = combat.enemies.map((e) => e.name);
    const title = victory ? '战斗胜利' : '力战不敌';
    let dropText = '';
    let reward: CombatReward | null = null;
    if (victory) {
      // 战斗奖励：按敌人种类、精英与难度结算灵石与修为
      reward = combatReward(
        combat.enemies.map((e) => ({ kind: e.kind, elite: e.elite })),
        state.difficulty,
      );
      state.character.spiritStones += reward.stones;
      state.character.cultivation += reward.cultivation;
      relieveDemon(state, 3);
      dropText = `　战利品：灵石 +${reward.stones}、修为 +${reward.cultivation}。`;
      // 击杀妖兽：记录可驯候选，并掉落兽骨 / 妖丹
      const kinds = combat.enemies.map((e) => e.kind);
      for (const k of kinds) recordBeastCandidate(state, k);
      // 图鉴：收录击败的敌人 / 灵兽
      const meta = loadMeta();
      let codexChanged = false;
      for (const k of kinds) {
        if (recordCodexEntry(meta, `enemy:${k}`)) codexChanged = true;
        if (k === 'wolf' || k === 'tiger' || k === 'serpent') {
          if (recordCodexEntry(meta, `beast:${k}`)) codexChanged = true;
        }
      }
      if (codexChanged) saveMeta(meta);
      const drops = beastDrops(kinds, rng);
      if (drops.length > 0) {
        for (const d of drops) addItem(state, d.id, d.count);
        const metaDrop = loadMeta();
        let dropCodex = false;
        for (const d of drops) {
          const cid = codexIdForInventoryKey(d.id);
          if (cid && recordCodexEntry(metaDrop, cid)) dropCodex = true;
        }
        if (dropCodex) saveMeta(metaDrop);
        dropText += `　掉落：${drops.map((d) => `${inventoryLabel(d.id)}×${d.count}`).join('、')}。`;
      }
    }
    const text = victory
      ? `你击倒了${enemyNames.join('、')}。${dropText}`
      : `${enemyNames.join('、')}将你击倒在地，你重伤退走。`;
    const encounter: EncounterDef = {
      title,
      text,
      choices: [{ id: victory ? 'victory' : 'defeat', label: victory ? '战而胜之' : '力战不敌' }],
    };
    const choice: EncounterChoice = encounter.choices[0];
    showLoading('因果流转……');
    try {
      const outcome = await generateOutcome(runtime, state, currentScene(), encounter, choice);
      const lines = applyOutcomeEffects(outcome, title);
      if (reward) {
        // 战利品单独成行展示，避免只存在于给 AI 的叙述里
        lines.push(`战利品：灵石 +${reward.stones}`, `战利品：修为 +${reward.cultivation}`);
      }
      if (victory && combat.enemies.some((e) => e.boss)) {
        const wasEnraged = combat.enemies.some((e) => e.boss && (e.enrageTier ?? 0) >= 1);
        const bossKind = combat.enemies.find((e) => e.boss)?.kind ?? 'demonLord';
        const br = bossReward(state, wasEnraged, bossKind);
        state.character.spiritStones += br.stones;
        state.character.cultivation += br.cultivation;
        state.inventory = state.inventory ?? {};
        state.inventory.core = (state.inventory.core ?? 0) + 2;
        state.inventory.pill_break = (state.inventory.pill_break ?? 0) + 1;
        for (const it of br.items) state.inventory[it.id] = (state.inventory[it.id] ?? 0) + it.count;
        const dropText = br.items.map((it) => `${BOSS_DROP_NAMES[it.id] ?? it.id} ×${it.count}`).join('、');
        lines.push(`魔君讨伐：灵石 +${br.stones}`, `魔君讨伐：修为 +${br.cultivation}`, '魔君讨伐：妖丹 ×2、破境丹 ×1', `魔君讨伐：${dropText}`);
        if (wasEnraged) lines.push('魔君讨伐（狂暴加成 ×1.5）：灵石与修为酬谢翻倍');
      }
      cleanupCombat();
      combatEnding = false;
      showOutcome(outcome, title, lines);
    } catch (err) {
      combatEnding = false;
      showAiError(err, () => {
        combatEnding = false;
        void finishCombat(victory);
      });
    }
  }

  // ---------- AI 遭遇 / 地标 / 对话 ----------
  async function triggerEncounter(trigger: string): Promise<void> {
    if (!state || modalOpen || actionLock || combat.active) return;
    actionLock = true;
    showLoading('正在推演一场遭遇……');
    try {
      const enc = await generateEncounter(runtime, state, currentScene(), trigger);
      actionLock = false;
      openEncounter(enc);
    } catch (err) {
      actionLock = false;
      showAiError(err, () => void triggerEncounter(trigger));
    }
  }

  const openEncounter = (enc: EncounterDef): void => {
    if (!state) return;
    state.turn += 1;
    modalOpen = true;
    worldRender?.setInputEnabled(false);
    clear(modalLayer);
    modalLayer.appendChild(
      buildEncounterModal({
        title: enc.title,
        text: enc.text,
        choices: enc.choices,
        onChoose: (choice) => void resolveEncounter(enc, choice),
      }),
    );
  };

  async function resolveEncounter(enc: EncounterDef, choice: EncounterChoice): Promise<void> {
    if (!state) return;
    actionLock = true;
    showLoading('因果流转……');
    try {
      const outcome = await generateOutcome(runtime, state, currentScene(), enc, choice);
      actionLock = false;
      const lines = applyOutcomeEffects(outcome, enc.title);
      showOutcome(outcome, enc.title, lines);
    } catch (err) {
      actionLock = false;
      showAiError(err, () => void resolveEncounter(enc, choice));
    }
  }

  async function enterPoi(poi: Poi): Promise<void> {
    if (!state || modalOpen || actionLock || combat.active) return;
    if (POI_DEFS[poi.kind].hostile) {
      await beginCombat(poi);
      return;
    }
    actionLock = true;
    showLoading(`正在走近「${poi.name}」……`);
    try {
      const intro = await generatePoiIntro(runtime, state, currentScene(), poi.name, POI_DEFS[poi.kind].label);
      actionLock = false;
      if (!state.discoveredPoiIds.includes(poi.id)) state.discoveredPoiIds.push(poi.id);
      const firstVisit = !state.visitedPoiIds.includes(poi.id);
      if (firstVisit) state.visitedPoiIds.push(poi.id);
      if (firstVisit) recordSystemVisit(state);
      if (firstVisit) relieveDemon(state, 2);
      addJournal(state, `到访 ${poi.name}`, intro.description, 'explore');
      saveCurrent(state);
      showPoiStory(poi, intro);
    } catch (err) {
      actionLock = false;
      showAiError(err, () => void enterPoi(poi));
    }
  }

  const showPoiStory = (poi: Poi, intro: { title: string; description: string; rumor?: string }): void => {
    modalOpen = true;
    if (state) {
      const chainRes = notePoiVisit(state, poi.kind);
      if (chainRes) toast.show(chainRes.msg);
    }
    worldRender?.setInputEnabled(false);
    clear(modalLayer);
    modalLayer.appendChild(
      buildStoryModal({
        id: 'poi-modal',
        title: intro.title,
        text: intro.description,
        rumor: intro.rumor,
        actions: [
          ...(poi.kind === 'market'
            ? [
                {
                  label: '逛坊市',
                  id: 'btn-poi-market',
                  className: 'btn btn-small btn-primary',
                  onClick: () => openMarket(true),
                },
              ]
            : []),
          ...(poi.kind === 'sect'
            ? [
                {
                  label: state?.sect?.id ? '宗门事务' : '拜入宗门',
                  id: 'btn-poi-sect',
                  className: 'btn btn-small btn-primary',
                  onClick: () => openSect(true),
                },
              ]
            : []),
          ...(poi.kind === 'teleport'
            ? [
                {
                  label: '启动传送阵',
                  id: 'btn-poi-teleport',
                  className: 'btn btn-small btn-primary',
                  onClick: () => openTeleport(poi.id, true),
                },
              ]
            : []),
          {
            label: '与人交谈',
            id: 'btn-poi-talk',
            className:
              poi.kind === 'market' || poi.kind === 'sect' || poi.kind === 'teleport'
                ? 'btn btn-small'
                : 'btn btn-small btn-primary',
            onClick: () => void startDialogue(poi),
          },
          {
            label: '离开',
            id: 'btn-poi-leave',
            className: 'btn btn-small btn-ghost',
            onClick: () => closeModal(),
          },
        ],
      }),
    );
  };

  async function startDialogue(poi: Poi): Promise<void> {
    if (!state) return;
    actionLock = true;
    showLoading('正在寻人……');
    try {
      const npc = await generateNpc(runtime, state, currentScene(), POI_DEFS[poi.kind].role);
      actionLock = false;
      openDialogue(npc);
    } catch (err) {
      actionLock = false;
      showAiError(err, () => void startDialogue(poi));
    }
  }

  const openDialogue = (npc: NpcDef): void => {
    const history: Array<{ speaker: 'npc' | 'player'; text: string }> = [
      { speaker: 'npc', text: npc.greeting },
    ];
    let dlg: DialogueModalHandle | null = null;
    dlg = buildDialogueModal({
      npc,
      onSend: async (text) => {
        if (!state) return null;
        dlg?.showError(null);
        const reply = await generateDialogue(runtime, state, currentScene(), npc, history, text);
        history.push({ speaker: 'player', text }, { speaker: 'npc', text: reply.reply });
        if (reply.memory) addMemory(state, reply.memory);
        addJournal(state, `与${npc.name}交谈`, reply.reply, 'story');
        saveCurrent(state);
        return { reply: reply.reply, memory: reply.memory };
      },
      onClose: () => closeModal(),
    });
    modalOpen = true;
    worldRender?.setInputEnabled(false);
    clear(modalLayer);
    modalLayer.appendChild(dlg.root);
  };

  async function beginCombat(poi: Poi): Promise<void> {
    if (!state) return;
    actionLock = true;
    const kinds0 = enemyKindsForPoi(poi.kind, rng, state.character.realmIndex);
    const bossRoll = rollBoss(state, poi.kind, rng);
    const kinds = bossRoll.boss ? [bossRoll.kind] : kinds0;
    const names = bossRoll.boss ? bossName(bossRoll.kind) : kinds.map((k) => ENEMY_NAMES[k]).join('、');
    showLoading('杀气逼近……');
    try {
      const intro = await generateCombatIntro(runtime, state, currentScene(), names);
      actionLock = false;
      modalOpen = true;
      worldRender?.setInputEnabled(false);
      clear(modalLayer);
      modalLayer.appendChild(
        buildStoryModal({
          id: 'combat-intro-modal',
          title: intro.title,
          text: intro.text,
          actions: [
            {
              label: '迎战',
              id: 'btn-combat-start',
              className: 'btn btn-small btn-primary',
              onClick: () => {
                closeModal();
                startCombat(kinds, intro.text, { boss: bossRoll.boss });
              },
            },
            {
              label: '退避',
              id: 'btn-combat-flee',
              className: 'btn btn-small btn-ghost',
              onClick: () => closeModal(),
            },
          ],
        }),
      );
    } catch (err) {
      actionLock = false;
      showAiError(err, () => void beginCombat(poi));
    }
  }

  // ---------- 主循环 ----------
  const markExplored = (w: World, x: number, y: number, radius: number): void => {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    const r2 = radius * radius;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dy * dy > r2) continue;
        const tx = cx + dx;
        const ty = cy + dy;
        if (tx < 0 || ty < 0 || tx >= w.width || ty >= w.height) continue;
        w.explored[ty * w.width + tx] = 1;
      }
    }
  };

  // 时辰与天气：按当前时辰与生境决定天气粒子（雪原落雪、沼泽/雨林落雨、白昼花瓣、夜晚转昏）
  const applyTimeAndWeather = (st: GameState, w: NonNullable<typeof world>, r: WorldRender, px: number, py: number): void => {
    const hour = hourOfDay(st);
    // 0=深夜 0.25=清晨 0.5=正午 0.75=黄昏 1=夜晚
    const dayT = ((hour - 5 + 24) % 24) / 24;
    r.setTimeOfDay(dayT);
    const tx = Math.max(0, Math.min(w.width - 1, Math.floor(px)));
    const ty = Math.max(0, Math.min(w.height - 1, Math.floor(py)));
    const biome = biomeAt(w, tx, ty);
    const night = hour < 5 || hour >= 20;
    if (biome === 'snow') {
      r.setWeather('snow');
    } else if (biome === 'swamp') {
      r.setWeather('rain');
    } else if (night) {
      r.setWeather('clear');
    } else if (biome === 'forest' || biome === 'plains') {
      r.setWeather('petal');
    } else {
      r.setWeather('clear');
    }
  };

  const frame = (now: number): void => {
    if (destroyed || !worldRender || !world || !state || deathPending) return;
    rafId = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - lastFrameTime) / 1000));
    lastFrameTime = now;

    const st = state;
    const w = world;
    const r = worldRender;
    const px = r.playerX;
    const py = r.playerY;

    // 记录行走距离（用于触发随机遭遇）
    const moved = Math.hypot(px - lastPosX, py - lastPosY);
    if (moved > 0 && moved < 2) distanceWalked += moved;
    lastPosX = px;
    lastPosY = py;
    st.playTimeMs += dt * 1000;
    st.position.x = px;
    st.position.y = py;
    // 寿元随游玩时间流逝；寿元耗尽则坐化转世
    const lifeEnded = advanceAge(st, dt * 1000);
    if ((lifeEnded || isLifeEnded(st)) && !modalOpen && !combat.active && !deathPending) {
      triggerDeath('寿元耗尽，坐化归道');
      return;
    }

    // 时辰与天气（每 2 秒更新一次）
    if (now - lastWeatherAt > 2000) {
      lastWeatherAt = now;
      applyTimeAndWeather(st, w, r, px, py);
    }

    // 探索与地标发现
    if (now - lastExploreAt > 200) {
      lastExploreAt = now;
      markExplored(w, px, py, EXPLORE_RADIUS);
      for (const poi of w.pois) {
        if (st.discoveredPoiIds.includes(poi.id)) continue;
        if (Math.hypot(poi.x + 0.5 - px, poi.y + 0.5 - py) <= DISCOVER_RADIUS) {
          st.discoveredPoiIds.push(poi.id);
          toast.show(`发现地标：${poi.name}（${POI_DEFS[poi.kind].label}）`);
          playSfx('success');
          // 地标分类录入图鉴
          const meta = loadMeta();
          if (recordCodexEntry(meta, `poi:${poi.kind}`)) saveMeta(meta);
        }
      }
    }

    // 灵兽随行模型
    updateBeastActor(dt, now);

    // 战斗推进（弹窗打开时暂停）
    if (combat.active && !modalOpen) {
      const tick = tickCombat(combat, { x: px, y: py }, st.character, dt, rng);
      for (const aoe of tick.aoeBursts) {
        worldRender?.spawnFx('fire', aoe.x, aoe.y);
        spawnFloatText('魔君范围技！', aoe.x, r.getGroundHeight(aoe.x, aoe.y) + 2.6, aoe.y, 'float-info');
      }
      for (const en of tick.enrages) {
        worldRender?.spawnFx('fire', en.x, en.y);
        spawnFloatText(en.tier >= 2 ? '魔君嗜血！' : '魔君狂暴！', en.x, r.getGroundHeight(en.x, en.y) + 3.2, en.y, 'float-info');
      }
      for (const m of tick.summons) {
        if (!worldRender) break;
        const mpos = findWalkableNear(m.x, m.y);
        m.x = mpos.x;
        m.y = mpos.y;
        const mrig = createEnemyModel(m.kind);
        const mhandle = worldRender.addActor(mrig, m.x, m.y, 0);
        actorMap.set(m.id, { handle: mhandle, lastX: m.x, lastY: m.y });
        addEnemyBar(m);
        spawnFloatText(`${m.name}现身助战！`, m.x, r.getGroundHeight(m.x, m.y) + 2.8, m.y, 'float-info');
      }
      if (tick.damageToPlayer > 0) {
        // 护身符：持有即减免 15% 伤害，每受到一次伤害消耗一张
        let dmg = tick.damageToPlayer;
        if (talismanCount(st, 'tali_guard') > 0 && consumeTalisman(st, 'tali_guard')) {
          dmg = Math.max(1, Math.round(dmg * 0.85));
          spawnFloatText('护身符', px, r.getGroundHeight(px, py) + 2.5, py, 'float-info');
        }
        st.character.hp = Math.max(1, st.character.hp - dmg);
        flashPlayerHit();
        worldRender?.punchCamera(0.8);
        spawnFloatText(`-${dmg}`, px, r.getGroundHeight(px, py) + 2.2, py, 'float-dmg');
        if (st.character.hp <= 1) {
          void finishCombat(false);
        }
      }
      // 灼烧等状态伤害飘字
      if (tick.statusDamage) {
        for (const sd of tick.statusDamage) {
          const e = combat.enemies.find((x) => x.id === sd.enemyId);
          if (!e) continue;
          if (sd.damage > 0 && Math.random() < 0.35) {
            spawnFloatText(`灼烧-${sd.damage}`, e.x, r.getGroundHeight(e.x, e.y) + 1.8, e.y, 'float-dmg');
          }
        }
      }
      // 灵兽协助：每 1.6 秒攻击最近的敌人，并按兽技冷却自动施展兽技
      if (st.arts?.beast) {
        beastAttackTimer -= dt;
        if (beastAttackTimer <= 0) {
          beastAttackTimer = 1.6;
          const target = nearestEnemy(combat, { x: px, y: py }, 6);
          if (target) {
            const bonus = beastAttackTotal(st);
            const res = damageEnemy(combat, target, bonus + st.character.realmIndex * 3, rng, {
              element: beastElement(st.arts.beast.kind),
            });
            spawnFloatText(`-${res.damage}`, target.x, r.getGroundHeight(target.x, target.y) + 2.0, target.y, 'float-dmg');
            if (res.reaction) {
              spawnFloatText(`${res.reaction.name} -${res.reaction.damage}`, target.x - 0.6, r.getGroundHeight(target.x, target.y) + 2.35, target.y, 'float-crit');
            }
            if (res.killed) {
              spawnFloatText(`击倒 ${target.name}`, target.x, r.getGroundHeight(target.x, target.y) + 2.45, target.y, 'float-info');
              removeEnemyActor(target.id);
            }
          }
        }
        beastSkillTimer -= dt;
        if (beastSkillTimer <= 0) {
          const skill = beastSkillOf(st.arts.beast);
          if (!skill) {
            beastSkillTimer = 1;
          } else {
            const skillTarget = nearestEnemy(combat, { x: px, y: py }, 7);
            if (skillTarget) {
              beastSkillTimer = skill.cooldown;
              const bonus = beastAttackTotal(st);
              const res = damageEnemy(combat, skillTarget, (bonus + st.character.realmIndex * 3) * skill.damageMult, rng, {
                element: beastElement(st.arts.beast.kind),
              });
              applyBeastSkillEffect(skillTarget, skill);
              spawnFloatText(
                `${skill.name} -${res.damage}`,
                skillTarget.x,
                r.getGroundHeight(skillTarget.x, skillTarget.y) + 2.0,
                skillTarget.y,
                'float-dmg',
              );
              if (res.reaction) {
                spawnFloatText(
                  `${res.reaction.name} -${res.reaction.damage}`,
                  skillTarget.x - 0.6,
                  r.getGroundHeight(skillTarget.x, skillTarget.y) + 2.35,
                  skillTarget.y,
                  'float-crit',
                );
              }
              if (res.killed) {
                spawnFloatText(
                  `击倒 ${skillTarget.name}`,
                  skillTarget.x,
                  r.getGroundHeight(skillTarget.x, skillTarget.y) + 2.45,
                  skillTarget.y,
                  'float-info',
                );
                removeEnemyActor(skillTarget.id);
              }
            } else {
              beastSkillTimer = 0.5;
            }
          }
        }
      }
      const t = now / 1000;
      for (const e of combat.enemies) {
        const a = actorMap.get(e.id);
        if (!a || !e.alive) continue;
        const moving = Math.hypot(e.x - a.lastX, e.y - a.lastY) > 0.0005;
        a.lastX = e.x;
        a.lastY = e.y;
        a.handle.rig.group.position.set(e.x, r.getGroundHeight(e.x, e.y), e.y);
        a.handle.rig.group.rotation.y = e.facing;
        a.handle.rig.animate(t, moving);
      }
      updateEnemyBars();
      if (combat.active && allEnemiesDead(combat)) {
        void finishCombat(true);
      }
      // 玩家远远甩开敌人：持续一段时间后脱战
      if (combat.active) {
        const alive = combat.enemies.filter((e) => e.alive);
        const minDist = alive.length > 0 ? Math.min(...alive.map((e) => Math.hypot(e.x - px, e.y - py))) : Infinity;
        if (minDist > ESCAPE_DISTANCE * escapeDistanceFactor(st)) {
          escapeTimer += dt;
          if (escapeTimer >= ESCAPE_HOLD_SEC) {
            void finishCombat(false);
          }
        } else {
          escapeTimer = 0;
        }
      }
    }

    // 探索时随机触发 AI 遭遇（距离驱动，无预写事件）
    if (
      !combat.active &&
      !modalOpen &&
      !actionLock &&
      distanceWalked >= nextEncounterAt &&
      now - lastEncounterAt > ENCOUNTER_COOLDOWN_MS
    ) {
      distanceWalked = 0;
      nextEncounterAt = ENCOUNTER_MIN_DIST + rng.range(0, ENCOUNTER_EXTRA_DIST);
      lastEncounterAt = now;
      void triggerEncounter('你在探索途中感受到一缕不寻常的气息。');
    }

    // HUD 刷新
    if (now - lastHudAt > HUD_INTERVAL_MS && hud) {
      lastHudAt = now;
      const poi = r.nearestPoi(2.2);
      const bx = Math.max(0, Math.min(w.width - 1, Math.floor(px)));
      const by = Math.max(0, Math.min(w.height - 1, Math.floor(py)));
      hud.update(st, {
        location: `【${poi ? poi.name : biomeName(biomeAt(w, bx, by))}】${timeOfDayLabel(hourOfDay(st))} · 坐标 (${bx}, ${by})`,
        prompt:
          poi && !combat.active && !modalOpen
            ? `按 E 与「${poi.name}」互动（${POI_DEFS[poi.kind].label}）`
            : null,
        combat,
        dodgeCooldown: r.getDodgeCooldown(),
      });
    }

    // 自动存档
    if (now - lastSaveAt > SAVE_INTERVAL_MS) {
      lastSaveAt = now;
      saveCurrent(st);
    }
  };

  const startLoop = (): void => {
    lastFrameTime = nowMs();
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(frame);
  };

  const stopLoop = (): void => {
    cancelAnimationFrame(rafId);
    rafId = 0;
  };

  // ---------- 输入 ----------
  const onCanvasMouseDown = (ev: MouseEvent): void => {
    if (!state || !worldRender || modalOpen) return;
    unlockAudio();
    if (ev.button !== 0) return;
    const aim = worldRender.screenToGround(ev.clientX, ev.clientY);
    if (aim) castBasicAt(aim);
  };

  const onContextMenu = (ev: Event): void => {
    ev.preventDefault();
  };

  const onGameKeyDown = (ev: KeyboardEvent): void => {
    if (!state || !worldRender) return;
    unlockAudio();
    const tag = (document.activeElement?.tagName ?? '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (ev.code === 'KeyE' || ev.code === 'KeyF') {
      if (modalOpen || actionLock || combat.active) return;
      const poi = worldRender.nearestPoi(2.0);
      if (poi) {
        ev.preventDefault();
        void enterPoi(poi);
      }
      return;
    }
    if (ev.code === 'KeyG') {
      if (modalOpen || actionLock || combat.active) return;
      ev.preventDefault();
      gatherNearby();
      return;
    }
    if (ev.code === 'KeyB') {
      if (modalOpen || actionLock || combat.active) return;
      ev.preventDefault();
      openArts();
      return;
    }
    if (ev.code === 'KeyT') {
      if (modalOpen || actionLock) return;
      ev.preventDefault();
      openBreakthrough();
      return;
    }
    if (ev.code === 'KeyC') {
      if (modalOpen || actionLock) return;
      ev.preventDefault();
      openCodex();
      return;
    }
    if (ev.code === 'KeyN') {
      if (modalOpen || actionLock || combat.active) return;
      ev.preventDefault();
      openSect();
      return;
    }
    if (modalOpen || actionLock) return;
    if (ev.code === 'Digit1') {
      ev.preventDefault();
      castByKey('spell');
    } else if (ev.code === 'Digit2') {
      ev.preventDefault();
      castByKey('sword');
    } else if (ev.code === 'Digit3') {
      ev.preventDefault();
      castByKey('talisman');
    } else if (ev.code === 'Digit4') {
      ev.preventDefault();
      castByKey('heal');
    } else if (ev.code === 'Digit5') {
      ev.preventDefault();
      castByKey('swordIntent');
    } else if (ev.code === 'Digit6') {
      ev.preventDefault();
      castByKey('swordFly');
    } else if (ev.code === 'Digit7') {
      ev.preventDefault();
      castByKey('custom1');
    } else if (ev.code === 'Digit8') {
      ev.preventDefault();
      castByKey('custom2');
    } else if (ev.code === 'KeyJ') {
      ev.preventDefault();
      const target = nearestEnemy(combat, { x: worldRender.playerX, y: worldRender.playerY }, 9);
      if (target) castBasicAt({ x: target.x, y: target.y });
    }
  };

  // ---------- 界面切换 ----------
  const destroyWorld = (): void => {
    stopLoop();
    for (const [, bar] of enemyBars) bar.wrap.remove();
    enemyBars.clear();
    actorMap.clear();
    if (worldScreen) {
      const canvas = worldScreen.querySelector('#world-canvas');
      if (canvas) {
        canvas.removeEventListener('mousedown', onCanvasMouseDown as EventListener);
        canvas.removeEventListener('contextmenu', onContextMenu as EventListener);
      }
    }
    worldRender?.destroy();
    worldRender = null;
    hud?.destroy();
    hud = null;
    beastActor = null;
    artsWrap = null;
    marketWrap = null;
    sectWrap = null;
    teleportWrap = null;
    goldenWrap = null;
    caveWrap = null;
    worldScreen?.remove();
    worldScreen = null;
    enemyBarLayer = null;
    combat = createCombatState();
    modalOpen = false;
    actionLock = false;
    combatEnding = false;
  };

  const clearScreens = (): void => {
    stopLoop();
    clear(modalLayer);
    if (titleEl) {
      titleEl.remove();
      titleEl = null;
    }
    if (createHandle) {
      createHandle.destroy();
      createHandle.root.remove();
      createHandle = null;
    }
    destroyWorld();
    state = null;
    world = null;
  };

  const showTitle = (): void => {
    clearScreens();
    titleEl = createTitleScreen({
      slots: listSaveSlots(),
      activeSlot: getActiveSlot(),
      meta: loadMeta(),
      onNew: (slot) => {
        pendingCreateSlot = slot ?? findFreeSlot();
        showCreate();
      },
      onContinue: (slot) => {
        const target = slot ?? latestSlot() ?? getActiveSlot();
        const saved = loadGameFromSlot(target);
        if (saved) {
          setActiveSlot(target);
          startWorld(saved, false);
        } else {
          toast.show('尚无前尘可续');
        }
      },
      onDelete: (slot) => {
        deleteSaveSlot(slot);
        toast.show(`已抹去存档 ${slot}`);
        showTitle();
      },
      onSettings: () => openSettings(),
      onLogs: () => openLogs(),
      onAssets: () => openAssets(),
      onReincarnation: () => openReincarnation(),
      onCodex: () => openCodex(),
    });
    appRoot.appendChild(titleEl);
  };

  const showCreate = (): void => {
    clearScreens();
    createHandle = createCreateScreen({
      onBack: () => showTitle(),
      onConfirm: (draft, difficulty) => {
        const slot = pendingCreateSlot ?? findFreeSlot();
        pendingCreateSlot = null;
        setActiveSlot(slot);
        const created = createNewGame(draft, undefined, difficulty);
        // 继承前世已领悟的传承天赋
        const notes = applyLegacyToState(created.state, loadMeta());
        startWorld(created.state, true);
        if (notes.length > 0) {
          toast.show(`轮回传承：${notes.join('；')}`, 4600);
          playSfx('levelup');
        }
      },
      onSettings: () => openSettings(),
    });
    appRoot.appendChild(createHandle.root);
  };

  const persistNow = (): void => {
    if (state) saveCurrent(state);
  };

  const onBeforeUnload = (): void => {
    persistNow();
  };

  function startWorld(st: GameState, isNew: boolean): void {
    clearScreens();
    st.difficulty = normalizeDifficulty(st.difficulty);
    state = st;
    const w: World = generateWorld(st.world.seed, st.world.width, st.world.height);
    // 恢复已探索区域（世界探索状态持久化）
    if (st.exploredMask) decodeExplored(w, st.exploredMask);
    world = w;
    // 进入世界先把当前状态（境界 / 背包 / 法宝）同步进图鉴
    syncMeta(st);
    skills = playerSkills(st.character, st.arts);
    combat = createCombatState();
    rng = createRng((((st.seed ^ (Date.now() & 0x7fffffff)) >>> 0) || 1));
    distanceWalked = 0;
    nextEncounterAt = ENCOUNTER_MIN_DIST + 4;
    lastEncounterAt = nowMs() - ENCOUNTER_COOLDOWN_MS;
    escapeTimer = 0;

    worldScreen = el('div', { className: 'world-screen', attrs: { id: 'world-screen' } });
    appRoot.appendChild(worldScreen);
    const canvas = el('canvas', {
      className: 'world-canvas',
      attrs: { id: 'world-canvas', tabindex: 0 },
    });
    worldScreen.appendChild(canvas);
    worldScreen.appendChild(el('div', { className: 'fx-layer', attrs: { id: 'fx-layer' } }));
    enemyBarLayer = el('div', { className: 'fx-layer', attrs: { id: 'enemy-bars-layer' } });
    worldScreen.appendChild(enemyBarLayer);
    worldScreen.appendChild(el('div', { className: 'player-hit-flash', attrs: { id: 'player-hit-flash' } }));

    try {
      worldRender = new WorldRender({
        canvas,
        world: w,
        appearance: st.character.appearance,
        startX: st.position.x,
        startY: st.position.y,
        labelParent: worldScreen,
      });
    } catch (err) {
      worldScreen.appendChild(
        el('div', {
          className: 'error-box',
          text: `渲染器初始化失败：${err instanceof Error ? err.message : String(err)}`,
        }),
      );
      return;
    }

    hud = createHud({
      root: worldScreen,
      world: w,
      skills,
      handlers: {
        onSkill: (id) => castByKey(id),
        onBasic: () => {
          const target = state ? nearestEnemy(combat, { x: worldRender!.playerX, y: worldRender!.playerY }, 9) : null;
          if (target) castBasicAt({ x: target.x, y: target.y });
        },
        onDodge: () => {
          worldRender?.dodge();
        },
        onOpenMap: () => openMap(),
        onArts: () => openArts(),
        onBreakthrough: () => openBreakthrough(),
        onGoldenFinger: () => openGolden(),
        onSeclusion: () => openSeclusion(),
        onCave: () => openCave(),
        onCodex: () => openCodex(),
        onReincarnation: () => openReincarnation(),
        onSettings: () => openSettings(),
        onLogs: () => openLogs(),
        onAssets: () => openAssets(),
        onSave: () => {
          if (state && saveCurrent(state)) {
            playSfx('click');
            toast.show('已存档');
          }
        },
      },
    });

    canvas.addEventListener('mousedown', onCanvasMouseDown as EventListener);
    canvas.addEventListener('contextmenu', onContextMenu as EventListener);
    window.addEventListener('keydown', onGameKeyDown);
    window.addEventListener('beforeunload', onBeforeUnload);
    // 旧存档补齐百艺状态，并恢复随行灵兽
    ensureArts(st);
    ensureTechniques(st);
    ensureCave(st);
    ensureCultivation(st);
    if (!st.character.goldenFinger || !GOLDEN_FINGERS.some((f) => f.id === st.character.goldenFinger)) {
      const fr = createRng(hashString(`${st.character.name}|${st.character.origin}`));
      st.character.goldenFinger = fr.pick(GOLDEN_FINGERS).id;
      addJournal(st, '天赋金手指', `你觉醒了金手指：${goldenFingerDef(st.character.goldenFinger)?.name ?? ''}。`, 'story');
    }
    if (!st.inventory) st.inventory = {};
    syncBeastActor();

    lastPosX = worldRender.playerX;
    lastPosY = worldRender.playerY;
    lastHudAt = 0;
    lastExploreAt = 0;
    lastSaveAt = nowMs();
    modalOpen = false;
    actionLock = false;
    combatEnding = false;

    if (!runtime.isConfigured()) refreshAiBanner();
    startLoop();
    refreshAiBanner();

    if (isNew) {
      addJournal(
        st,
        '踏入此界',
        `「${st.character.name}」踏入这片未经定稿的修真大陆，前路皆由己择。`,
        'story',
      );
      saveCurrent(st);
      toast.show('WASD 移动 · Q/R 旋转视角 · E 互动 · G 采集 · B 百艺 · N 宗门 · C 图鉴 · T 破境 · 左键/J 普攻 · 1–4 技能', 5200);
      if (!guideSeen()) {
        // 首次踏入此界：先展示新手指引，关闭后再触发开局遭遇
        pendingEncounterAfterGuide = true;
        openGuide();
      } else {
        window.setTimeout(() => {
          if (state === st && !destroyed) {
            void triggerEncounter('你刚踏入此界，四周灵气浮动，前方似有异象。');
          }
        }, 600);
      }
    } else {
      addJournal(st, '重返此界', `你继续「${st.character.name}」的修行旅程。`, 'system');
      toast.show('已继续前尘 · 按 E 与附近地标互动');
    }
  }

  // ---------- 调试钩子（E2E 用，不属于游戏内容） ----------
  const debugApi = {
    version: 'p28',
    getState: () => state,
    getRender: () => (worldRender ? worldRender.getDebug() : null),
    getCombat: () => combat,
    getModal: () => {
      const modal = modalLayer.querySelector('.modal');
      return modal ? modal.id : null;
    },
    getLocks: () => ({ modalOpen, actionLock, combatActive: combat.active }),
    getAiConfigured: () => runtime.isConfigured(),
    getWorldPois: () =>
      world ? world.pois.map((p) => ({ id: p.id, name: p.name, kind: p.kind, x: p.x, y: p.y })) : [],
    forceEncounter: async (trigger?: string): Promise<void> => {
      await triggerEncounter(trigger ?? '你在探索途中感受到一缕不寻常的气息。');
    },
    forcePoi: async (id: string): Promise<void> => {
      if (!world) return;
      const poi = world.pois.find((p) => p.id === id);
      if (!poi) return;
      if (worldRender) worldRender.teleport(poi.x + 0.5, poi.y + 1.8);
      await enterPoi(poi);
    },
    forceCombat: (kinds?: EnemyKind[]): void => {
      if (modalOpen || combat.active) return;
      startCombat(kinds && kinds.length > 0 ? kinds : ['bandit'], '一道杀气逼近，战斗一触即发。');
    },
    spawnBoss: (): void => {
      startCombat(['demonLord'], '虚空裂隙大开，魔君罗睺降临此地！', { boss: true });
    },
    raidTerritory: (): string => {
      if (!state) return '';
      const res = territoryRaidCheck(state, { force: true });
      if (res.ok) saveCurrent(state);
      return res.msg;
    },
    challengeSect: (): string => {
      if (!state) return '';
      const res = sectChallenge(state, { force: true });
      if (res.ok) saveCurrent(state);
      return res.msg;
    },
    teleportToPoi: (id: string): boolean => {
      if (!world || !worldRender) return false;
      const poi = world.pois.find((p) => p.id === id);
      if (!poi) return false;
      worldRender.teleport(poi.x + 0.5, poi.y + 1.8);
      return true;
    },
    openArts: (): boolean => {
      if (!state || modalOpen || combat.active) return false;
      openArts();
      return true;
    },
    openMarket: (): boolean => {
      if (!state || modalOpen || combat.active) return false;
      openMarket();
      return true;
    },
    openSect: (): boolean => {
      if (!state || modalOpen || combat.active) return false;
      openSect();
      return true;
    },
    openTeleport: (poiId: string): boolean => {
      if (!state || modalOpen || combat.active || !world) return false;
      if (!world.pois.some((p) => p.id === poiId && p.kind === 'teleport')) return false;
      openTeleport(poiId);
      return true;
    },
    openCave: (): boolean => {
      if (!state) return false;
      openCave();
      return true;
    },
    setCaveLevel: (level: number): boolean => {
      if (!state) return false;
      const cave = ensureCave(state);
      cave.level = Math.min(3, Math.max(0, Math.floor(level) || 0));
      const want = [1, 2, 3, 4][cave.level];
      while (cave.plots.length < want) cave.plots.push({ crop: null, plantedAt: 0 });
      cave.plots.length = want;
      saveCurrent(state);
      return true;
    },
    openGolden: (): boolean => {
      if (!state || modalOpen || combat.active) return false;
      openGolden(true);
      return true;
    },
    setGoldenFinger: (id: string): boolean => {
      if (!state) return false;
      const def = goldenFingerDef(id);
      if (!def) return false;
      state.character.goldenFinger = def.id;
      saveCurrent(state);
      toast.show(`金手指切换为：${def.name}`);
      return true;
    },
    openSeclusion: (): boolean => {
      if (!state || modalOpen || combat.active) return false;
      openSeclusion(true);
      return true;
    },
    setInnerDemon: (n: number): boolean => {
      if (!state) return false;
      state.character.innerDemon = Math.max(0, Math.min(100, n));
      saveCurrent(state);
      return true;
    },
    openBreakthrough: (): boolean => {
      if (!state || modalOpen) return false;
      openBreakthrough();
      return true;
    },
    openCodex: (): boolean => {
      if (modalOpen) return false;
      openCodex();
      return true;
    },
    openReincarnation: (): boolean => {
      if (modalOpen) return false;
      openReincarnation();
      return true;
    },
    getMeta: (): MetaState => loadMeta(),
    getSlots: (): SaveSlotSummary[] => listSaveSlots(),
    setCultivation: (value: number): boolean => {
      if (!state) return false;
      state.character.cultivation = Math.max(0, value);
      syncMeta(state);
      return true;
    },
    setRealm: (realmIndex: number): boolean => {
      if (!state) return false;
      const idx = Math.max(0, Math.min(9, Math.floor(realmIndex)));
      state.character.realmIndex = idx;
      syncTechniqueStats(state);
      state.character.hp = state.character.maxHp;
      state.character.mp = state.character.maxMp;
      syncMeta(state);
      return true;
    },
    setAge: (years: number): boolean => {
      if (!state) return false;
      state.character.age = Math.max(0, Math.floor(years));
      return true;
    },
    setHour: (hour: number): boolean => {
      if (!state) return false;
      const h = ((hour % 24) + 24) % 24;
      state.playTimeMs = (((h - 6 + 24) % 24) / 24) * 600000;
      if (worldRender) worldRender.setTimeOfDay(((h - 5 + 24) % 24) / 24);
      return true;
    },
    setDifficulty: (id: string): boolean => {
      if (!state) return false;
      state.difficulty = normalizeDifficulty(id);
      saveCurrent(state);
      toast.show(`难度已切换为：${difficultyLabel(state.difficulty)}`);
      return true;
    },
    forceDeath: (cause?: string): boolean => {
      if (!state || deathPending) return false;
      triggerDeath(cause ?? '寿元耗尽，坐化归道');
      return true;
    },
    gatherNearby: (): boolean => {
      if (!state || modalOpen || combat.active) return false;
      gatherNearby();
      return true;
    },
    grantItem: (id: string, count = 1): boolean => {
      if (!state) return false;
      addItem(state, id as ItemId, count);
      saveCurrent(state);
      return true;
    },
    getFxCount: (): number => (worldRender ? worldRender.getFxCount() : 0),
    spawnFx: (kind: string, x: number, y: number, target?: { x: number; y: number }): boolean => {
      if (!worldRender) return false;
      worldRender.spawnFx(kind as never, x, y, target ? { target } : undefined);
      return true;
    },
    punchCamera: (power = 1): boolean => {
      if (!worldRender) return false;
      worldRender.punchCamera(power);
      return true;
    },
    setWeather: (kind: string): boolean => {
      if (!worldRender) return false;
      worldRender.setWeather(kind as never);
      return true;
    },
  };
  window.__wjxxDebug = debugApi;

  // ---------- 启动 ----------
  applyFontScale(loadSettings().fontScale);
  // 首次点击解锁音频并播放 UI 点击音（音效开关在设置中控制）
  const onRootClick = (): void => {
    unlockAudio();
    playSfx('click');
  };
  appRoot.addEventListener('click', onRootClick);
  showTitle();

  return {
    destroy: () => {
      destroyed = true;
      stopLoop();
      window.removeEventListener('keydown', onGameKeyDown);
      window.removeEventListener('beforeunload', onBeforeUnload);
      appRoot.removeEventListener('click', onRootClick);
      clearScreens();
      toast.destroy();
      if (window.__wjxxDebug === debugApi) delete window.__wjxxDebug;
      appRoot.remove();
    },
  };
}
