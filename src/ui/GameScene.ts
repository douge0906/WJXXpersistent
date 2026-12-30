import Phaser from 'phaser';
import {
  acceptSectTask,
  breakthroughChance,
  buyFromShop,
  canBreakthrough,
  combatPlayerAction,
  contributeStones,
  cultivationRate,
  dismissBreakthroughFlash,
  dismissResolution,
  doAction,
  doSectTask,
  endMonth,
  enterGrandExam,
  exchangeSectReward,
  joinSect,
  leaveSect,
  listSectTasks,
  optionAvailable,
  previewReincarnate,
  promoteSect,
  reincarnate,
  resolveEventOption,
  retreat,
  sectExchangeEntries,
  socialize,
  makeBond,
  currentBonds,
  takePill,
  type TurnAction,
} from '../core/engine';
import { ATTR_LABELS, ENERGY_MAX, getRealm, MONTHS_PER_YEAR } from '../core/constants';
import { bondKindLabel, bondAvailable, type BondAction } from '../core/bonds';
import { opinionOf, opinionLabel, latestPlayerMemory } from '../core/player-agency';
import { getTemplate } from '../content/events';
import { getEnding } from '../content/endings';
import { achievementSummary, endingHintText } from '../core/achievements';
import {
  BEAST_BY_ID,
  PILL_BY_ID,
  TECHNIQUE_BY_ID,
  TREASURE_BY_ID,
  shopEntries,
  type ShopKind,
} from '../content/items';
import { canBuy, combatPills } from '../core/items';
import { loadSettings, saveGame } from '../core/save';
import {
  appendCommand,
  checkpointLedger,
  createLedgerFromState,
  stateFingerprint,
  type ReplayCommand,
} from '../core/replay';
import { currentTile, moveTo } from '../core/engine';
import { neighborsOf, TILE_INFO } from '../core/world';
import { factionOf, npcById, npcsAt } from '../core/npc';
import {
  activeSectTask,
  canEnterGrandExam,
  canJoinSect,
  canJoinSectHere,
  nextRankRequirement,
  sectOf,
  sectRankName,
} from '../core/sect';
import { SECTS, type SectDef, type SectTaskDef } from '../content/sects';
import { ENDINGS } from '../content/endings';
import { allocationCost, echoStonesFor, normalizeMeta, MAX_STONES_POINTS, STONES_PER_LEGACY_POINT, type ReincarnationAllocation } from '../core/meta';
import { talentSummary } from '../core/talents';
import type { GameState, WorldTile } from '../core/types';
import { COLORS, HEX, FONT_STACK, FONT_SIZE, GAME_WIDTH, GAME_HEIGHT, setFontScale } from './theme';
import { drawPanel, drawSilk, makeButton, wrapStyle } from './widgets';
import { openSettingsModal, type SettingsModalHandle } from './SettingsModal';
import { playSfx, unlockAudio } from './sfx';
import { fadeIn, flashText, floatText, burstParticles, motionEnabled } from './motion';
import { currentGuideHint } from './guide';

import { openCodexModal, type CodexModalHandle, type CodexTab } from './CodexModal';
import { buildBeatFromEvent, renderBeatOffline } from '../core/narrative';
import { renderBeatOnline } from '../ai/narrator';
import {
  aiPulseApply,
  generateDialogueLine,
  generateWorldNarrative,
  providerFor,
  resolveAiConfig,
  type RuntimeDeps,
} from '../ai/runtime';
import type { AIProvider } from '../ai/providers';
import type { NarrativeProvider } from '../ai/narrator';
import { isProposalId, proposalMetaOf } from '../ai/proposal';
import { planBeat } from '../core/director';

import { activeWorldEvents, effectiveTileQi, tileRegion } from '../core/world-sim';
import { npcFrame, pillFrame, spellFrame, treasureFrame, beastFrame, iconFrame, TILE_XIANXIA_LANDMARK } from './assets';
import { eventCardThemeFor, optionAccent, eventIllustrationFor } from './eventVisuals';

export class GameScene extends Phaser.Scene {
  private state!: GameState;
  private topText!: Phaser.GameObjects.Text;
  private leftText!: Phaser.GameObjects.Text;
  private logText!: Phaser.GameObjects.Text;
  private eventContainer?: Phaser.GameObjects.Container;
  private actionContainer?: Phaser.GameObjects.Container;
  /** 左栏常驻按钮（行囊/坊市） */
  private sideContainer?: Phaser.GameObjects.Container;
  /** 当前打开社交面板的 NPC id（纯 UI 状态，不入存档） */
  private socialNpcId: number | null = null;
  private socialResult: string[] = [];
  /** 当前打开的面板：行囊 / 坊市 / 宗门（纯 UI 状态，不入存档） */
  private panel: 'none' | 'bag' | 'shop' | 'sect' = 'none';
  private shopTab: ShopKind = 'technique';
  private sectTab: 'overview' | 'tasks' | 'exchange' = 'overview';
  private sectLeaveConfirm = false;
  /** 死亡结算里的传承点分配暂存（纯 UI 状态） */
  private reincarnateAlloc: ReincarnationAllocation = {};
  /** 死亡结算里的图鉴页与当前选中结局 */
  private deathShowGallery = false;
  private deathGalleryId: string | null = null;
  /** 天机设置弹窗句柄（纯 UI 状态） */
  private settingsModal?: SettingsModalHandle;
  /** 世界志弹窗句柄（纯 UI 状态） */
  private codexModal?: CodexModalHandle;
  /** 上次 NPC 所在地格（用于行走动画，纯 UI 状态） */
  private prevNpcTile?: Map<number, number>;
  /** 上一次顶栏数值快照（用于变化闪动） */
  private prevTop?: { spiritStones: number; cultivation: number; energy: number };
  /** 上一次战斗快照（用于飘字） */
  /** 上一次突破境界（用于庆祝粒子） */
  private prevRealmId = 0;
  /** P19：AI 推演异步任务防重入（纯 UI 状态） */
  private aiBusy = false;
  private aiLastTurn = -1;
  /** P22：在线叙事异步序号（纯 UI 状态，过期回包丢弃） */
  private narrativeSeq = 0;
  /** P22：在线世界叙事润色文本（纯展示态，不写入存档/指纹） */
  private worldNarrative: string | null = null;

  constructor() {
    super('Game');
  }

  init(data: { state?: GameState }): void {
    if (data?.state) this.state = data.state;
  }

  create(): void {
    setFontScale(loadSettings().fontSize);
    this.settingsModal?.destroy();
    this.settingsModal = undefined;
    this.codexModal?.destroy();
    this.codexModal = undefined;
    this.prevTop = undefined;
    this.prevRealmId = this.state?.character?.realmId ?? 0;
    this.cameras.main.setBackgroundColor(COLORS.bg);
    this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, COLORS.bg);

    // 全屏暖金仙山底图：让整个游戏画面先「入境」，面板改为轻纱浮在山水之上
    if (this.textures.exists('xx_bg_dawn_key')) {
      const backdrop = this.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'xx_bg_dawn_key')
        .setDisplaySize(GAME_WIDTH, GAME_HEIGHT).setAlpha(0.55);
      // 暖光晕染，降低底图对比度，保证文字可读
      this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0xf6e7c8, 0.52);
      const g = this.add.graphics();
      g.fillGradientStyle(0xf8ecd2, 0xf8ecd2, 0xe8d2a8, 0xe8d2a8, 0.72, 0.72, 0.55, 0.55);
      g.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
      if (motionEnabled()) {
        this.tweens.add({ targets: backdrop, alpha: 0.62, duration: 9000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
    }

    // 顶部状态栏：轻纱横条
    drawSilk(this, 12, 8, GAME_WIDTH - 24, 38, { fill: 0x2c1a0c, alpha: 0.80, stroke: COLORS.gold });
    this.topText = this.add.text(26, 20, '', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.textLight,
    });

    // 左栏属性：轻纱竖卷
    drawSilk(this, 12, 54, 240, 558, { fill: 0xfbf3e0, alpha: 0.76 });
    this.leftText = this.add.text(24, 70, '', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.text,
      lineSpacing: 6,
      wordWrap: wrapStyle(216),
    });

    // 中栏（山河画卷）：只铺一层极淡暖纱，山水中轴尽量露出
    this.add.rectangle(614, 334, 700, 556, 0xfbf3e0, 0.30);

    // 右栏日志：轻纱竖卷
    drawSilk(this, 976, 54, 292, 558, { fill: 0xfbf3e0, alpha: 0.72 });
    this.add.text(990, 66, '道 途 见 闻', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.gold,
    }).setFontStyle('bold');
    this.logText = this.add.text(990, 92, '', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.textDim,
      lineSpacing: 4,
      wordWrap: wrapStyle(264),
    });

    // 底部行动栏
    this.actionContainer = this.add.container(0, 0);
    // 左栏常驻按钮
    this.sideContainer = this.add.container(0, 0);

    this.renderAll();

    // 快捷键：空格=继续
    this.input.keyboard?.on('keydown-SPACE', () => {
      if (this.state.breakthroughFlash) {
        this.commit(dismissBreakthroughFlash(this.state), 'dismissBreakthroughFlash');
      }
    });
  }

  /** 统一状态提交口：记录命令与指纹、写盘并重绘（P14 回放账本） */
  private commit(next: GameState, type: string, arg?: ReplayCommand['arg']): void {
    const before = this.state;
    if (next === before) {
      this.renderAll();
      return;
    }
    if (next.seed !== before.seed && !next.replay) {
      // 转世进入新世：以新世开局参数重建本世账本
      next.replay = createLedgerFromState(next);
    } else {
      const base = before.replay ?? createLedgerFromState(before);
      const beforeFp = stateFingerprint(before);
      next.replay = checkpointLedger(appendCommand(base, beforeFp, type, arg), stateFingerprint(next));
    }
    this.state = next;
    saveGame(this.state);
    this.renderAll();
    this.maybeAiPulse();
  }

  /** P22：把 RuntimeDeps 的 AIProvider 适配成只读文本的 NarrativeProvider（不改状态） */
  private onlineNarrative(deps: RuntimeDeps = {}): NarrativeProvider | null {
    const cfg = resolveAiConfig();
    if (!cfg.online) return null;
    const provider: AIProvider = providerFor(deps, this.state);
    if (!provider.online) return null;
    return {
      id: provider.id,
      online: true,
      render: (req) => provider.generate({ system: req.system, user: req.user, maxTokens: req.maxTokens }),
    };
  }

  /** 每回合最多一次在线 AI 推演（仅 online provider 生效；失败静默回落规则） */
  private maybeAiPulse(): void {
    if (this.aiBusy) return;
    const st = this.state;
    if (!st || st.dead || st.phase !== 'playing' || st.breakthroughFlash) return;
    if (this.aiLastTurn === st.turn) return;
    const cfg = loadSettings();
    if (!cfg.aiProposalEnabled || cfg.aiMode === 'rule') return;
    this.aiBusy = true;
    this.aiLastTurn = st.turn;
    const snapshot = st;
    void aiPulseApply(snapshot).then((r) => {
      this.aiBusy = false;
      if (this.state !== snapshot) return;
      if (r.next && r.command) {
        this.commit(r.next, r.command.type, r.command.arg);
        if (r.command.type === 'applyWorldProposal') {
          this.refreshWorldNarrative(r.next);
        }
      } else if (r.kind === 'event' && r.outcome.status === 'ok') {
        this.renderAll();
      }
    }).catch(() => { this.aiBusy = false; });
  }

  /** P22：世界异象入册后在线润色编年史文本（只更新右栏展示态，不改 state） */
  private refreshWorldNarrative(snapshot: GameState): void {
    const chronicle = snapshot.chronicle ?? [];
    const entry = [...chronicle].reverse().find((c) => c.kind === 'event' || c.kind === 'tide' || c.kind === 'faction');
    if (!entry) return;
    const expectedTurn = snapshot.turn;
    const expectedFp = stateFingerprint(snapshot);
    void generateWorldNarrative(snapshot, { kind: entry.kind, title: entry.title, text: entry.text }).then((line) => {
      if (!line) return;
      if (!this.state || this.state.turn !== expectedTurn) return;
      if (stateFingerprint(this.state) !== expectedFp) return;
      this.worldNarrative = `【天机推演】${entry.title}：${line}`;
      this.renderLog();
    });
  }

  private setActionButtons(): void {
    this.actionContainer?.removeAll(true);
    const c = this.actionContainer!;
    if (this.state.dead) return;
    if (this.state.phase === 'event') return;
    if (this.state.breakthroughFlash) return;
    const energy = this.state.energy;
    const noEnergy = energy <= 0;

    const row1: { key: TurnAction; label: string }[] = [
      { key: 'cultivate', label: '打坐修炼' },
      { key: 'rest', label: '静养调息' },
      { key: 'wander', label: '外出游历' },
    ];
    row1.forEach((a, i) => {
      const x = 344 + i * 180;
      const btn = makeButton(this, x, 632, `${a.label} · 1精力`, () => {
        unlockAudio();
        this.commit(doAction(this.state, a.key), 'doAction', a.key);
        playSfx(a.key === 'rest' ? 'success' : 'click');
      }, { width: 160, height: 40, fontSize: FONT_SIZE.sm, disabled: noEnergy, sfx: 'none' });
      c.add(btn);
    });

    // 突破按钮
    if (canBreakthrough(this.state)) {
      const next = getRealm(this.state.character.realmId + 1).name;
      const btn = makeButton(this, 884, 632, `冲击${next} ${Math.round(breakthroughChance(this.state) * 100)}%`, () => {
        unlockAudio();
        this.commit(doAction(this.state, 'breakthrough'), 'doAction', 'breakthrough');
        playSfx('breakthrough');
      }, { width: 160, height: 40, fontSize: FONT_SIZE.sm, fill: 0xb8661c, border: COLORS.orange, color: HEX.textLight, disabled: noEnergy, sfx: 'none' });
      c.add(btn);
    } else {
      const btn = makeButton(this, 884, 632, '修为未满', () => {}, { width: 160, height: 40, fontSize: FONT_SIZE.sm, disabled: true });
      c.add(btn);
    }

    // 第二排：闭关 1/3/10 年 + 结束本月
    const retreats = [1, 3, 10];
    retreats.forEach((y, i) => {
      const x = 344 + i * 180;
      const btn = makeButton(this, x, 684, `闭关 ${y} 年`, () => {
        unlockAudio();
        this.commit(retreat(this.state, y), 'retreat', y);
        playSfx('levelup');
      }, { width: 160, height: 40, fontSize: FONT_SIZE.sm, sfx: 'none' });
      c.add(btn);
    });
    const endBtn = makeButton(this, 884, 684, '结束本月', () => {
      unlockAudio();
      this.commit(endMonth(this.state), 'endMonth');
      playSfx('step');
    }, { width: 160, height: 40, fontSize: FONT_SIZE.sm, border: COLORS.border, color: HEX.text, sfx: 'none' });
    c.add(endBtn);
  }

  private renderAll(): void {
    // 测试钩子：供 E2E 读取真实状态做断言（不参与游戏逻辑）
    (window as unknown as { __wanjie?: { state: GameState; settings: ReturnType<typeof loadSettings> } }).__wanjie = {
      state: this.state,
      settings: loadSettings(),
    };
    this.renderTop();
    this.renderLeft();
    this.renderLog();
    this.renderSide();
    this.eventContainer?.destroy(true);
    this.eventContainer = undefined;
    this.actionContainer?.removeAll(true);
    if (this.state.breakthroughFlash) {
      this.renderBreakthroughFlash();
      return;
    }
    if (this.state.dead) {
      if (this.deathShowGallery) this.renderDeathGallery();
      else this.renderDeath();
      return;
    }
    if (this.state.phase === 'event' && this.state.pendingEvent) {
      this.renderEvent();
      return;
    }
    if (this.state.phase === 'combat' && this.state.pendingCombat) {
      this.renderCombat();
      return;
    }
    if (this.state.lastResolution) {
      this.renderResolution();
      return;
    }
    if (this.panel === 'bag') {
      this.renderBag();
      return;
    }
    if (this.panel === 'shop') {
      this.renderShop();
      return;
    }
    if (this.panel === 'sect') {
      this.renderSect();
      return;
    }
    if (this.socialNpcId !== null && npcById(this.state.npcs, this.socialNpcId)) {
      this.renderSocial();
      return;
    }
    this.renderIdle();
    this.setActionButtons();
    if (this.eventContainer) fadeIn(this, this.eventContainer, 140);
  }

  /** 左栏底部常驻按钮：行囊（随时）/ 坊市（城镇） */
  private renderSide(): void {
    this.sideContainer?.removeAll(true);
    if (this.state.dead) return;
    const c = this.sideContainer!;
    const inTown = currentTile(this.state)?.type === 'town';
    const busy = this.state.phase === 'event' || this.state.phase === 'combat' || Boolean(this.state.breakthroughFlash);
    const bag = makeButton(this, 52, 600, '行囊', () => {
      this.panel = this.panel === 'bag' ? 'none' : 'bag';
      this.renderAll();
    }, { width: 72, height: 28, fontSize: FONT_SIZE.sm, disabled: busy, border: COLORS.border, color: HEX.text, fill: 0xf7efdb });
    c.add(bag);
    const hasSect = Boolean(this.state.character.sectId);
    const sectBtn = makeButton(this, 124, 600, '宗门', () => {
      this.panel = this.panel === 'sect' ? 'none' : 'sect';
      this.sectLeaveConfirm = false;
      this.renderAll();
    }, { width: 72, height: 28, fontSize: FONT_SIZE.sm, disabled: busy, border: hasSect ? COLORS.gold : COLORS.border, color: hasSect ? HEX.gold : HEX.text, fill: hasSect ? 0xe8d4aa : 0xf7efdb });
    c.add(sectBtn);
    const shop = makeButton(this, 196, 600, '坊市', () => {
      if (!inTown) return;
      this.panel = this.panel === 'shop' ? 'none' : 'shop';
      this.renderAll();
    }, { width: 72, height: 28, fontSize: FONT_SIZE.sm, disabled: busy || !inTown, border: COLORS.gold, color: HEX.gold, fill: 0xe8d4aa });
    c.add(shop);
    const settingsBtn = makeButton(this, 52, 536, '设置', () => {
      this.openSettingsFromGame();
    }, { width: 72, height: 24, fontSize: FONT_SIZE.sm, border: COLORS.border, color: HEX.textDim, fill: 0xf7efdb });
    c.add(settingsBtn);
    const codexBtn = makeButton(this, 124, 536, '世界', () => {
      this.openCodexFromGame('chronicle');
    }, { width: 72, height: 24, fontSize: FONT_SIZE.sm, border: COLORS.border, color: HEX.textDim, fill: 0xf7efdb });
    c.add(codexBtn);
  }

  /** 游戏内打开天机设置：修改即时生效，关闭后重绘 */
  private openSettingsFromGame(): void {
    if (this.settingsModal) return;
    this.settingsModal = openSettingsModal(this, {
      onClose: () => {
        this.settingsModal = undefined;
        this.renderAll();
      },
      onChanged: () => {
        this.renderAll();
      },
    });
  }

  /** 游戏内打开世界志：年鉴/市井/人物 */
  private openCodexFromGame(tab: CodexTab): void {
    if (this.codexModal) return;
    this.codexModal = openCodexModal(this, this.state, tab, () => {
      this.codexModal = undefined;
    });
  }

  private renderTop(): void {
    const c = this.state.character;
    const realm = getRealm(c.realmId);
    const energyDots = '●'.repeat(this.state.energy) + '○'.repeat(Math.max(0, ENERGY_MAX - this.state.energy));
    const parts = [
      `${c.name}·${c.origin}`,
      `${realm.name}境`,
      `${c.age}岁 ${this.state.month}月`,
      `灵石 ${c.spiritStones}`,
      `心魔 ${c.heartDemon}`,
      `修为 ${c.cultivation}/${realm.cultivationNeeded}`,
      `精力 ${this.state.energy}/${ENERGY_MAX} ${energyDots}`,
    ];
    const settings = loadSettings();
    if (settings.showSeed) parts.push(`种子 ${this.state.seed}`);
    this.topText.setText(parts.join('  |  '));
    const prev = this.prevTop;
    if (prev && (prev.spiritStones !== c.spiritStones || prev.cultivation !== c.cultivation || prev.energy !== this.state.energy)) {
      flashText(this, this.topText, HEX.gold, 220);
    }
    this.prevTop = { spiritStones: c.spiritStones, cultivation: c.cultivation, energy: this.state.energy };
  }

  private renderLeft(): void {
    const c = this.state.character;
    const realm = getRealm(c.realmId);
    const lines = [
      `【命格】`,
      `灵根  ${c.spiritRoot.name}（×${c.spiritRoot.speed}）`,
      `出身  ${c.origin}`,
      ``,
      `【四维】`,
      `悟性 ${c.attributes.comprehension}    根骨 ${c.attributes.physique}`,
      `气运 ${c.attributes.luck}    心境 ${c.attributes.mood}`,
      ``,
      `【状态】`,
      `气血 ${c.hp}/${c.maxHp}`,
      `心魔 ${c.heartDemon}/100`,
      `因果 ${c.karma}`,
      ``,
      `【修行】`,
      `境界  ${realm.name}${realm.stages > 1 ? ' · 第' + c.stage + '层' : ''}`,
      `效率  ×${cultivationRate(this.state).toFixed(2)}`,
    ];
    const meta = normalizeMeta(this.state.meta);
    if (meta.lives > 1 || (c.talents ?? []).length > 0) {
      lines.push('', `第 ${meta.lives} 世　天赋：${talentSummary(c.talents)}`);
    }
    const mySect = sectOf(c.sectId);
    if (mySect) {
      const bonds = currentBonds(this.state);
      if (bonds.length > 0) {
        lines.push('', '【情缘】');
        for (const bond of bonds) {
          const p = npcById(this.state.npcs, bond.npcId);
          if (p) lines.push(`${bondKindLabel(bond.kind)} · ${p.name}`);
        }
      }
      lines.push('', '【宗门】');
      lines.push(`${mySect.name} · ${sectRankName(mySect, c.sectRank)}`);
      lines.push(`贡献 ${c.sectContribution}`);
    }
    if (canBreakthrough(this.state)) {
      lines.push('', `★ 修为已满，可冲击${getRealm(c.realmId + 1).name}`);
      lines.push(`成功率 ${Math.round(breakthroughChance(this.state) * 100)}%`);
    } else if (c.realmId < 9) {
      lines.push('', `下一境  ${getRealm(c.realmId + 1).name}`);
    }
    this.leftText.setText(lines.join('\n'));
  }

  private renderLog(): void {
    const logs = this.state.logs.slice(-12).reverse();
    const lines = logs.map((l) => `· ${l.text}`);
    if (this.worldNarrative) lines.unshift(this.worldNarrative);
    this.logText.setText(lines.join('\n'));
  }

  private renderIdle(): void {
    const c = this.add.container(0, 0);
    this.eventContainer = c;
    const tile = currentTile(this.state);
    const info = tile ? TILE_INFO[tile.type] : null;
    this.renderMap(c);

    // 标题与灵潮行绘在地图底图之上，避免被底图盖住
    const head = tile ? `${tile.name} · ${info?.label ?? ''}   灵气 ${tile.qi}   危险 ${tile.danger}` : '云 海 静 坐';
    c.add(this.add.text(614, 82, head, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.md,
      color: HEX.gold,
      stroke: '#fbf3e2',
      strokeThickness: 4,
    }).setOrigin(0.5));

    const actives = activeWorldEvents(this.state);
    const worldLine = actives.length > 0
      ? `异象：${actives.slice(0, 3).map((e) => `${e.title}（至第${e.endsTurn ?? '?'}月）`).join(' · ')}`
      : `${tile ? `本格灵气实效 ×${effectiveTileQi(this.state, tile).toFixed(2)}` : ''}`;
    if (worldLine) {
      c.add(this.add.text(614, 102, worldLine, {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: actives.length > 0 ? HEX.orange : HEX.textDim,
      }).setOrigin(0.5));
    }

    // 底部信息条：浅宣纸衬底，避免日志/NPC/提示直接压在山水上（下移让出第四行地标）
    c.add(this.add.rectangle(614, 561, 676, 98, 0xf7efdb, 0.90).setOrigin(0.5, 0.5));
    c.add(this.add.rectangle(614, 512, 676, 1, COLORS.gold, 0.45));

    const recent = this.state.logs.slice(-1).reverse().map((l) => `· ${l.text}`).join('\n');
    if (recent) {
      c.add(this.add.text(306, 520, recent, {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: HEX.textDim,
        wordWrap: wrapStyle(616),
      }));
    }

    const hint = currentGuideHint(this.state);
    if (hint) {
      c.add(this.add.text(614, 602, hint.text, {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: hint.tone === 'gold' ? HEX.gold : HEX.textDim,
      }).setOrigin(0.5));
    }

    // 此地人物栏：地图下方一排 NPC 标签，点击打开社交面板
    const here = npcsAt(this.state.npcs, this.state.pos).slice(0, 4);
    if (here.length > 0) {
      c.add(this.add.text(306, 545, '此地人物', {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: HEX.gold,
      }));
      here.forEach((npc, i) => {
        const x = 306 + i * 146;
        const chip = makeButton(this, x + 70, 574, `${npc.name}·${npc.role}`, () => {
          this.socialNpcId = npc.id;
          this.socialResult = [];
          this.renderAll();
        }, { width: 138, height: 26, fontSize: FONT_SIZE.sm, border: COLORS.border, color: HEX.text, fill: 0xf7efdb });
        c.add(chip);
      });
    } else {
      c.add(this.add.text(614, 566, '点击相邻地格移动（耗 1 精力）；点击脚下地格可在此游历。', {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: HEX.textDim,
      }).setOrigin(0.5));
    }
  }

  private renderMap(c: Phaser.GameObjects.Container): void {
    const world = this.state.world ?? [];
    if (world.length === 0) return;
    // 青绿水墨仙山底图：满铺中栏，地标像仙岛一样浮在山水之上
    const bgKey = this.textures.exists('xx_bg_world_map') ? 'xx_bg_world_map' : 'xx_bg_world_map_night';
    if (this.textures.exists(bgKey)) {
      c.add(this.add.image(614, 366, bgKey).setDisplaySize(676, 522).setAlpha(0.98));
      // 暖纱罩一层，把细节压柔，让前景地标跳出来
      c.add(this.add.rectangle(614, 366, 676, 522, 0xfbf0d6, 0.14));
      // 顶部留白渐变，给地名标题让出天空
      const sky = this.add.graphics();
      sky.fillGradientStyle(0xfbf0d6, 0xfbf0d6, 0xfbf0d6, 0xfbf0d6, 0.92, 0.92, 0.0, 0.0);
      sky.fillRect(276, 56, 676, 60);
      // 底部压暗渐变，让操作提示区更安静
      sky.fillGradientStyle(0x3a2a14, 0x3a2a14, 0x3a2a14, 0x3a2a14, 0.0, 0.0, 0.30, 0.30);
      sky.fillRect(276, 470, 676, 118);
      c.add(sky);
    }
    const g = this.add.graphics();
    c.add(g);
    const hoverG = this.add.graphics();
    c.add(hoverG);
    const cellW = 96;
    const cellH = 92;
    const gap = 8;
    const x0 = 306;
    const y0 = 112;
    const adjacent = new Set(neighborsOf(world, this.state.pos));
    const canAct = this.state.energy > 0 && !this.state.dead && this.state.phase === 'playing';
    const nextNpcTiles = new Map<number, number>();
    const npcLayer = this.add.container(0, 0);

    // 先画当前位置到相邻格的引路虚线（在底图上、地标下）
    const curTile = world.find((t) => t.id === this.state.pos);
    if (curTile && canAct) {
      const cx0 = x0 + curTile.x * (cellW + gap) + cellW / 2;
      const cy0 = y0 + curTile.y * (cellH + gap) + cellH / 2;
      for (const nbId of adjacent) {
        if (nbId === curTile.id) continue;
        const nb = world.find((w) => w.id === nbId);
        if (!nb) continue;
        const cx1 = x0 + nb.x * (cellW + gap) + cellW / 2;
        const cy1 = y0 + nb.y * (cellH + gap) + cellH / 2;
        const steps = 14;
        for (let i = 2; i < steps - 1; i += 2) {
          const px = cx0 + ((cx1 - cx0) * i) / steps;
          const py = cy0 + ((cy1 - cy0) * i) / steps;
          g.fillStyle(0xa26a1e, 0.42);
          g.fillCircle(px, py, 1.6);
        }
      }
    }

    for (const t of world) {
      const cx = x0 + t.x * (cellW + gap);
      const cy = y0 + t.y * (cellH + gap);
      const midX = cx + cellW / 2;
      const midY = cy + cellH / 2;
      const isHere = t.id === this.state.pos;
      const isNeighbor = adjacent.has(t.id);

      // ── 云台：椭圆形云气底座 + 轻投影，让地标浮在山水上，而不是压在格子里 ──
      const pedestalA = isHere ? 0.92 : isNeighbor ? 0.72 : 0.46;
      g.fillStyle(0x6b5232, 0.16 * pedestalA);
      g.fillEllipse(midX + 1, cy + cellH - 18, 76, 18);
      g.fillStyle(0xfff8ea, 0.80 * pedestalA);
      g.fillEllipse(midX, cy + cellH - 22, 74, 20);
      g.fillStyle(0xffffff, 0.45 * pedestalA);
      g.fillEllipse(midX - 4, cy + cellH - 25, 46, 10);
      // 云台边缘：细金线
      g.lineStyle(1, isHere ? COLORS.gold : 0xb99a6a, isHere ? 0.9 : 0.45 * pedestalA);
      g.strokeEllipse(midX, cy + cellH - 22, 74, 20);

      // 当前格：脚下金色光晕与环
      if (isHere) {
        g.fillStyle(0xffd27a, 0.22);
        g.fillCircle(midX, cy + 40, 40);
        g.fillStyle(0xffd27a, 0.16);
        g.fillCircle(midX, cy + 40, 30);
        g.lineStyle(2.5, COLORS.gold, 0.95);
        g.strokeCircle(midX, cy + 40, 36);
        if (motionEnabled()) {
          const ring = this.add.circle(midX, cy + 40 - 22, 40).setStrokeStyle(2, COLORS.goldBright ?? 0xf5d27a, 0.8);
          ring.setFillStyle();
          c.add(ring);
          this.tweens.add({ targets: ring, scale: 1.22, alpha: 0, duration: 1800, repeat: -1, ease: 'Sine.easeOut' });
        }
      } else if (isNeighbor && canAct) {
        g.lineStyle(1.5, 0xc99b4a, 0.55 + 0.25 * Math.sin(this.state.turn + t.x + t.y));
        g.strokeEllipse(midX, cy + cellH - 22, 82, 24);
      }

      // 地标：原创仙侠像素地标（美术资源缺失时退回矢量图形）
      const xxLm = TILE_XIANXIA_LANDMARK[t.type];
      const landW = isHere ? 72 : isNeighbor ? 64 : 52;
      const landY = cy + 34;
      if (xxLm && this.textures.exists(xxLm)) {
        const spr = this.add.image(midX, landY, xxLm).setOrigin(0.5, 0.5).setDisplaySize(landW, landW).setDepth(1);
        if (!isHere && !isNeighbor) spr.setAlpha(0.72);
        if (motionEnabled()) {
          if (t.type === 'sect' || t.type === 'secret' || t.type === 'spirit') {
            this.tweens.add({ targets: spr, alpha: 0.74, duration: 1400 + (t.x + t.y) * 90, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
          } else {
            this.tweens.add({ targets: spr, y: landY - 3, duration: 1900 + ((t.x * 3 + t.y * 5) % 7) * 160, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
          }
        }
        c.add(spr);
      } else {
        this.drawTileGlyph(g, t, midX, landY);
      }

      // 灵气潮汐：涨潮青环
      const regionTide = (this.state.qiTides ?? []).find((q) => q.regionId === tileRegion(t));
      if (regionTide && regionTide.phase === 'flow') {
        g.lineStyle(1.5, 0x3f8fa8, 0.7);
        g.strokeEllipse(midX, cy + cellH - 22, 80, 24);
      }

      // 灵气小玉点（右上）/ 危险赤点（左上）：只给可达的格子点亮，其余淡化
      const dotA = isHere || isNeighbor ? 0.88 : 0.34;
      for (let i = 0; i < t.qi; i++) {
        g.fillStyle(0x1f7a68, dotA);
        g.fillCircle(midX + 30 - i * 7, cy + 10, 2.0);
      }
      for (let i = 0; i < t.danger; i++) {
        g.fillStyle(0xb03a2a, dotA);
        g.fillCircle(midX - 30 + i * 7, cy + 10, 2.0);
      }

      // 玩家所在格：像素主角精灵（行走动画）
      if (isHere && this.textures.exists('px_hero_walk')) {
        const hero = this.add.sprite(cx + 20, cy + cellH - 10, 'px_hero_walk', 'walk_0').setOrigin(0.5, 1);
        hero.setDepth(3);
        if (this.anims.exists('hero-walk-down')) hero.play('hero-walk-down');
        c.add(hero);
      }
      // NPC 小像：站在云台右侧，位置变化时 tween 平滑移动
      const hereNpcs = npcsAt(this.state.npcs, t.id).slice(0, 3);
      hereNpcs.forEach((npc, idx) => {
        nextNpcTiles.set(npc.id, t.id);
        const oldTileId = this.prevNpcTile?.get(npc.id);
        const oldTile = oldTileId !== undefined ? world.find((w) => w.id === oldTileId) : undefined;
        const targetX = cx + cellW - 16 - idx * 13;
        const targetY = cy + cellH - 14;
        const startX = oldTile ? x0 + oldTile.x * (cellW + gap) + cellW - 16 - idx * 13 : targetX;
        const startY = oldTile ? y0 + oldTile.y * (cellH + gap) + cellH - 16 : targetY;
        const spr = this.add.image(startX, startY, 'px_npc', npcFrame(npc.role, npc.id))
          .setOrigin(0.5, 1)
          .setDisplaySize(16, 16)
          .setDepth(2);
        npcLayer.add(spr);
        if (oldTile && oldTile.id !== t.id) {
          this.tweens.add({ targets: spr, x: targetX, y: targetY, duration: 260, ease: 'Sine.easeInOut' });
        }
      });

      // 地名：暖纸底小签 + 墨字（不再是大白块）
      const nameW = hereNpcs.length > 0 ? cellW - 30 : Math.min(cellW - 8, 16 + t.name.length * 12);
      const nameCx = hereNpcs.length > 0 ? cx + 8 + nameW / 2 : midX;
      const tagY = cy + cellH - 8;
      g.fillStyle(0xfff8e8, isHere ? 0.92 : 0.72);
      g.fillRoundedRect(nameCx - nameW / 2, tagY - 9, nameW, 17, 8);
      g.lineStyle(1, isHere ? COLORS.gold : COLORS.border, isHere ? 0.9 : 0.45);
      g.strokeRoundedRect(nameCx - nameW / 2, tagY - 9, nameW, 17, 8);
      c.add(this.add.text(nameCx, tagY, t.name, {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: isHere ? '#8a4a10' : HEX.text,
        fontStyle: isHere ? 'bold' : 'normal',
      }).setOrigin(0.5));

      if (isHere || isNeighbor) {
        const zone = this.add.rectangle(midX, midY, cellW, cellH, 0xffffff, 0.001);
        if (canAct) {
          zone.setInteractive({ useHandCursor: true });
          zone.on('pointerover', () => {
            hoverG.clear();
            hoverG.lineStyle(2, COLORS.orange, 0.9);
            hoverG.strokeRoundedRect(cx + 4, cy + 2, cellW - 8, cellH - 6, 14);
            hoverG.fillStyle(0xffd27a, 0.10);
            hoverG.fillRoundedRect(cx + 4, cy + 2, cellW - 8, cellH - 6, 14);
          });
          zone.on('pointerout', () => hoverG.clear());
          zone.on('pointerdown', () => {
            this.socialNpcId = null;
            unlockAudio();
            if (isHere) {
              this.commit(doAction(this.state, 'wander'), 'doAction', 'wander');
              playSfx('click');
            } else {
              this.commit(moveTo(this.state, t.id), 'moveTo', t.id);
              playSfx('step');
            }
          });
        }
        c.add(zone);
      }
    }
    c.add(npcLayer);
    this.prevNpcTile = nextNpcTiles;
  }

  private drawTileGlyph(g: Phaser.GameObjects.Graphics, t: WorldTile, cx: number, cy: number): void {
    switch (t.type) {
      case 'town':
        g.fillStyle(0xd9b06a, 1);
        g.fillRect(cx - 14, cy - 4, 28, 12);
        g.fillStyle(0x8a5a2b, 1);
        g.fillTriangle(cx - 18, cy - 4, cx, cy - 16, cx + 18, cy - 4);
        break;
      case 'village':
        g.fillStyle(0xb99a6a, 1);
        g.fillRect(cx - 10, cy - 2, 20, 10);
        g.fillStyle(0x7a5a3a, 1);
        g.fillTriangle(cx - 13, cy - 2, cx, cy - 12, cx + 13, cy - 2);
        break;
      case 'sect':
        g.fillStyle(0x9ecbff, 1);
        g.fillRect(cx - 12, cy - 2, 24, 10);
        g.fillRect(cx - 8, cy - 12, 16, 10);
        g.fillTriangle(cx - 12, cy - 12, cx, cy - 20, cx + 12, cy - 12);
        break;
      case 'spirit':
        g.fillStyle(0x7fe3d8, 1);
        g.fillTriangle(cx, cy - 16, cx - 8, cy + 6, cx + 8, cy + 6);
        g.fillStyle(0xffffff, 0.85);
        g.fillCircle(cx, cy - 2, 3);
        break;
      case 'herb':
        g.fillStyle(0x7cc47f, 1);
        g.fillTriangle(cx - 12, cy + 8, cx - 2, cy - 12, cx + 2, cy + 8);
        g.fillTriangle(cx - 2, cy + 8, cx + 8, cy - 8, cx + 14, cy + 8);
        break;
      case 'secret':
        g.lineStyle(2, 0xd0a8ff, 1);
        g.strokeCircle(cx, cy, 13);
        g.fillStyle(0x2a1a3f, 1);
        g.fillCircle(cx, cy, 8);
        g.fillStyle(0xd0a8ff, 1);
        g.fillCircle(cx, cy, 3);
        break;
      case 'river':
        g.lineStyle(2, 0x7fb0e0, 1);
        g.beginPath();
        g.moveTo(cx - 16, cy - 4);
        g.lineTo(cx - 6, cy - 10);
        g.lineTo(cx + 4, cy - 4);
        g.lineTo(cx + 14, cy - 10);
        g.strokePath();
        g.beginPath();
        g.moveTo(cx - 16, cy + 4);
        g.lineTo(cx - 6, cy - 2);
        g.lineTo(cx + 4, cy + 4);
        g.lineTo(cx + 14, cy - 2);
        g.strokePath();
        break;
      case 'wild':
        g.fillStyle(0x6b7488, 1);
        g.fillTriangle(cx - 16, cy + 8, cx - 4, cy - 14, cx + 8, cy + 8);
        g.fillStyle(0x4d5568, 1);
        g.fillTriangle(cx - 2, cy + 8, cx + 10, cy - 8, cx + 20, cy + 8);
        break;
    }
  }


  private renderBag(): void {
    const c = this.add.container(0, 0);
    this.eventContainer = c;
    const box = drawPanel(this, 300, 80, 628, 508, { fill: COLORS.panel, alpha: 0.96 });
    c.add(box);
    const ch = this.state.character;
    c.add(this.add.text(324, 96, `行 囊 · 灵石 ${ch.spiritStones}`, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.md,
      color: HEX.gold,
    }));
    const lines: string[] = [];
    lines.push(`法诀：${ch.techniques.length ? ch.techniques.map((id) => `${TECHNIQUE_BY_ID[id]?.name ?? id}（${TECHNIQUE_BY_ID[id]?.grade ?? '?'}）`).join('、') : '无'}`);
    lines.push(`灵宝：${ch.treasures.length ? ch.treasures.map((id) => `${TREASURE_BY_ID[id]?.name ?? id}（${TREASURE_BY_ID[id]?.grade ?? '?'}）`).join('、') : '无'}`);
    lines.push(`灵兽：${ch.spiritBeast ? (BEAST_BY_ID[ch.spiritBeast]?.name ?? ch.spiritBeast) : '无'}`);
    lines.push(`气血：${ch.hp}/${ch.maxHp}`);
    c.add(this.add.text(324, 140, lines.join('\n'), {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.text,
      lineSpacing: 6,
      wordWrap: wrapStyle(580),
    }));

    // 丹药列表 + 服用按钮
    const pillIds = Object.keys(ch.pills ?? {}).filter((id) => (ch.pills[id] ?? 0) > 0);
    c.add(this.add.text(324, 250, '丹 药（战斗用丹在战斗中服用）', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.gold,
    }));
    if (pillIds.length === 0) {
      c.add(this.add.text(324, 280, '· 尚无丹药。可在城镇坊市购买。', {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: HEX.textDim,
      }));
    }
    pillIds.slice(0, 5).forEach((pid, i) => {
      const def = PILL_BY_ID[pid];
      if (!def) return;
      const y = 286 + i * 46;
      if (this.textures.exists('px_pills')) {
        c.add(this.add.image(342, y + 16, 'px_pills', pillFrame(pid)).setDisplaySize(28, 28));
      }
      c.add(this.add.text(368, y + 6, `${def.name} ×${ch.pills[pid]}  ${def.description}`, {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: HEX.text,
      }));
      if (def.use !== 'combat') {
        const btn = makeButton(this, 840, y + 16, '服 用', () => {
          this.commit(takePill(this.state, pid), 'takePill', pid);
        }, { width: 90, height: 30, fontSize: FONT_SIZE.sm });
        c.add(btn);
      }
    });

    const leave = makeButton(this, 560, 548, '离 开', () => {
      this.panel = 'none';
      this.renderAll();
    }, { width: 160, height: 36, fontSize: FONT_SIZE.sm, border: COLORS.border, color: HEX.text });
    c.add(leave);
  }

  private renderShop(): void {
    const c = this.add.container(0, 0);
    this.eventContainer = c;
    const box = drawPanel(this, 300, 80, 628, 508, { fill: COLORS.panel, alpha: 0.96 });
    c.add(box);
    const ch = this.state.character;
    c.add(this.add.text(324, 94, `坊 市 · 灵石 ${ch.spiritStones}`, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.md,
      color: HEX.gold,
    }));
    const tabs: { key: ShopKind; label: string }[] = [
      { key: 'technique', label: '法诀' },
      { key: 'treasure', label: '灵宝' },
      { key: 'beast', label: '灵兽' },
      { key: 'pill', label: '丹药' },
    ];
    tabs.forEach((t, i) => {
      const active = this.shopTab === t.key;
      const btn = makeButton(this, 392 + i * 110, 138, t.label, () => {
        this.shopTab = t.key;
        this.renderAll();
      }, { width: 96, height: 28, fontSize: FONT_SIZE.sm, border: active ? COLORS.gold : COLORS.border, color: active ? HEX.gold : HEX.textDim, fill: active ? 0xe8d4aa : 0xf7efdb });
      c.add(btn);
    });

    const entries = shopEntries().filter((e) => e.kind === this.shopTab);
    entries.forEach((e, i) => {
      const y = 170 + i * 42;
      const chk = canBuy(this.state, e);
      const owned = chk.reason === '已拥有';
      const iconKey = e.kind === 'technique' ? 'px_spells' : e.kind === 'treasure' ? 'px_treasures' : e.kind === 'beast' ? 'px_beasts' : 'px_pills';
      const iconFrame = e.kind === 'technique' ? spellFrame(e.id) : e.kind === 'treasure' ? treasureFrame(e.id) : e.kind === 'beast' ? beastFrame(e.id) : pillFrame(e.id);
      if (this.textures.exists(iconKey)) {
        c.add(this.add.image(340, y + 16, iconKey, iconFrame).setDisplaySize(30, 30));
      }
      c.add(this.add.text(368, y + 4, `${e.name}（${e.grade}）`, {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: owned ? HEX.textDim : HEX.text,
      }));
      c.add(this.add.text(368, y + 20, e.description, {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: HEX.textDim,
      }));
      const btn = makeButton(this, 850, y + 14, owned ? '已拥有' : `${e.price} 灵石`, () => {
        this.commit(buyFromShop(this.state, e.id), 'buyFromShop', e.id);
      }, { width: 108, height: 28, fontSize: FONT_SIZE.sm, disabled: !chk.ok });
      c.add(btn);
    });
    if (entries.length === 0) {
      c.add(this.add.text(324, 180, '此处无货。', { fontFamily: FONT_STACK, fontSize: FONT_SIZE.sm, color: HEX.textDim }));
    }

    const leave = makeButton(this, 560, 548, '离 开', () => {
      this.panel = 'none';
      this.renderAll();
    }, { width: 160, height: 36, fontSize: FONT_SIZE.sm, border: COLORS.border, color: HEX.text });
    c.add(leave);
  }

  // ── 宗门面板（P6）──────────────────────────────────────────

  private sectEntryName(entry: { kind: string; itemId?: string; stones?: number }): string {
    if (entry.kind === 'stones') return `${entry.stones ?? 20} 灵石`;
    if (entry.kind === 'technique') return TECHNIQUE_BY_ID[entry.itemId ?? '']?.name ?? entry.itemId ?? '法诀';
    if (entry.kind === 'treasure') return TREASURE_BY_ID[entry.itemId ?? '']?.name ?? entry.itemId ?? '灵宝';
    if (entry.kind === 'pill') return PILL_BY_ID[entry.itemId ?? '']?.name ?? entry.itemId ?? '丹药';
    return entry.itemId ?? '物品';
  }

  private sectEntryKindLabel(kind: string): string {
    switch (kind) {
      case 'technique': return '法诀';
      case 'treasure': return '灵宝';
      case 'pill': return '丹药';
      case 'stones': return '灵石';
      default: return '物品';
    }
  }

  private joinReqText(sd: SectDef): string {
    const parts: string[] = [];
    const r = sd.joinRequirement;
    if (r.minRealm) parts.push(`${getRealm(r.minRealm).name}境`);
    if (r.minAttr) {
      for (const [k, v] of Object.entries(r.minAttr)) {
        parts.push(`${ATTR_LABELS[k as keyof typeof ATTR_LABELS] ?? k}≥${v}`);
      }
    }
    if (r.minStones) parts.push(`灵石≥${r.minStones}`);
    return parts.length ? parts.join(' / ') : '无门槛';
  }

  private taskRewardText(def: SectTaskDef, success: boolean): string {
    const out: { contribution: number; stones?: number; cultivation?: number; mood?: number; hp?: number } = success ? def.success : def.failure;
    const parts: string[] = [];
    if (out.contribution) parts.push(`贡献+${out.contribution}`);
    if (out.stones) parts.push(`灵石+${out.stones}`);
    if (out.cultivation) parts.push(`修为+${out.cultivation}`);
    if (out.mood) parts.push(`心境+${out.mood}`);
    if (out.hp) parts.push(`气血${out.hp}`);
    return parts.join(' ') || '无';
  }

  private renderSect(): void {
    const c = this.add.container(0, 0);
    this.eventContainer = c;
    const box = drawPanel(this, 300, 80, 628, 508, { fill: COLORS.panel, alpha: 0.96 });
    c.add(box);
    const ch = this.state.character;
    const sect = sectOf(ch.sectId);

    if (!sect) {
      c.add(this.add.text(324, 94, '宗 门 · 未入宗', {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.md,
        color: HEX.gold,
      }));
      c.add(this.add.text(324, 128, '择一宗门拜入：需身处对应山门（或城镇/村落），并满足入门要求。', {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: HEX.textDim,
      }));
      const energyOk = this.state.energy >= 1;
      SECTS.forEach((sd, i) => {
        const y = 158 + i * 74;
        const req = canJoinSect(this.state, sd.id);
        const here = canJoinSectHere(this.state, sd.id);
        c.add(this.add.text(324, y, `${sd.name}  ${this.joinReqText(sd)}`, {
          fontFamily: FONT_STACK,
          fontSize: FONT_SIZE.sm,
          color: req.ok && here ? HEX.gold : HEX.text,
        }));
        c.add(this.add.text(324, y + 18, sd.description, {
          fontFamily: FONT_STACK,
          fontSize: FONT_SIZE.sm,
          color: HEX.textDim,
          wordWrap: wrapStyle(500),
        }));
        let reason = '';
        if (!req.ok) reason = req.reason;
        else if (!here) reason = '需至山门/城镇';
        else if (!energyOk) reason = '精力不足';
        const canJoin = req.ok && here && energyOk;
        const btn = makeButton(this, 850, y + 24, canJoin ? '拜 入' : reason, () => {
          this.sectTab = 'overview';
          this.sectLeaveConfirm = false;
          this.commit(joinSect(this.state, sd.id), 'joinSect', sd.id);
        }, { width: 120, height: 32, fontSize: FONT_SIZE.sm, disabled: !canJoin });
        c.add(btn);
      });
      const leave = makeButton(this, 560, 548, '离 开', () => {
        this.panel = 'none';
        this.renderAll();
      }, { width: 160, height: 36, fontSize: FONT_SIZE.sm, border: COLORS.border, color: HEX.text });
      c.add(leave);
      return;
    }

    const rankName = sectRankName(sect, ch.sectRank);
    const ss = this.state.sectState;
    c.add(this.add.text(324, 94, `宗 门 · ${sect.name} · ${rankName}`, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.md,
      color: HEX.gold,
    }));
    const tabs: { key: 'overview' | 'tasks' | 'exchange'; label: string }[] = [
      { key: 'overview', label: '概况' },
      { key: 'tasks', label: '任务' },
      { key: 'exchange', label: '兑换' },
    ];
    tabs.forEach((t, i) => {
      const active = this.sectTab === t.key;
      const btn = makeButton(this, 392 + i * 110, 138, t.label, () => {
        this.sectTab = t.key;
        this.sectLeaveConfirm = false;
        this.renderAll();
      }, { width: 96, height: 28, fontSize: FONT_SIZE.sm, border: active ? COLORS.gold : COLORS.border, color: active ? HEX.gold : HEX.textDim, fill: active ? 0xe8d4aa : 0xf7efdb });
      c.add(btn);
    });
    c.add(this.add.text(850, 96, `精力 ${this.state.energy}`, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.textDim,
    }));

    if (this.sectTab === 'overview') {
      c.add(this.add.text(324, 166, sect.description, {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: HEX.text,
        wordWrap: wrapStyle(560),
      }));
      const need = nextRankRequirement(sect, ch.sectRank);
      const needText = need === null ? '已至掌门' : `晋升需贡献 ${need}`;
      const examLine = ss.examPending
        ? (ss.lastExamYear === this.state.year ? '本届大比已参加' : '大比进行中：可报名参加')
        : `下届大比：第 ${Math.floor(ss.examYear / MONTHS_PER_YEAR)} 年 ${(ss.examYear % MONTHS_PER_YEAR) + 1} 月`;
      c.add(this.add.text(324, 212, [
        `贡献 ${ch.sectContribution} · ${needText} · 月俸 +${sect.monthlyStipend ?? 0} 贡献（外门及以上）`,
        examLine + (ss.lastExamResult ? ` · 往届结果：${ss.lastExamResult}` : ''),
      ].join('\n'), {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: HEX.text,
        lineSpacing: 6,
      }));
      c.add(this.add.text(324, 262, '职位：' + sect.ranks.map((r, i) => (i === ch.sectRank ? `【${r}】` : r)).join(' → '), {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: HEX.textDim,
        wordWrap: wrapStyle(560),
      }));

      const canPromote = need !== null && ch.sectContribution >= need && ss.lastPromoteTurn !== this.state.turn;
      const promote = makeButton(this, 430, 380, need === null ? '已至掌门' : `晋 升（需${need}）`, () => {
        this.commit(promoteSect(this.state), 'promoteSect');
      }, { width: 144, height: 34, fontSize: FONT_SIZE.sm, disabled: !canPromote });
      c.add(promote);
      const donate10 = makeButton(this, 590, 380, '捐献 10 灵石', () => {
        this.commit(contributeStones(this.state, 10), 'contributeStones', 10);
      }, { width: 144, height: 34, fontSize: FONT_SIZE.sm, disabled: ch.spiritStones < 10 });
      c.add(donate10);
      const donate50 = makeButton(this, 750, 380, '捐献 50 灵石', () => {
        this.commit(contributeStones(this.state, 50), 'contributeStones', 50);
      }, { width: 144, height: 34, fontSize: FONT_SIZE.sm, disabled: ch.spiritStones < 50 });
      c.add(donate50);

      const examCheck = canEnterGrandExam(this.state);
      const examLabel = examCheck.ok
        ? '报名大比（1精力）'
        : (ss.lastExamYear === this.state.year ? '本届已参加' : '报名大比');
      const examBtn = makeButton(this, 430, 440, examLabel, () => {
        this.panel = 'none';
        this.commit(enterGrandExam(this.state), 'enterGrandExam');
      }, { width: 144, height: 34, fontSize: FONT_SIZE.sm, disabled: !examCheck.ok });
      c.add(examBtn);
      if (!examCheck.ok && examCheck.reason) {
        c.add(this.add.text(324, 472, examCheck.reason, {
          fontFamily: FONT_STACK,
          fontSize: FONT_SIZE.sm,
          color: HEX.textDim,
        }));
      }
      if (this.sectLeaveConfirm) {
        const yes = makeButton(this, 590, 440, '确认退出', () => {
          this.sectLeaveConfirm = false;
          this.sectTab = 'overview';
          this.commit(leaveSect(this.state), 'leaveSect');
        }, { width: 110, height: 34, fontSize: FONT_SIZE.sm, border: COLORS.danger, color: HEX.danger });
        const no = makeButton(this, 710, 440, '再想想', () => {
          this.sectLeaveConfirm = false;
          this.renderAll();
        }, { width: 110, height: 34, fontSize: FONT_SIZE.sm, border: COLORS.border, color: HEX.text });
        c.add([yes, no]);
      } else {
        const leaveBtn = makeButton(this, 590, 440, '退出宗门', () => {
          this.sectLeaveConfirm = true;
          this.renderAll();
        }, { width: 144, height: 34, fontSize: FONT_SIZE.sm, border: COLORS.danger, color: HEX.danger });
        c.add(leaveBtn);
      }
    }

    if (this.sectTab === 'tasks') {
      const active = activeSectTask(this.state);
      if (active) {
        const def = active.def;
        c.add(this.add.text(324, 172, `进行中 · ${def.name}`, {
          fontFamily: FONT_STACK,
          fontSize: FONT_SIZE.sm,
          color: HEX.gold,
        }));
        c.add(this.add.text(324, 196, def.description, {
          fontFamily: FONT_STACK,
          fontSize: FONT_SIZE.sm,
          color: HEX.text,
          wordWrap: wrapStyle(560),
        }));
        c.add(this.add.text(324, 236, `成功：${this.taskRewardText(def, true)}\n失败：${this.taskRewardText(def, false)}`, {
          fontFamily: FONT_STACK,
          fontSize: FONT_SIZE.sm,
          color: HEX.textDim,
          lineSpacing: 6,
        }));
        const needStones = def.kind === 'donate' ? (def.stonesCost ?? 0) : 0;
        const canDo = this.state.energy >= 1 && ch.spiritStones >= needStones;
        const doBtn = makeButton(this, 840, 200, '执行任务（1精力）', () => {
          this.commit(doSectTask(this.state), 'doSectTask');
        }, { width: 130, height: 34, fontSize: FONT_SIZE.sm, disabled: !canDo });
        c.add(doBtn);
        if (def.kind === 'donate') {
          c.add(this.add.text(324, 280, `需携带 ${needStones} 灵石（现有 ${ch.spiritStones}）。`, {
            fontFamily: FONT_STACK,
            fontSize: FONT_SIZE.sm,
            color: HEX.textDim,
          }));
        }
      } else {
        const list = listSectTasks(this.state);
        if (list.length === 0) {
          const cooling = this.state.sectState.taskCooldownUntil > this.state.turn;
          const msg = cooling
            ? `任务冷却中（尚余 ${this.state.sectState.taskCooldownUntil - this.state.turn} 月）`
            : '当前职位暂无可接任务。';
          c.add(this.add.text(324, 180, msg, {
            fontFamily: FONT_STACK,
            fontSize: FONT_SIZE.sm,
            color: HEX.textDim,
          }));
        }
        list.forEach((def, i) => {
          const y = 166 + i * 48;
          c.add(this.add.text(324, y, `${def.name}  ·  ${this.taskRewardText(def, true)}`, {
            fontFamily: FONT_STACK,
            fontSize: FONT_SIZE.sm,
            color: HEX.text,
          }));
          c.add(this.add.text(324, y + 18, def.description, {
            fontFamily: FONT_STACK,
            fontSize: FONT_SIZE.sm,
            color: HEX.textDim,
          }));
          const canAccept = this.state.energy >= 1;
          const btn = makeButton(this, 840, y + 18, '接 取', () => {
            this.commit(acceptSectTask(this.state, def.id), 'acceptSectTask', def.id);
          }, { width: 100, height: 28, fontSize: FONT_SIZE.sm, disabled: !canAccept });
          c.add(btn);
        });
      }
    }

    if (this.sectTab === 'exchange') {
      const entries = sectExchangeEntries(this.state);
      if (entries.length === 0) {
        c.add(this.add.text(324, 180, '此宗门暂无可兑换之物。', {
          fontFamily: FONT_STACK,
          fontSize: FONT_SIZE.sm,
          color: HEX.textDim,
        }));
      }
      entries.forEach(({ entry, check }, i) => {
        const y = 166 + i * 50;
        const name = this.sectEntryName(entry);
        c.add(this.add.text(324, y, `${name}（${this.sectEntryKindLabel(entry.kind)}）`, {
          fontFamily: FONT_STACK,
          fontSize: FONT_SIZE.sm,
          color: check.ok ? HEX.text : HEX.textDim,
        }));
        const sub = entry.minRank ? `需${sect.ranks[entry.minRank]} · 贡献 ${entry.cost}` : `贡献 ${entry.cost}`;
        c.add(this.add.text(324, y + 18, sub, {
          fontFamily: FONT_STACK,
          fontSize: FONT_SIZE.sm,
          color: HEX.textDim,
        }));
        const btn = makeButton(this, 840, y + 18, check.ok ? `兑 换 ${entry.cost}` : check.reason, () => {
          this.commit(exchangeSectReward(this.state, entry.id), 'exchangeSectReward', entry.id);
        }, { width: 120, height: 28, fontSize: FONT_SIZE.sm, disabled: !check.ok });
        c.add(btn);
      });
    }

    const leave = makeButton(this, 560, 548, '离 开', () => {
      this.panel = 'none';
      this.sectLeaveConfirm = false;
      this.renderAll();
    }, { width: 160, height: 36, fontSize: FONT_SIZE.sm, border: COLORS.border, color: HEX.text });
    c.add(leave);
  }

  private renderCombat(): void {
    const cs = this.state.pendingCombat!;
    const c = this.add.container(0, 0);
    this.eventContainer = c;
    // 战斗卷轴：赭红描边 + 暖色暗角，但整体仍是宣纸质感，与地图/事件一脉相承
    const box = drawSilk(this, 300, 80, 628, 508, { fill: 0xf3e6c9, alpha: 0.92, stroke: 0xb4532b });
    c.add(box);

    // 背景：水墨战斗峰 + 暗红氛围
    if (this.textures.exists('xx_bg_combat')) {
      const bg = this.add.image(614, 334, 'xx_bg_combat').setDisplaySize(620, 500).setAlpha(0.16);
      c.add(bg);
      if (motionEnabled()) {
        this.tweens.add({ targets: bg, alpha: 0.22, duration: 2600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
    }
    // 中央对战舞台：双方立绘相对而立
    c.add(this.add.text(614, 96, `战 斗 · 第 ${cs.turn} 回合`, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.md,
      color: HEX.danger,
    }).setOrigin(0.5, 0));

    // 敌方立绘（左）与我方立绘（右）
    const enemyTex = cs.enemyKind === 'beast' ? 'px_beasts' : 'px_rogues';
    const enemyFrame = `${cs.enemyKind === 'beast' ? 'beast' : 'rogue'}_${Math.abs(this.state.turn * 7 + cs.enemy.name.length) % 8}`;
    const enemyY = 212;
    const eX = 560;
    const pX = 760;
    if (this.textures.exists(enemyTex)) {
      const aura = this.add.circle(486, enemyY, 56, 0xb03a2a, 0.12);
      c.add(aura);
      const es = this.add.image(eX, enemyY, enemyTex, enemyFrame).setDisplaySize(92, 92);
      c.add(es);
      if (motionEnabled()) {
        this.tweens.add({ targets: es, x: eX - 8, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
    }
    if (this.textures.exists('px_hero')) {
      const aura = this.add.circle(pX, enemyY, 44, 0x3f8fa8, 0.12);
      c.add(aura);
      const hs = this.add.image(pX, enemyY, 'px_hero').setDisplaySize(56, 70);
      c.add(hs);
      if (motionEnabled()) {
        this.tweens.add({ targets: hs, x: pX - 6, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
    }
    // 双方名牌与血条，贴在立绘下方
    const drawBar = (x: number, y: number, w: number, ratio: number, color: number) => {
      c.add(this.add.rectangle(x, y, w, 7, 0xe8d4aa, 0.95).setOrigin(0, 0.5));
      c.add(this.add.rectangle(x, y, w, 7, 0xcfc0a0, 0.5).setOrigin(0, 0.5).setStrokeStyle(1, COLORS.border, 0.7));
      c.add(this.add.rectangle(x + 1, y, Math.max(2, Math.round((w - 2) * Math.max(0, Math.min(1, ratio)))), 5, color, 1).setOrigin(0, 0.5));
    };
    c.add(this.add.text(eX, 282, cs.enemy.name, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.danger,
    }).setOrigin(0.5));
    drawBar(eX - 70, 302, 140, cs.enemy.hp / Math.max(1, cs.enemy.maxHp), 0xc0392b);
    c.add(this.add.text(eX, 312, `${cs.enemy.hp}/${cs.enemy.maxHp}${(cs.enemyShield ?? 0) > 0 ? ` 盾${cs.enemyShield}` : ''}`, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.danger,
    }).setOrigin(0.5));
    c.add(this.add.text(pX, 282, '我', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.text,
    }).setOrigin(0.5));
    drawBar(pX - 70, 302, 140, cs.player.hp / Math.max(1, cs.player.maxHp), 0x4f8a4a);
    c.add(this.add.text(pX, 312, `${cs.player.hp}/${cs.player.maxHp}  灵力 ${cs.player.mana}/${cs.player.maxMana}${(cs.shield ?? 0) > 0 ? ` 盾${cs.shield}` : ''}`, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.text,
    }).setOrigin(0.5));

    // 战斗文字：左下方滚动战报（最近 4 条）
    const recentLog = cs.log.slice(-4).join('\n');
    c.add(this.add.text(314, 206, recentLog, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.textDim,
      lineSpacing: 3,
      wordWrap: wrapStyle(180),
    }));

    // 基础行动
    const basics: { label: string; action: { type: 'attack' | 'defend' | 'flee' } }[] = [
      { label: '攻 击', action: { type: 'attack' } },
      { label: '防 御', action: { type: 'defend' } },
      { label: '逃 跑', action: { type: 'flee' } },
    ];
    basics.forEach((b, i) => {
      const btn = makeButton(this, 430 + i * 170, 400, b.label, () => {
        unlockAudio();
        const before = this.state.pendingCombat ? { enemyHp: this.state.pendingCombat.enemy.hp, playerHp: this.state.pendingCombat.player.hp, turn: this.state.pendingCombat.turn } : null;
        this.commit(combatPlayerAction(this.state, b.action), 'combatPlayerAction', b.action);
        playSfx('combat');
        const after = this.state.pendingCombat;
        if (before && after) {
          if (after.enemy.hp < before.enemyHp) floatText(this, eX, 150, `-${before.enemyHp - after.enemy.hp}`, HEX.danger);
          if (after.player.hp < before.playerHp) floatText(this, pX, 150, `-${before.playerHp - after.player.hp}`, HEX.orange);
        }
      }, { width: 150, height: 34, fontSize: FONT_SIZE.sm, fill: i === 0 ? 0xb8661c : 0xf3e2c0, border: i === 2 ? COLORS.border : COLORS.gold, color: i === 0 ? HEX.textLight : (i === 2 ? HEX.textDim : HEX.gold), sfx: 'none' });
      c.add(btn);
    });

    // 法诀
    const techs = cs.player.techniques.map((id) => TECHNIQUE_BY_ID[id]).filter((t) => t && t.combatEffect);
    c.add(this.add.text(324, 430, '法 诀', { fontFamily: FONT_STACK, fontSize: FONT_SIZE.sm, color: HEX.gold }));
    if (techs.length === 0) {
      c.add(this.add.text(380, 430, '尚未习得攻伐法诀（可在城镇坊市购买）', { fontFamily: FONT_STACK, fontSize: FONT_SIZE.sm, color: HEX.textDim }));
    }
    techs.slice(0, 4).forEach((t, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const eff = t!.combatEffect!;
      const disabled = cs.player.mana < eff.manaCost;
      const btn = makeButton(this, 470 + col * 300, 456 + row * 36, `${t!.name}（耗${eff.manaCost}灵）`, () => {
        unlockAudio();
        this.commit(combatPlayerAction(this.state, { type: 'technique', techniqueId: t!.id }), 'combatPlayerAction', { type: 'technique', techniqueId: t!.id });
        playSfx('combat');
      }, { width: 280, height: 30, fontSize: FONT_SIZE.sm, disabled, sfx: 'none' });
      c.add(btn);
    });

    // 丹药
    const pills = combatPills(this.state.character);
    c.add(this.add.text(324, 530, '丹 药', { fontFamily: FONT_STACK, fontSize: FONT_SIZE.sm, color: HEX.gold }));
    if (pills.length === 0) {
      c.add(this.add.text(380, 530, '无', { fontFamily: FONT_STACK, fontSize: FONT_SIZE.sm, color: HEX.textDim }));
    }
    pills.slice(0, 3).forEach((p, i) => {
      const btn = makeButton(this, 470 + i * 170, 546, `${p.def.name} ×${p.count}`, () => {
        unlockAudio();
        this.commit(combatPlayerAction(this.state, { type: 'pill', pillId: p.def.id }), 'combatPlayerAction', { type: 'pill', pillId: p.def.id });
        playSfx('click');
      }, { width: 150, height: 30, fontSize: FONT_SIZE.sm, border: COLORS.orange, color: HEX.orange, sfx: 'none' });
      c.add(btn);
    });
  }

  private renderSocial(): void {
    const npc = npcById(this.state.npcs, this.socialNpcId!);
    if (!npc) {
      this.socialNpcId = null;
      this.renderAll();
      return;
    }
    const c = this.add.container(0, 0);
    this.eventContainer = c;
    const box = drawPanel(this, 300, 80, 628, 508, { fill: COLORS.panel, alpha: 0.96 });
    c.add(box);
    const faction = factionOf(this.state.factions, npc.factionId);
    const realm = getRealm(npc.realmId);
    c.add(this.add.text(324, 96, `${npc.name} · ${npc.role}`, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.md,
      color: HEX.gold,
    }));
    c.add(this.add.text(324, 134, `${faction?.name ?? '散修'} ｜ ${realm.name}境 ｜ ${npc.age}岁 ｜ 性情${npc.trait}`, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.text,
    }));
    const kb = currentBonds(this.state).find((x) => x.npcId === npc.id);
    const op = opinionOf(this.state, npc.id);
    c.add(this.add.text(324, 160, `信任 ${npc.trust}  怨恨 ${npc.grudge}  恩情 ${npc.gratitude} ｜ 对你：${opinionLabel(op)}${kb ? ` ｜ 情缘：${bondKindLabel(kb.kind)}` : ''}`, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.textDim,
    }));
    const pm = latestPlayerMemory(npc);
    const memLines: string[] = [];
    if (pm) memLines.push(`· 【对你的印象】${pm}`);
    for (const m of npc.memories.slice(-3).reverse()) memLines.push(`· ${m.text}`);
    const mem = memLines.join('\n');
    c.add(this.add.text(324, 190, mem || '· 尚无交集。', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.textDim,
      lineSpacing: 4,
      wordWrap: wrapStyle(580),
    }));
    if (this.socialResult.length > 0) {
      c.add(this.add.text(324, 252, this.socialResult.join('\n'), {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: HEX.gold,
        lineSpacing: 4,
        wordWrap: wrapStyle(580),
      }));
    }

    const acts: { key: 'talk' | 'gift' | 'askHelp' | 'pact' | 'provoke'; label: string }[] = [
      { key: 'talk', label: '交谈 · 1精力' },
      { key: 'gift', label: '赠礼 · 1精力 5灵石' },
      { key: 'askHelp', label: '求助 · 1精力' },
      { key: 'pact', label: '结约 · 1精力' },
      { key: 'provoke', label: '挑衅 · 1精力' },
    ];
    const noEnergy = this.state.energy <= 0;
    acts.forEach((a, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = 480 + col * 290;
      const y = 360 + row * 52;
      const disabled = noEnergy || (a.key === 'gift' && this.state.character.spiritStones < 5) || (a.key === 'askHelp' && npc.gratitude + npc.trust < 40) || (a.key === 'pact' && (npc.trust < 30 || !!this.state.character.flags[`pact_${npc.id}`]));
      const btn = makeButton(this, x, y, a.label, () => {
        const before = this.state;
        const next = socialize(this.state, npc.id, a.key);
        if (next === before) {
          this.socialResult = ['条件不足，未能成事。'];
          this.renderAll();
        } else {
          const last = next.logs[next.logs.length - 1];
          const baseLine = last?.text ?? '';
          this.socialResult = [baseLine];
          this.commit(next, 'socialize', { npcId: npc.id, action: a.key });
          // P22：在线 NPC 角色台词（只展示，不写入状态；失败静默保留原句）
          const narrative = this.onlineNarrative();
          if (narrative === null) { /* 离线模式：沿用规则层原句 */ }
          const seq = ++this.narrativeSeq;
          const expectedTurn = next.turn;
          const expectedNpc = npc.id;
          void generateDialogueLine(next, npc.id, { title: `${npc.name} · ${a.label}`, body: baseLine }, a.key).then((line) => {
            if (!line) return;
            if (seq !== this.narrativeSeq) return;
            if (!this.state || this.state.turn !== expectedTurn) return;
            if (this.socialNpcId !== expectedNpc) return;
            this.socialResult = [line];
            this.renderAll();
          });
        }
      }, { width: 270, height: 40, fontSize: FONT_SIZE.sm, disabled, border: a.key === 'provoke' ? COLORS.danger : COLORS.gold, color: a.key === 'provoke' ? HEX.danger : HEX.gold });
      c.add(btn);
    });
    const bondActs: { key: BondAction; label: string }[] = [
      { key: 'mentor', label: '拜师 · 1精力' },
      { key: 'partner', label: '结道侣 · 1精力' },
      { key: 'sworn', label: '结义 · 1精力' },
      { key: 'breakup', label: '断缘 · 1精力' },
    ];
    bondActs.forEach((a, i) => {
      const ok = !noEnergy && bondAvailable(this.state, npc, a.key);
      const btn = makeButton(this, 394 + i * 150, 516, a.label, () => {
        const before = this.state;
        const next = makeBond(this.state, npc.id, a.key);
        if (next === before) {
          this.socialResult = ['缘分未到，未能成事。'];
          this.renderAll();
        } else {
          const last = next.logs[next.logs.length - 1];
          this.socialResult = [last?.text ?? ''];
          this.commit(next, 'makeBond', { npcId: npc.id, action: a.key });
        }
      }, { width: 140, height: 34, fontSize: FONT_SIZE.sm, disabled: !ok, border: COLORS.gold, color: HEX.gold });
      c.add(btn);
    });
    const leave = makeButton(this, 640, 560, '离开', () => {
      this.socialNpcId = null;
      this.socialResult = [];
      this.renderAll();
    }, { width: 200, height: 34, fontSize: FONT_SIZE.sm, border: COLORS.border, color: HEX.text });
    c.add(leave);
  }

  private renderEvent(): void {
    const pe = this.state.pendingEvent!;
    const tpl = getTemplate(pe.templateId);
    if (!tpl) return;
    const c = this.add.container(0, 0);
    this.eventContainer = c;

    const box = drawSilk(this, 300, 80, 628, 508, { fill: 0xfbf3e2, alpha: 0.90 });
    c.add(box);
    // P21：像素事件卡主题装饰（纯表现层，不改变点击热区与数值）
    const theme = eventCardThemeFor(tpl);
    c.add(this.add.rectangle(303, 84, 4, 500, theme.accent, 0.85).setOrigin(0, 0));
    c.add(this.add.rectangle(309, 82, 615, 504, theme.wash, theme.washAlpha * 0.10).setOrigin(0, 0));
    // 背景纹理仅铺在上半部且低透明度，避免压住选项与遮住文字
    if (theme.texture && theme.textureFrame && this.textures.exists(theme.texture)) {
      c.add(this.add.image(760, 150, theme.texture, theme.textureFrame)
        .setDisplaySize(120, 96)
        .setAlpha((theme.textureAlpha ?? 0.14) * 0.5)
        .setAngle(6));
    }
    // P21：事件卡右上角的修仙像素插画（256x160 按比例缩放进 190x119 画框）
    const illuKey = eventIllustrationFor(tpl, theme.key);
    if (this.textures.exists(illuKey)) {
      const frame = this.add.rectangle(806, 178, 206, 132, 0xfbf5e6, 0.96).setStrokeStyle(2, theme.accent, 0.8);
      const illu = this.add.image(806, 178, illuKey).setDisplaySize(200, 126);
      c.add([frame, illu]);
      if (motionEnabled()) {
        this.tweens.add({ targets: illu, alpha: 0.9, duration: 2200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
    }
    if (this.textures.exists('px_icons')) {
      c.add(this.add.image(946, 108, 'px_icons', iconFrame(theme.icon)).setDisplaySize(16, 16).setOrigin(1, 0));
    }
    c.add(this.add.text(952, 108, theme.label, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: theme.accentHex,
    }).setOrigin(1, 0));
    c.add(this.add.rectangle(324, 226, 592, 1, theme.accent, 0.35).setOrigin(0, 0));
    // P16：事件卡文案走叙事层离线渲染（同 seed 同文本，只换说法不改数值）
    const beat = buildBeatFromEvent(this.state, tpl);
    const narrSeed = (this.state.seed ?? 1) + this.state.turn * 17 + tpl.id.length;
    const rendered = renderBeatOffline(beat, narrSeed);
    // 导演语气标签（仅展示，不影响数值）
    const plan = planBeat(this.state);
    const toneMark = plan.tone === 'breathe' ? ' · 喘息' : plan.tone === 'stir' && plan.forced ? ' · 风起' : '';
    const titleText = this.add.text(324, 96, rendered.title + toneMark, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.md,
      color: HEX.gold,
    });
    c.add(titleText);
    // P19：AI 提案来源角标（纯展示，不改变任何数值）
    if (isProposalId(pe.templateId)) {
      const meta = proposalMetaOf(pe.templateId);
      const badge = this.add.text(904, 98, '天机推演', {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: HEX.purple,
      }).setOrigin(1, 0);
      c.add(badge);
      if (meta?.source === 'ai') {
        c.add(this.add.text(324, 122, '※ 此事件由 AI 提案，经天机校验后入册。', {
          fontFamily: FONT_STACK,
          fontSize: FONT_SIZE.sm,
          color: HEX.textDim,
        }));
      }
    }
    const hasIllu = this.textures.exists(illuKey);
    const textWrap = hasIllu ? 356 : 560;
    const bodyText = this.add.text(324, 140, rendered.body, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.text,
      lineSpacing: 6,
      wordWrap: wrapStyle(textWrap),
    });
    c.add(bodyText);
    if (plan.foreshadowHints.length > 0) {
      c.add(this.add.text(324, 196, `※ ${plan.foreshadowHints[0]}`, {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: HEX.textDim,
        wordWrap: wrapStyle(textWrap),
      }));
    }

    let y = 236;
    const labelTexts: Phaser.GameObjects.Text[] = [];
    tpl.options.forEach((opt, idx) => {
      const avail = optionAvailable(this.state, opt);
      const accent = optionAccent(opt);
      const bar = this.add.rectangle(335, y + 20, 3, 44, accent, avail ? 0.95 : 0.35);
      const dot = this.add.rectangle(342, y + 20, 5, 5, accent, avail ? 0.95 : 0.35);
      const btnBg = this.add.rectangle(624, y + 20, 580, 56, 0xfbf5e6, 0.92).setStrokeStyle(1, avail ? COLORS.gold : COLORS.border);
      const lbl = this.add.text(348, y + 8, rendered.labels[idx] ?? opt.label, {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: avail ? HEX.gold : HEX.textDim,
      });
      labelTexts.push(lbl);
      const hnt = this.add.text(348, y + 32, opt.hint ?? '', {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: HEX.textDim,
      });
      c.add([bar, dot, btnBg, lbl, hnt]);
      if (avail) {
        btnBg.setInteractive({ useHandCursor: true });
        btnBg.on('pointerover', () => btnBg.setFillStyle(0xfbf0d6, 0.98));
        btnBg.on('pointerout', () => btnBg.setFillStyle(0xfbf5e6, 0.92));
        btnBg.on('pointerdown', () => {
          unlockAudio();
          this.commit(resolveEventOption(this.state, opt.id), 'resolveEventOption', opt.id);
          const ok = this.state.lastResolution?.roll?.success ?? true;
          playSfx(ok ? 'success' : 'fail');
        });
      }
      y += 74;
    });
    // P22：在线叙事润色（仅展示态文本；异步回包校验事件/回合未变、校验失败自动保留离线文本）
    const narrative = this.onlineNarrative();
    if (narrative) {
      const seq = ++this.narrativeSeq;
      const expectedTurn = this.state.turn;
      const expectedTpl = pe.templateId;
      const baseTitle = rendered.title;
      void renderBeatOnline(beat, narrative, narrSeed).then((online) => {
        if (seq !== this.narrativeSeq) return;
        if (!this.state || this.state.turn !== expectedTurn) return;
        if (this.state.phase !== 'event' || this.state.pendingEvent?.templateId !== expectedTpl) return;
        if (online.title !== baseTitle) titleText.setText(online.title + toneMark);
        if (online.body !== rendered.body) bodyText.setText(online.body);
        online.labels.forEach((lb, i) => {
          if (labelTexts[i] && lb && lb !== rendered.labels[i]) labelTexts[i].setText(lb);
        });
      });
    }
  }

  private renderBreakthroughFlash(): void {
    const f = this.state.breakthroughFlash!;
    const c = this.add.container(0, 0);
    this.eventContainer = c;
    const box = drawPanel(this, 360, 220, 560, 220, { fill: COLORS.panel, alpha: 0.97, stroke: COLORS.gold });
    c.add(box);
    c.add(this.add.text(640, 260, `突 破 · ${f.realmName}境`, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.lg,
      color: HEX.gold,
    }).setOrigin(0.5));
    c.add(this.add.text(640, 316, f.text, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.text,
      align: 'center',
      wordWrap: wrapStyle(500),
    }).setOrigin(0.5));
    const btn = makeButton(this, 640, 388, '继 续', () => {
      unlockAudio();
      this.commit(dismissBreakthroughFlash(this.state), 'dismissBreakthroughFlash');
      playSfx('levelup');
    }, { width: 160, height: 40, sfx: 'none' });
    if (this.prevRealmId !== this.state.character.realmId) {
      this.prevRealmId = this.state.character.realmId;
      burstParticles(this, 640, 300, COLORS.gold, 20);
    }
    c.add(btn);
  }

  private renderResolution(): void {
    const res = this.state.lastResolution!;
    const c = this.add.container(0, 0);
    this.eventContainer = c;
    const box = drawPanel(this, 330, 110, 620, 440, { fill: COLORS.panel, alpha: 0.97, stroke: COLORS.gold });
    c.add(box);
    c.add(this.add.text(640, 138, res.title, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.md,
      color: HEX.gold,
    }).setOrigin(0.5, 0));
    const body: string[] = [];
    if (res.roll) {
      const r = res.roll;
      const verdict = r.success ? (r.crit ? '大成功' : '成功') : (r.fumble ? '大失败' : '失败');
      body.push(`检定：${ATTR_LABELS[r.attr as keyof typeof ATTR_LABELS] ?? r.attr}  DC ${r.dc}`);
      body.push(`骰面 ${r.roll} + 加值 ${r.totalBonus} = 总值 ${r.total} → ${verdict}`);
    }
    body.push(...res.lines);
    c.add(this.add.text(640, 186, body.join('\n'), {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.text,
      align: 'center',
      lineSpacing: 8,
      wordWrap: wrapStyle(560),
    }).setOrigin(0.5, 0));
    const btn = makeButton(this, 640, 500, '继 续', () => {
      unlockAudio();
      this.commit(dismissResolution(this.state), 'dismissResolution');
      playSfx('click');
    }, { width: 160, height: 40, sfx: 'none' });
    c.add(btn);
  }

  private renderDeath(): void {
    const c = this.state.character;
    const meta = normalizeMeta(this.state.meta);
    const alloc = this.reincarnateAlloc;
    const preview = previewReincarnate(this.state, alloc);
    const ctn = this.add.container(0, 0);
    this.eventContainer = ctn;
    const box = drawPanel(this, 280, 96, 720, 560, { fill: COLORS.panel, alpha: 0.98, stroke: COLORS.danger });
    ctn.add(box);
    ctn.add(this.add.text(640, 124, '道 消 身 陨', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.lg,
      color: HEX.danger,
    }).setOrigin(0.5));
    const ending = getEnding(this.state.endingId);
    const lines = [
      `${c.name}，享年 ${c.age} 岁，止步${getRealm(c.realmId).name}境。`,
      `死因：${this.state.deathReason}。`,
      ...(ending ? [`结局【${ending.title}】：${ending.description}`] : []),
      `一生历事 ${this.state.stats.eventsResolved} 件，突破 ${this.state.stats.breakthroughs} 次，因果 ${c.karma}，闭关 ${this.state.retreatYears} 年。`,
      `本次传承点 +${this.state.legacyPoints}　可用余额 ${meta.legacyPoints}`,
    ];
    ctn.add(this.add.text(640, 154, lines.join('\n'), {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.text,
      align: 'center',
      lineSpacing: 5,
      wordWrap: wrapStyle(640),
    }).setOrigin(0.5, 0));

    // 传承点分配区
    ctn.add(this.add.text(316, 292, `传承点分配　已分配 ${preview.cost} / 可用 ${meta.legacyPoints}`, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.gold,
    }));
    const items: { key: keyof ReincarnationAllocation; label: string }[] = [
      { key: 'comprehension', label: '悟性' },
      { key: 'physique', label: '根骨' },
      { key: 'luck', label: '气运' },
      { key: 'mood', label: '心境' },
      { key: 'stones', label: '灵石' },
    ];
    items.forEach((item, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const baseX = col === 0 ? 316 : 636;
      const y = 326 + row * 34;
      const val = alloc[item.key] ?? 0;
      const valText = item.key === 'stones' ? `+${val * STONES_PER_LEGACY_POINT}` : `+${val}`;
      ctn.add(this.add.text(baseX, y, item.label, {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: HEX.text,
      }).setOrigin(0, 0.5));
      ctn.add(makeButton(this, baseX + 80, y, '－', () => {
        this.adjustAlloc(item.key, -1);
        this.renderAll();
      }, { width: 28, height: 26, fontSize: FONT_SIZE.sm, border: COLORS.border, color: HEX.text, fill: 0xf7efdb, disabled: val <= 0 }));
      ctn.add(this.add.text(baseX + 124, y, valText, {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: val > 0 ? HEX.gold : HEX.textDim,
      }).setOrigin(0.5));
      ctn.add(makeButton(this, baseX + 168, y, '＋', () => {
        this.adjustAlloc(item.key, 1);
        this.renderAll();
      }, { width: 28, height: 26, fontSize: FONT_SIZE.sm, border: COLORS.gold, color: HEX.gold, fill: 0xe8d4aa }));
    });
    ctn.add(makeButton(this, 822, 394, '清 空', () => {
      this.reincarnateAlloc = {};
      this.renderAll();
    }, { width: 84, height: 26, fontSize: FONT_SIZE.sm, border: COLORS.border, color: HEX.textDim, fill: 0xf7efdb }));

    ctn.add(this.add.text(316, 436, `每点传承点：属性 +1（上限 100）或灵石 +2（最多 ${MAX_STONES_POINTS} 点）；余额可留到下一世。`, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.textDim,
    }));
    ctn.add(this.add.text(316, 456, `下一世：天赋 ${preview.talentCount} 个，前世回响灵石 +${preview.echoStones}`, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.textDim,
    }));
    if (!preview.ok) {
      ctn.add(this.add.text(316, 476, preview.reason, {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: HEX.danger,
      }));
    }
    ctn.add(this.add.text(640, 496, `图鉴 ${meta.endings.length}/${ENDINGS.length}　成就 ${achievementSummary(meta)}　已历 ${meta.lives} 世　最高境界 ${getRealm(meta.bestRealm).name}　历事 ${meta.totalEvents}　前世回响 +${echoStonesFor(meta.prevRealm)}`, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.textDim,
    }).setOrigin(0.5));

    const b1 = makeButton(this, 460, 548, '轮 回 转 世', () => {
      unlockAudio();
      const alloc = this.reincarnateAlloc;
      this.reincarnateAlloc = {};
      this.deathShowGallery = false;
      this.deathGalleryId = null;
      this.commit(reincarnate(this.state, alloc), 'reincarnate', alloc as unknown as { [key: string]: unknown });
      playSfx('breakthrough');
    }, { width: 170, height: 42, disabled: !preview.ok, sfx: 'none' });
    const bGallery = makeButton(this, 640, 548, '轮 回 图 鉴', () => {
      this.deathShowGallery = !this.deathShowGallery;
      this.renderAll();
    }, { width: 156, height: 42, fill: 0xe8d4aa });
    const b2 = makeButton(this, 820, 548, '回 到 标 题', () => {
      this.scene.start('Title');
    }, { width: 170, height: 42 });
    ctn.add([b1, bGallery, b2]);
  }

  /** 死亡结算里的图鉴浏览页 */
  private renderDeathGallery(): void {
    const meta = normalizeMeta(this.state.meta);
    const ctn = this.add.container(0, 0);
    this.eventContainer = ctn;
    ctn.add(drawPanel(this, 280, 96, 720, 560, { fill: COLORS.panel, alpha: 0.98 }));
    ctn.add(this.add.text(640, 124, '轮 回 图 鉴', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.lg,
      color: HEX.gold,
      fontStyle: 'bold',
    }).setOrigin(0.5));
    ctn.add(this.add.text(640, 158, `已历 ${meta.lives} 世　最高境界 ${getRealm(meta.bestRealm).name}　结局 ${meta.endings.length}/${ENDINGS.length}　成就 ${achievementSummary(meta)}　历事 ${meta.totalEvents}`, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.textDim,
    }).setOrigin(0.5));
    ctn.add(this.add.text(340, 540, `成就 ${achievementSummary(meta)}`, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.textDim,
    }).setOrigin(0.5));
    ctn.add(this.add.text(700, 540, meta.prevRealm > 0 ? `前世回响：${getRealm(meta.prevRealm).name}境残韵　来世灵石 +${echoStonesFor(meta.prevRealm)}` : '前世回响：尚无前世记忆', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.textDim,
    }).setOrigin(0.5));

    const firstUnlocked = ENDINGS.find((e) => meta.endings.includes(e.id))?.id;
    const current = this.deathGalleryId ?? firstUnlocked ?? ENDINGS[0].id;
    const currentEnding = ENDINGS.find((e) => e.id === current) ?? ENDINGS[0];
    const unlocked = meta.endings.includes(currentEnding.id);
    const life = meta.endingLives[currentEnding.id];
    ENDINGS.forEach((e, idx) => {
      const isUnlocked = meta.endings.includes(e.id);
      const active = e.id === currentEnding.id;
      const label = isUnlocked ? `【${e.title}】` : '【？？？】';
      ctn.add(makeButton(this, 430, 196 + idx * 20, `${String(idx + 1).padStart(2, '0')} ${label}`, () => {
        this.deathGalleryId = e.id;
        this.renderAll();
      }, {
        width: 230,
        height: 19,
        fontSize: FONT_SIZE.sm,
        color: active ? HEX.gold : isUnlocked ? HEX.text : HEX.textDim,
        border: active ? COLORS.gold : COLORS.border,
        fill: active ? 0xe8d4aa : 0xf7efdb,
      }));
    });
    ctn.add(drawPanel(this, 574, 182, 400, 336, { fill: COLORS.panelLight, alpha: 0.75 }));
    ctn.add(this.add.text(774, 202, unlocked ? `【${currentEnding.title}】` : '【？？？】', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.md,
      color: unlocked ? HEX.gold : HEX.textDim,
    }).setOrigin(0.5, 0));
    const desc = unlocked
      ? currentEnding.description
      : `尚未达成。线索：${endingHintText(currentEnding.id, false)}`;
    ctn.add(this.add.text(594, 250, desc, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: unlocked ? HEX.text : HEX.textDim,
      lineSpacing: 10,
      wordWrap: wrapStyle(360),
    }));
    ctn.add(this.add.text(774, 484, unlocked ? (life ? `达成于第 ${life} 世` : '已达成') : '尚未达成', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: unlocked ? HEX.gold : HEX.textDim,
    }).setOrigin(0.5));

    ctn.add(makeButton(this, 640, 570, '返 回 结 算', () => {
      this.deathShowGallery = false;
      this.renderAll();
    }, { width: 160, height: 36 }));
  }

  private adjustAlloc(key: keyof ReincarnationAllocation, delta: number): void {
    const a = { ...this.reincarnateAlloc };
    const cur = a[key] ?? 0;
    let next = Math.max(0, cur + delta);
    if (key === 'stones' && next > MAX_STONES_POINTS) next = MAX_STONES_POINTS;
    if (delta > 0) {
      const meta = normalizeMeta(this.state.meta);
      const trial = { ...a, [key]: next };
      if (allocationCost(trial) > meta.legacyPoints) return;
    }
    a[key] = next;
    this.reincarnateAlloc = a;
  }
}

export { GAME_HEIGHT };
