// 万劫问仙 · 金手指（阶段16 大世界重构：开局随机抽取，六条路线玩法各异）
// 全部为确定性纯函数：不依赖 DOM；随机源由状态派生种子，保证模拟器可复现。
// 本模块只改状态并返回文案，见闻日志由上层（app/UI）写入。
import { GOLDEN_FINGERS, goldenFingerDef, type GoldenFingerDef } from './constants';
import { addItem, removeItem } from './arts';
import { createRng } from './rng';
import type { GameState } from './types';

export interface FingerResult {
  ok: boolean;
  msg: string;
}

/** 金手指主动技能冷却（游戏毫秒，playTimeMs 口径） */
export const FINGER_COOLDOWN_MS = 45000;
/** 随身空间灵草成熟所需时间（游戏毫秒） */
export const SPACE_GROW_MS = 90000;
/** 随身空间灵田畦数 */
export const SPACE_PLOTS = 3;

const HERBS = ['herb_dew', 'herb_fire', 'herb_ice', 'herb_sun'] as const;

function flagNum(state: GameState, key: string): number {
  const v = state.flags?.[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

function setFlag(state: GameState, key: string, value: number | string): void {
  if (!state.flags) state.flags = {};
  state.flags[key] = value;
}

/** 确定性种子：世界种子 × 轮次 × 使用次数 */
function fingerSeed(state: GameState, salt: number): number {
  const uses = flagNum(state, 'fingerUses');
  const s =
    ((state.seed | 0) ^ Math.imul((state.turn | 0) + 1, 7919) ^ Math.imul(uses + 1, 104729) ^ Math.imul(salt, 31)) >>> 0;
  return s || 1;
}

export function fingerOf(state: GameState): GoldenFingerDef | undefined {
  return goldenFingerDef(state.character.goldenFinger);
}

export function fingerIdOf(state: GameState): string {
  return state.character.goldenFinger ?? '';
}

/** 修为被动倍率（戒指老爷爷 +15%） */
export function fingerCultivationMult(state: GameState): number {
  return fingerIdOf(state) === 'elder' ? 1.15 : 1;
}

/** 灵石被动倍率（系统面板 +15%） */
export function fingerStoneMult(state: GameState): number {
  return fingerIdOf(state) === 'system' ? 1.15 : 1;
}

/** 采集额外产量（小绿瓶 / 随身空间 +1 株） */
export function fingerGatherBonus(state: GameState): number {
  const id = fingerIdOf(state);
  return id === 'bottle' || id === 'space' ? 1 : 0;
}

/** 藏锋伤害倍率（扮猪吃虎示弱时 +30%） */
export function pigDamageMult(state: GameState): number {
  return state.flags?.pigHidden === true || state.flags?.pigHidden === 1 ? 1.3 : 1;
}

export function isPigHidden(state: GameState): boolean {
  return state.flags?.pigHidden === true || state.flags?.pigHidden === 1;
}

/** 系统任务进度累计（由采集 / 探索 / 赚取灵石等结算点调用） */
export function recordSystemGather(state: GameState, n: number): void {
  if (fingerIdOf(state) !== 'system' || n <= 0) return;
  setFlag(state, 'sysGather', flagNum(state, 'sysGather') + n);
}

export function recordSystemVisit(state: GameState): void {
  if (fingerIdOf(state) !== 'system') return;
  setFlag(state, 'sysVisit', flagNum(state, 'sysVisit') + 1);
}

export function recordSystemStones(state: GameState, n: number): void {
  if (fingerIdOf(state) !== 'system' || n <= 0) return;
  setFlag(state, 'sysStones', flagNum(state, 'sysStones') + n);
}

export interface SystemTask {
  id: 'gather' | 'visit' | 'stones';
  label: string;
  progress: number;
  target: number;
  claimable: boolean;
  rewardDesc: string;
}

export function systemTasks(state: GameState): SystemTask[] {
  const g = flagNum(state, 'sysGather');
  const v = flagNum(state, 'sysVisit');
  const s = flagNum(state, 'sysStones');
  return [
    { id: 'gather', label: '【每日】采集灵材', progress: Math.min(3, g), target: 3, claimable: g >= 3, rewardDesc: '灵石 +30' },
    { id: 'visit', label: '【每日】探索地标', progress: Math.min(2, v), target: 2, claimable: v >= 2, rewardDesc: '回气丹 ×1' },
    { id: 'stones', label: '【进阶】赚取灵石', progress: Math.min(50, s), target: 50, claimable: s >= 50, rewardDesc: '修为 +(25+境界×5)' },
  ];
}

export function claimSystemTask(state: GameState, taskId: SystemTask['id']): FingerResult {
  if (fingerIdOf(state) !== 'system') return { ok: false, msg: '你并未觉醒系统面板。' };
  const task = systemTasks(state).find((t) => t.id === taskId);
  if (!task || !task.claimable) return { ok: false, msg: '任务进度不足，继续努力。' };
  const c = state.character;
  if (taskId === 'gather') {
    setFlag(state, 'sysGather', flagNum(state, 'sysGather') - 3);
    c.spiritStones += 30;
    return { ok: true, msg: '系统任务完成：灵石 +30。' };
  }
  if (taskId === 'visit') {
    setFlag(state, 'sysVisit', flagNum(state, 'sysVisit') - 2);
    addItem(state, 'pill_heal', 1);
    return { ok: true, msg: '系统任务完成：获得回气丹 ×1。' };
  }
  setFlag(state, 'sysStones', flagNum(state, 'sysStones') - 50);
  const gain = 25 + c.realmIndex * 5;
  c.cultivation += gain;
  return { ok: true, msg: `系统任务完成：修为 +${gain}。` };
}

const ELDER_TIPS = [
  '墨尘子：「修行如逆水行舟，不进则退。闭关时试着放平心气，心魔自退。」',
  '墨尘子：「此界灵气分布有其脉络，近灵脉之地突破更顺。老夫当年……」',
  '墨尘子：「切莫贪功。根基不稳，金丹难凝。」',
  '墨尘子：「老夫这戒指里还藏着不少残篇，可惜残缺太甚……」',
  '墨尘子：「大道五十，天衍四九。记住，莫信天命，信自己。」',
];

/** 戒指老爷爷「请教」：冷却后获得修为与随机点拨 */
export function elderConsult(state: GameState): FingerResult {
  if (fingerIdOf(state) !== 'elder') return { ok: false, msg: '你的戒指里空无一人。' };
  const until = flagNum(state, 'fingerCd');
  if (state.playTimeMs < until) {
    return { ok: false, msg: `墨尘子正在闭目养神，约 ${Math.ceil((until - state.playTimeMs) / 1000)} 秒后再请教。` };
  }
  const gain = 10 + state.character.realmIndex * 5;
  state.character.cultivation += gain;
  setFlag(state, 'fingerCd', state.playTimeMs + FINGER_COOLDOWN_MS);
  const tip = ELDER_TIPS[flagNum(state, 'fingerUses') % ELDER_TIPS.length];
  setFlag(state, 'fingerUses', flagNum(state, 'fingerUses') + 1);
  return { ok: true, msg: `${tip}（修为 +${gain}）` };
}

/** 每日签到：按游戏日计数（1 日 = 600000ms，与时辰系统一致），连签递增 */
export function signIn(state: GameState): FingerResult {
  if (fingerIdOf(state) !== 'signin') return { ok: false, msg: '面板上并没有签到按钮。' };
  const day = Math.floor(state.playTimeMs / 600000);
  if (flagNum(state, 'signDay') === day && flagNum(state, 'signStreak') > 0) {
    return { ok: false, msg: '今日已签到，明日再来。' };
  }
  const prevStreak = flagNum(state, 'signStreak');
  const streak = flagNum(state, 'signDay') === day - 1 ? prevStreak + 1 : 1;
  const stones = 20 + (streak - 1) * 8;
  state.character.spiritStones += stones;
  setFlag(state, 'signDay', day);
  setFlag(state, 'signStreak', streak);
  setFlag(state, 'fingerUses', flagNum(state, 'fingerUses') + 1);
  if (streak % 7 === 0) {
    addItem(state, 'pill_qi', 1);
    return { ok: true, msg: `签到第 ${streak} 日：灵石 +${stones}，额外大奖——聚气丹 ×1！` };
  }
  return { ok: true, msg: `签到第 ${streak} 日：灵石 +${stones}。` };
}

/** 小绿瓶「催熟」：冷却后得珍稀灵草 */
export function bottleRipen(state: GameState): FingerResult {
  if (fingerIdOf(state) !== 'bottle') return { ok: false, msg: '你没有小绿瓶。' };
  const until = flagNum(state, 'fingerCd');
  if (state.playTimeMs < until) {
    return { ok: false, msg: `灵液尚在蕴养，约 ${Math.ceil((until - state.playTimeMs) / 1000)} 秒后可再催熟。` };
  }
  const rng = createRng(fingerSeed(state, 7));
  const herb = rng.pick(HERBS);
  addItem(state, herb, 1);
  let extra = '';
  if (rng.chance(0.3)) {
    addItem(state, 'crystal', 1);
    extra = '，并凝出一枚灵晶';
  }
  setFlag(state, 'fingerCd', state.playTimeMs + FINGER_COOLDOWN_MS);
  setFlag(state, 'fingerUses', flagNum(state, 'fingerUses') + 1);
  return { ok: true, msg: `小绿瓶灵液滴落，催熟出灵草——${herb}${extra}。` };
}

export interface SpacePlot {
  crop: string | null;
  plantedAt: number;
}

/** 解析随身空间灵田（旧档缺失时初始化为空田） */
export function spacePlots(state: GameState): SpacePlot[] {
  const raw = state.flags?.spacePlots;
  if (typeof raw === 'string' && raw) {
    try {
      const arr = JSON.parse(raw) as unknown;
      if (Array.isArray(arr)) {
        const out: SpacePlot[] = [];
        for (let i = 0; i < SPACE_PLOTS; i++) {
          const item = arr[i] as { crop?: unknown; plantedAt?: unknown } | undefined;
          out.push({
            crop: typeof item?.crop === 'string' ? item.crop : null,
            plantedAt: typeof item?.plantedAt === 'number' ? item.plantedAt : 0,
          });
        }
        return out;
      }
    } catch {
      /* 解析失败按空田处理 */
    }
  }
  return Array.from({ length: SPACE_PLOTS }, () => ({ crop: null, plantedAt: 0 }));
}

function saveSpacePlots(state: GameState, plots: SpacePlot[]): void {
  setFlag(state, 'spacePlots', JSON.stringify(plots));
}

export function spacePlant(state: GameState, plotIndex: number, crop: string): FingerResult {
  if (fingerIdOf(state) !== 'space') return { ok: false, msg: '你没有随身空间。' };
  if (plotIndex < 0 || plotIndex >= SPACE_PLOTS) return { ok: false, msg: '并无此畦灵田。' };
  if (!(HERBS as readonly string[]).includes(crop)) return { ok: false, msg: '空间里只能种灵草。' };
  const plots = spacePlots(state);
  if (plots[plotIndex].crop) return { ok: false, msg: '这畦田里已有灵草，待收获后再播种。' };
  if (!removeItem(state, crop, 1)) return { ok: false, msg: '行囊中没有此灵草。' };
  plots[plotIndex] = { crop, plantedAt: state.playTimeMs };
  saveSpacePlots(state, plots);
  return { ok: true, msg: `已在随身空间播下${crop}，约 ${Math.round(SPACE_GROW_MS / 1000)} 秒后可收获 ×3。` };
}

export function spaceHarvest(state: GameState, plotIndex: number): FingerResult {
  if (fingerIdOf(state) !== 'space') return { ok: false, msg: '你没有随身空间。' };
  if (plotIndex < 0 || plotIndex >= SPACE_PLOTS) return { ok: false, msg: '并无此畦灵田。' };
  const plots = spacePlots(state);
  const plot = plots[plotIndex];
  if (!plot.crop) return { ok: false, msg: '这畦田空着，先播种灵草。' };
  const grown = state.playTimeMs - plot.plantedAt;
  if (grown < SPACE_GROW_MS) {
    return { ok: false, msg: `灵草尚未成熟，还差约 ${Math.ceil((SPACE_GROW_MS - grown) / 1000)} 秒。` };
  }
  addItem(state, plot.crop, 3);
  const crop = plot.crop;
  plots[plotIndex] = { crop: null, plantedAt: 0 };
  saveSpacePlots(state, plots);
  setFlag(state, 'fingerUses', flagNum(state, 'fingerUses') + 1);
  return { ok: true, msg: `随身空间灵田大丰收：${crop} ×3。` };
}

/** 扮猪吃虎：切换藏锋状态 */
export function pigToggle(state: GameState): FingerResult {
  if (fingerIdOf(state) !== 'pig') return { ok: false, msg: '你不会收敛气息的法门。' };
  const hidden = !isPigHidden(state);
  setFlag(state, 'pigHidden', hidden ? 1 : 0);
  return {
    ok: true,
    msg: hidden ? '你收敛气息，藏锋于鞘——出手伤害 +30%，旁人只当你是凡人。' : '你不再藏锋，境界气息显露无遗。',
  };
}

export { GOLDEN_FINGERS };
