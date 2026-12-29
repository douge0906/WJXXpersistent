// 万劫问仙 · 领域类型定义

export interface CharacterDraft {
  name: string;
  origin: string;
  originDesc: string;
  spiritRoot: SpiritRoot;
  attributes: Attributes;
  spiritStones: number;
  talents?: string[];
}

export type RealmName =
  | '凡人'
  | '炼气'
  | '筑基'
  | '结丹'
  | '元婴'
  | '化神'
  | '炼虚'
  | '合体'
  | '大乘'
  | '渡劫';

export interface RealmInfo {
  id: number;
  name: RealmName;
  /** 寿元上限（岁） */
  lifespan: number;
  /** 突破到下一境界的基础成功率（0-1） */
  breakthroughBase: number;
  /** 小境界层数（炼气 13 层，其余 4 段） */
  stages: number;
  /** 每次突破需要的修为值（0-100 进度） */
  cultivationNeeded: number;
  /** 天劫名称，null 表示无天劫 */
  tribulation: string | null;
  /** 天劫基础难度 */
  tribulationDC: number;
}

export type SpiritRootName = '天灵根' | '变异灵根' | '双灵根' | '三灵根' | '四灵根' | '五灵根' | '伪灵根';

export interface SpiritRoot {
  name: SpiritRootName;
  grade: number; // 1-9
  /** 修炼速度倍率 */
  speed: number;
  /** 突破成功率加成（百分点） */
  breakthroughBonus: number;
}

export interface Attributes {
  /** 悟性 1-100 */
  comprehension: number;
  /** 根骨 1-100 */
  physique: number;
  /** 气运 1-100 */
  luck: number;
  /** 心境 1-100 */
  mood: number;
}

/** 天赋 id（P7） */
export type TalentId =
  | 'tian_cong'
  | 'tian_ti'
  | 'tian_yun'
  | 'tian_xin'
  | 'tian_shuang'
  | 'tian_jian'
  | 'tian_fan'
  | 'tian_zai'
  | 'tian_li'
  | 'tian_jue';

/** 天赋定义（P7） */
export interface Talent {
  id: TalentId;
  name: string;
  description: string;
  /** 抽取权重 */
  weight: number;
  effects: {
    cultivationMult?: number;
    maxHpMult?: number;
    attackMult?: number;
    breakthroughBonus?: number;
    luck?: number;
    physique?: number;
    mood?: number;
    comprehension?: number;
    qiMult?: number;
    deathSave?: number;
    lateBloomAge?: number;
    lateBloomMult?: number;
    failCultivation?: number;
    rootSpeedMult?: number;
  };
}

/** 轮回元进度（P7，持久化到独立图鉴键并随存档保存） */
export interface MetaProgress {
  /** 已开始的第几世（首世 = 1） */
  lives: number;
  /** 已解锁结局 id */
  endings: string[];
  /** 各结局首次解锁世数：endingId -> life */
  endingLives: Record<string, number>;
  /** 历史最高境界 */
  bestRealm: number;
  /** 累计事件数 */
  totalEvents: number;
  /** 上一世结算的传承点余额（未消费部分保留） */
  legacyPoints: number;
  /** 上一世最高境界（用于前世回响） */
  prevRealm: number;
  /** 上一世结局 */
  prevEndingId: string | null;
  /** 已解锁成就 id（P13） */
  achievements: string[];
  /** 成就进度（P13，已解锁记为 1） */
  achievementProgress: Record<string, number>;
}

export interface Character {
  name: string;
  /** 出身 */
  origin: string;
  /** 周岁（16 岁开局；每过 12 个月 +1） */
  age: number;
  /** 当前岁内月份 0-11（0 = 满岁当月） */
  month: number;
  realmId: number;
  /** 当前小境界（1 起） */
  stage: number;
  /** 修为进度 0-100 */
  cultivation: number;
  attributes: Attributes;
  spiritRoot: SpiritRoot;
  /** 当前寿元上限 */
  lifespan: number;
  spiritStones: number;
  /** 心魔值 0-100 */
  heartDemon: number;
  /** 因果值（正负） */
  karma: number;
  /** 气血 */
  hp: number;
  maxHp: number;
  /** 已学法诀 id */
  techniques: string[];
  /** 已得灵宝 id */
  treasures: string[];
  /** 灵兽 id */
  spiritBeast: string | null;
  /** 丹药持有：丹药 id -> 数量 */
  pills: Record<string, number>;
  /** 宗门 id */
  sectId: string | null;
  /** 宗门贡献 */
  sectContribution: number;
  /** 宗门职位索引 */
  sectRank: number;
  /** 状态标记 */
  flags: Record<string, boolean | number | string>;
  /** 天赋 id 列表（P7，最多 2 个） */
  talents: string[];
  /** 剩余免死次数（P7，来自天赋） */
  deathSaves: number;
}

export type TileType = 'town' | 'village' | 'sect' | 'spirit' | 'herb' | 'secret' | 'river' | 'wild';

/** 世界地图上的一个地格 */
export interface WorldTile {
  id: number;
  x: number;
  y: number;
  type: TileType;
  name: string;
  /** 灵气 0-3：每点提升修炼效率 15% */
  qi: number;
  /** 危险 0-3：提高危机事件权重 */
  danger: number;
}

export type EventCategory = 'daily' | 'adventure' | 'crisis' | 'sect' | 'heart_demon' | 'tribulation';

/** 事件严重度（导演分级） */
export type Severity = 'calm' | 'stir' | 'storm';

export interface CheckSpec {
  /** 检定属性 */
  attr: 'comprehension' | 'physique' | 'luck' | 'mood';
  /** 难度（D100 + 加值 >= dc 成功） */
  dc: number;
  /** 额外加值（来自道具/状态） */
  bonus?: number;
  /** 显示名称 */
  label?: string;
}

export interface Effect {
  attrs?: Partial<Attributes>;
  spiritStones?: number;
  /** 寿元变化（正数延寿，负数折寿） */
  lifespan?: number;
  /** 修为进度变化 */
  cultivation?: number;
  heartDemon?: number;
  karma?: number;
  hp?: number;
  maxHp?: number;
  /** 获得法诀 */
  learnTechnique?: string;
  /** 获得灵宝 */
  gainTreasure?: string;
  /** 获得灵兽 */
  gainBeast?: string;
  /** 设置标记 */
  flag?: { key: string; value: boolean | number | string };
  /** 日志文本 */
  log?: string;
  /** 是否直接死亡 */
  death?: boolean;
  /** 触发心魔事件 */
  triggerHeartDemon?: boolean;
  /** 加入宗门（sect id） */
  sectJoin?: string;
  /** 退出宗门 */
  sectLeave?: boolean;
  /** 宗门贡献变化 */
  sectContribution?: number;
}

export interface EventOption {
  id: string;
  label: string;
  /** 立即代价（不检定） */
  cost?: Effect;
  /** 检定 */
  check?: CheckSpec;
  /** 成功效果（无检定时为唯一效果） */
  success?: Effect;
  /** 失败效果 */
  failure?: Effect;
  /** 风险提示 */
  hint?: string;
  /** 需要满足的条件（不满足则禁用） */
  requires?: {
    minRealm?: number;
    minStones?: number;
    minAttr?: Partial<Attributes>;
    flag?: string;
  };
  /** 需要宗门（sect id） */
  requiresSect?: string;
  /** 需要未入宗 */
  requiresNoSect?: boolean;
  /** 需要职位达到 */
  requiresSectRank?: number;
  /** 选择后进入战斗：胜利应用 success，失败应用 failure */
  combat?: {
    enemy: string;
    /** 敌人境界相对玩家的偏移（默认 0） */
    realmOffset?: number;
    kind?: 'beast' | 'rogue' | 'cultivator';
    /** 敌人基础攻击倍率（默认 1） */
    attackScale?: number;
  };
}

export interface EventTemplate {
  id: string;
  category: EventCategory;
  title: string;
  text: string;
  weight: number;
  once?: boolean;
  minRealm?: number;
  maxRealm?: number;
  minAge?: number;
  maxAge?: number;
  /** 需要满足的标记 */
  requiresFlag?: string;
  /** 需要排除的标记 */
  excludesFlag?: string;
  /** 仅在指定地格类型更容易出现（不填 = 不限） */
  tileTypes?: TileType[];
  /** 模板标签（karma / heart_demon / sect / tribulation 等，导演权重用） */
  tags?: string[];
  /** 仅在特定势力关系/大比年份加权（faction 等） */
  options: EventOption[];
}

export interface DiceRoll {
  /** 骰面 1-100 */
  roll: number;
  /** 属性加值 */
  attrBonus: number;
  /** 额外加值 */
  extraBonus: number;
  /** 总加值 */
  totalBonus: number;
  /** 难度 */
  dc: number;
  /** 总值 */
  total: number;
  /** 是否成功 */
  success: boolean;
  /** 检定属性名 */
  attr: string;
  /** 是否大成功（骰面 >= 96 且成功） */
  crit: boolean;
  /** 是否大失败（骰面 <= 5 且失败） */
  fumble: boolean;
}

export interface LogEntry {
  year: number;
  month: number;
  age: number;
  text: string;
  kind: 'event' | 'system' | 'dice' | 'breakthrough' | 'death' | 'combat';
}

export interface PendingEvent {
  templateId: string;
  year: number;
  /** 触发时的月份（1-12） */
  month?: number;
}

export type KarmaKind = '恩' | '仇' | '债' | '约' | '缘';

export interface Faction {
  id: string;
  name: string;
  alignment: '正道' | '魔道' | '商盟' | '散修';
  power: number;
  wealth: number;
  /** 势力驻地地格 id 列表 */
  territory: number[];
  /** 对玩家的态度 -100..100 */
  relation: number;
}

export interface NpcMemory {
  turn: number;
  text: string;
  weight: number;
}

export interface Npc {
  id: number;
  name: string;
  role: string;
  factionId: string;
  locationId: number;
  realmId: number;
  age: number;
  lifespan: number;
  alive: boolean;
  /** 是否在活跃环（参与月度 tick） */
  active: boolean;
  trait: string;
  /** 信任 / 怨恨 / 恩情 0-100 */
  trust: number;
  grudge: number;
  gratitude: number;
  memories: NpcMemory[];
  lastMetTurn: number;
  met: boolean;
  /** 上次赠礼回合（赠礼冷却用） */
  lastGiftTurn?: number;
  /** P15：NPC 自主目标 */
  goals?: AgentGoal[];
  /** P15：结构化记忆（容量 ≤32） */
  agentMemories?: AgentMemory[];
  /** P15：对玩家的综合评价 -100..100 */
  opinionOfPlayer?: number;
  /** P15：上次制定计划的回合 */
  lastPlanTurn?: number;
  /** P15：家/常驻地格 */
  homeTileId?: number;
}

// ── P15 世界模拟类型 ─────────────────────────────────────────

export type TileResourceKind = 'spirit_vein' | 'herb_field' | 'ore' | 'beast' | 'none';

/** 地格资源储量（0-100）与年恢复量 */
export interface TileResourceState {
  tileId: number;
  kind: TileResourceKind;
  amount: number;
  regenPerYear: number;
  exhausted: boolean;
}

/** 灵气潮汐（四个区域：6×4 地图按列均分为 0..3 区） */
export interface QiTide {
  phase: 'ebb' | 'normal' | 'flow';
  intensity: number;
  regionId: number;
  sinceTurn: number;
}

/** 势力运行态：首领、职位、库存、领地、资源开采与外交立场 */
export interface FactionState {
  id: string;
  leaderNpcId: number | null;
  positions: Record<string, number | null>;
  treasury: number;
  territoryTileIds: number[];
  resourceTileIds: number[];
  stance: Record<string, number>;
  activeWorldEventIds: string[];
  lastDecisionTurn: number;
}

/** 世界大事件实例 */
export interface WorldEventState {
  id: string;
  templateId: string;
  title: string;
  startedTurn: number;
  endsTurn: number | null;
  scope: { tileId?: number; factionId?: string; regionId?: number };
  severity: Severity;
  announced: boolean;
  /** P22：AI 世界提案给出的缘由（≤40字，仅展示/编年史用，不带数值效果） */
  reason?: string;
}

/** 编年史条目 */
export interface ChronicleEntry {
  id: number;
  turn: number;
  year: number;
  month: number;
  scope: { world?: true; factionId?: string; npcIds?: number[]; tileId?: number };
  kind: 'faction' | 'npc' | 'resource' | 'event' | 'player' | 'tide';
  title: string;
  text: string;
  importance: 1 | 2 | 3;
  seen: boolean;
}

/** 市井传闻（纯展示态，不入状态指纹） */
export interface WorldRumor {
  id: number;
  createdTurn: number;
  expiresTurn: number;
  topic: 'faction' | 'event' | 'npc' | 'player' | 'market' | 'tide';
  text: string;
  truth: number;
  aboutFactionId?: string;
  aboutNpcId?: number;
  aboutTileId?: number;
}

/** 坊市行情 */
export interface MarketState {
  prices: Record<string, number>;
  history: Record<string, number[]>;
  lastUpdateTurn: number;
}

/** 世界大事件模板（与 EventTemplate 分离，由世界模拟层生成并公告） */
export interface WorldEventTemplate {
  id: string;
  title: string;
  text: string;
  durationMonths: number;
  severity: Severity;
  trigger: string;
  effects: {
    qiBonus?: number;
    priceMult?: number;
  };
}

// ── P15 NPC 自主代理类型 ─────────────────────────────────────

export type AgentNeed = 'cultivate' | 'safety' | 'wealth' | 'status' | 'bond' | 'revenge' | 'rest';

export type AgentGoalKind =
  | 'breakthrough'
  | 'learn_technique'
  | 'earn_stones'
  | 'seek_ally'
  | 'avenge'
  | 'rise_rank'
  | 'explore'
  | 'found_sect'
  | 'raise_disciple'
  | 'repaid';

export type AgentStepKind = 'move' | 'cultivate' | 'social' | 'work' | 'seek_item' | 'fight' | 'rest' | 'apply_sect';

export interface AgentPlanStep {
  kind: AgentStepKind;
  target?: number | string;
  done: boolean;
}

export interface AgentGoal {
  id: string;
  kind: AgentGoalKind;
  targetNpcId?: number;
  targetPlayer?: boolean;
  targetTileId?: number;
  targetFactionId?: string;
  priority: number;
  progress: number;
  createdTurn: number;
  deadlineTurn: number;
  steps: AgentPlanStep[];
  /** P22：AI 提出该目标时的简短缘由（仅展示，≤40 字） */
  rationale?: string;
}

export interface AgentMemory {
  id: number;
  turn: number;
  kind: 'event' | 'social' | 'world' | 'betrayal' | 'favor' | 'rumor';
  subjectNpcId?: number;
  subjectPlayer?: boolean;
  text: string;
  importance: 1 | 2 | 3 | 4 | 5;
  emotional: number;
}

export interface RelationshipBond {
  a: number;
  b: number;
  trust: number;
  trustAsym: { a: number; b: number };
  kind: 'stranger' | 'ally' | 'friend' | 'rival' | 'enemy' | 'kin' | 'master' | 'disciple' | 'lover';
  sinceTurn: number;
  lastEventTurn: number;
  events: Array<{ turn: number; kind: string; delta: number; text: string }>;
}

/** 玩家侧评价（P15 起预留，P17 启用完整反馈） */
export interface PlayerOpinion {
  npcId: number;
  affinity: number;
  respect: number;
  fear: number;
  lastUpdatedTurn: number;
}

export type RippleKind = 'sect_join' | 'sect_leave' | 'breakthrough' | 'battle_win' | 'battle_lose' | 'provoke' | 'kindness' | 'betray';

/** 玩家行为涟漪（P18）：在 NPC 间逐月扩散，最多 2 跳，写入传闻与记忆 */
export interface Ripple {
  id: number;
  turn: number;
  kind: RippleKind;
  text: string;
  targetNpcId?: number;
  tileId?: number;
  sectId?: string;
  severity: 1 | 2 | 3;
  hops: number;
  spreadTo: number[];
}

export interface KarmaEntry {
  id: number;
  kind: KarmaKind;
  npcId: number;
  text: string;
  createdTurn: number;
  dueTurn: number;
  weight: number;
  resolved: boolean;
  failed?: boolean;
}

export type GamePhase = 'title' | 'playing' | 'event' | 'result' | 'combat' | 'dead';

export interface GameState {
  version: number;
  seed: number;
  rngCounter: number;
  phase: GamePhase;
  character: Character;
  /** 已过去的月份数（自开局起） */
  year: number;
  /** 当前月 1-12（由 year 推出，冗余存一份便于展示） */
  month: number;
  /** 当前可用精力点 */
  energy: number;
  /** 本世累计闭关年数（统计用） */
  retreatYears: number;
  /** 当前待选事件 */
  pendingEvent: PendingEvent | null;
  /** 已触发过的模板 id（用于 once） */
  usedTemplates: string[];
  /** 模板 -> 最近触发的回合序号（用于同事件冷却） */
  templateLastTurn: Record<string, number>;
  /** 当前回合数（自开局起，= 已过月份数） */
  turn: number;
  /** 最近一次掷骰结果（供 UI 展示公示骰） */
  lastRoll: DiceRoll | null;
  /** 最近一次事件结算描述（供 UI 展示） */
  lastResolution: { title: string; lines: string[]; roll: DiceRoll | null } | null;
  /** 突破后待展示的结算条 */
  breakthroughFlash: { realmName: string; lifespanBefore: number; lifespanAfter: number; text: string } | null;
  logs: LogEntry[];
  /** 本局是否已死亡 */
  dead: boolean;
  deathReason: string;
  /** 本局统计 */
  stats: {
    eventsResolved: number;
    breakthroughs: number;
    combats: number;
    tribulations: number;
    karmaResolved: number;
    sectJoined?: number;
    sectLeft?: number;
    sectPromoted?: number;
    sectTasks?: number;
    sectExams?: number;
    ripplesRecorded?: number;
    rippleHeard?: number;
    examsWon?: number;
  };
  /** 结算：传承点 */
  legacyPoints: number;
  /** 最终结局 id */
  endingId: string | null;
  /** 世界地图（24 格，由 seed 决定） */
  world: WorldTile[];
  /** 玩家当前所在地格 id */
  pos: number;
  /** 势力 */
  factions: Faction[];
  /** NPC 池 */
  npcs: Npc[];
  /** 因果账本 */
  karma: KarmaEntry[];
  /** 事件导演：紧张度 0-100（每月衰减，风暴事件推高） */
  tension: number;
  /** 事件导演：上一事件严重度（禁止连续 storm） */
  lastSeverity: Severity | null;
  /** 事件导演：最近 8 个事件模板 id（防重/统计） */
  recentEvents: string[];
  /** 事件导演：连续 calm 次数（连续 2 次后强制 stir+） */
  calmStreak: number;
  /** 事件导演：上次事件发生的回合（平静保底用） */
  lastEventTurn: number;
  /** 进行中的战斗（无战斗时为 null） */
  pendingCombat: CombatState | null;
  /** 宗门状态（P6） */
  sectState: SectState;
  /** 轮回元进度（P7） */
  meta: MetaProgress;
  /** 本世开局原始参数（P14：供命令账本重建与逐帧回放校验） */
  replayOrigin?: {
    seed: number;
    counter: number;
    draft: CharacterDraft;
    metaStart: MetaProgress;
    aiEnabled?: boolean;
  };
  /** 回放账本（P14，仅存储于存档层，不随状态指纹变化） */
  replay?: import('./replay').ReplayLedger;
  /** P15 世界模拟态 */
  tileResources?: TileResourceState[];
  qiTides?: QiTide[];
  factionStates?: FactionState[];
  worldEvents?: WorldEventState[];
  relationshipEdges?: RelationshipBond[];
  chronicle?: ChronicleEntry[];
  rumors?: WorldRumor[];
  market?: MarketState;
  foreshadows?: unknown[];
  playerOpinions?: PlayerOpinion[];
  rippleQueue?: Ripple[];
}

export type AiProviderMode = 'rule' | 'openai' | 'ollama' | 'dsh';

export interface GameSettings {
  sound: boolean;
  fontSize: 'small' | 'normal' | 'large';
  aiProposalEnabled: boolean;
  showSeed: boolean;
  /** P19：AI 提供方模式（默认 rule = 纯离线） */
  aiMode: AiProviderMode;
  /** OpenAI 兼容 / Ollama / DSH 端点（http/https） */
  aiEndpoint: string;
  aiModel: string;
  /** 每回合最多调用次数 */
  aiBudgetPerTurn: number;
  /** 每日调用上限 */
  aiDailyCallCap: number;
}

export interface Combatant {
  name: string;
  hp: number;
  maxHp: number;
  attack: number;
  defense: number;
  speed: number;
  /** 灵力（法诀消耗） */
  mana: number;
  maxMana: number;
  techniques: string[];
  treasures: string[];
  /** 是否为玩家 */
  isPlayer: boolean;
}

export interface CombatState {
  player: Combatant;
  enemy: Combatant;
  turn: number;
  log: string[];
  finished: boolean;
  playerWon: boolean;
  /** 玩家本回合是否处于防御姿态（受伤减半，结算后清零） */
  defending?: boolean;
  /** 玩家护盾值（抵挡伤害，回合末衰减） */
  shield?: number;
  /** 敌方护盾值 */
  enemyShield?: number;
  /** 灵兽护主是否已触发 */
  beastShieldUsed?: boolean;
  /** 敌人来源（遭遇战 / 事件） */
  enemyKind?: 'beast' | 'rogue' | 'cultivator';
  /** 战斗上下文：胜利/失败后应用的效果 id（由引擎解析） */
  source?: { type: 'event'; templateId: string; optionId: string } | { type: 'wander' } | { type: 'sectTask'; taskId: string } | { type: 'grandExam' };
  /** 失败惩罚基准（记录进入战斗前的气血） */
  hpBefore?: number;
  /** 敌人境界相对玩家的偏移（胜利奖励与失败致死判定用） */
  enemyRealmOffset?: number;
}

export interface Technique {
  id: string;
  name: string;
  grade: '凡' | '黄' | '玄' | '地' | '天';
  description: string;
  /** 战斗中使用效果 */
  combatEffect?: {
    damageMultiplier?: number;
    heal?: number;
    shield?: number;
    manaCost: number;
  };
  /** 被动属性加成 */
  passive?: Partial<Attributes>;
  /** 突破加成 */
  breakthroughBonus?: number;
}

export interface Treasure {
  id: string;
  name: string;
  grade: '凡' | '黄' | '玄' | '地' | '天';
  description: string;
  passive?: Partial<Attributes>;
  breakthroughBonus?: number;
  /** 战斗攻击加成 */
  attackBonus?: number;
  /** 战斗防御加成 */
  defenseBonus?: number;
}

export interface SpiritBeast {
  id: string;
  name: string;
  description: string;
  /** 品阶（坊市门槛/价格用） */
  grade?: '凡' | '黄' | '玄' | '地' | '天';
  passive?: Partial<Attributes>;
  /** 每场战斗一次：抵挡致命伤 */
  shieldOnce?: boolean;
  /** 事件加值 */
  luckBonus?: number;
  /** 突破成功率加成（百分点） */
  breakthroughBonus?: number;
}

export interface SectTaskState {
  id: string;
  templateId: string;
  status: 'active' | 'done' | 'failed';
  acceptedTurn: number;
}

export interface SectState {
  /** 宗门任务记录（保留最近 20 条） */
  tasks: SectTaskState[];
  /** 任务冷却截止回合 */
  taskCooldownUntil: number;
  lastTaskTurn: number;
  /** 下一次大比年份（year 为自开局起的年数） */
  examYear: number;
  examPending: boolean;
  lastExamResult: string;
  lastExamYear: number;
  lastPromoteTurn: number;
}

export interface Sect {
  id: string;
  name: string;
  description: string;
  ranks: string[];
  /** 每级职位所需贡献 */
  rankRequirements: number[];
  /** 入门要求 */
  joinRequirement: {
    minRealm?: number;
    minAttr?: Partial<Attributes>;
  };
}

export interface Ending {
  id: string;
  title: string;
  description: string;
  condition: (state: GameState) => boolean;
  priority: number;
}
