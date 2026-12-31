// 万劫问仙 · 修炼系统（阶段 17）：闭关快进、心魔、灵根升阶、体质蜕变
// 纯规则层：函数只改状态并返回结果文案，见闻/存档/提示由上层（app/sim/UI）处理。
import { AGE_MS_PER_YEAR, REALMS } from './constants';
import { constitutionDef, nextConstitution, normalizeConstitutionId, spiritRootByName } from './character';
import { advanceAge, addJournal } from './game';
import { fingerCultivationMult } from './golden';
import { syncTechniqueStats, techniqueCultivationMult } from './techniques';
import { SPIRIT_ROOTS } from './constants';
import type { GameState } from './types';

export interface SeclusionTier {
  id: string;
  name: string;
  desc: string;
  /** 闭关时长（年） */
  years: number;
}

/** 闭关档位：静坐调息 / 短关 / 长闭关 / 死关 */
export const SECLUSION_TIERS: SeclusionTier[] = [
  { id: 'sit', name: '静坐调息', desc: '约一月，稍作修为，心魔微增。', years: 1 / 12 },
  { id: 'short', name: '闭关一年', desc: '稳扎稳打，修为可观。', years: 1 },
  { id: 'long', name: '长闭关 · 五载', desc: '五年苦修，心魔渐生。', years: 5 },
  { id: 'deep', name: '死关 · 二十年', desc: '二十年一念之间，也是走火入魔的一念。', years: 20 },
];

export function seclusionTier(id: string): SeclusionTier {
  return SECLUSION_TIERS.find((t) => t.id === id) ?? SECLUSION_TIERS[1];
}

/** 心魔达到此值时破境被阻（须先以历练/静心消解） */
export const DEMON_BLOCK_THRESHOLD = 90;
/** 闭关年限内修为产出：当前境界所需修为的比例（每年） */
export const SECLUSION_YIELD_PER_YEAR = 0.055;
/** 每年灵根淬炼进度 */
export const ROOT_PROGRESS_PER_YEAR = 2.5;
/** 每年体质淬炼进度 */
export const CONSTITUTION_PROGRESS_PER_YEAR = 2;

/** 补齐旧档缺失字段并钳制到合法范围（幂等）：开局/读档时调用一次 */
export function ensureCultivation(state: GameState): void {
  const c = state.character;
  const demon = typeof c.innerDemon === 'number' && Number.isFinite(c.innerDemon) ? c.innerDemon : 0;
  c.innerDemon = Math.max(0, Math.min(100, demon));
  c.constitution = normalizeConstitutionId(c.constitution);
  const root = typeof c.rootProgress === 'number' && Number.isFinite(c.rootProgress) ? c.rootProgress : 0;
  c.rootProgress = Math.max(0, Math.min(99, root));
  const cons = typeof c.constitutionProgress === 'number' && Number.isFinite(c.constitutionProgress) ? c.constitutionProgress : 0;
  c.constitutionProgress = Math.max(0, Math.min(99, cons));
}

/** 当前心魔值（已归一化） */
export function innerDemonOf(state: GameState): number {
  ensureCultivation(state);
  return state.character.innerDemon ?? 0;
}

/** 心魔是否已大到阻碍破境 */
export function demonBlocksBreakthrough(state: GameState): boolean {
  return innerDemonOf(state) >= DEMON_BLOCK_THRESHOLD;
}

/** 历练消解心魔（采集 / 探索 / 战斗胜利时调用），不低于 0 */
export function relieveDemon(state: GameState, amount: number): void {
  ensureCultivation(state);
  const c = state.character;
  c.innerDemon = Math.max(0, Math.min(100, (c.innerDemon ?? 0) - Math.max(0, amount)));
}

/** 灵根修为倍率：天灵根 ×1.3 … 伪灵根 ×1 */
export function rootCultivationMult(state: GameState): number {
  return 1 + spiritRootByName(state.character.spiritRoot).bonus;
}

/** 每年心魔增长：境界越高越难压，体质抗性与心境（mind）可减免 */
function demonGainPerYear(state: GameState): number {
  const c = state.character;
  const constitution = constitutionDef(c.constitution);
  const mindFactor = Math.max(0.55, Math.min(1.15, 1.3 - c.attributes.mind / 100));
  return 6 * (1 + c.realmIndex * 0.35) * (1 - constitution.demonResist) * mindFactor;
}

export interface SeclusionResult {
  ok: boolean;
  msg: string;
  years: number;
  /** 本次所得修为（走火入魔时为回噬扣除后的净值，可为负） */
  cultivationGain: number;
  /** 本次心魔增量（若走火入魔，已按回退后计） */
  innerDemonGain: number;
  backlash: boolean;
  rootUp: string | null;
  constitutionUp: string | null;
  /** 闭关期间寿元已尽 */
  diedOfAge: boolean;
}

/**
 * 闭关一次：快进时间、修为按灵根/体质/功法/金手指倍率结算、
 * 心魔累积（满 100 走火入魔）、灵根与体质进度推进（可能升阶/蜕变）。
 */
export function seclude(state: GameState, tierId: string): SeclusionResult {
  const tier = seclusionTier(tierId);
  const c = state.character;
  ensureCultivation(state);
  const need = REALMS[Math.min(c.realmIndex, REALMS.length - 1)].cultivationNeeded;
  const mult =
    rootCultivationMult(state) *
    (1 + constitutionDef(c.constitution).cultivationBonus) *
    techniqueCultivationMult(state) *
    fingerCultivationMult(state);
  let gain = Math.round(need * SECLUSION_YIELD_PER_YEAR * tier.years * mult);
  if (gain < 1) gain = 1;
  const demonGain = demonGainPerYear(state) * tier.years;
  const before = c.innerDemon ?? 0;
  let demonNow = Math.min(100, before + demonGain);
  // 闭关期间气血灵力缓缓恢复（先恢复，后回噬，避免回噬被恢复抵消）
  c.hp = Math.min(c.maxHp, c.hp + Math.round(c.maxHp * 0.1 * tier.years));
  c.mp = c.maxMp;
  let backlash = false;
  let backlashNote = '';
  if (demonNow >= 100 && before < 100) {
    backlash = true;
    const hpLoss = Math.round(c.maxHp * 0.35);
    c.hp = Math.max(1, c.hp - hpLoss);
    const cultLoss = Math.round(Math.max(0, c.cultivation + gain) * 0.25);
    gain -= cultLoss;
    demonNow = 65;
    backlashNote = `走火入魔！气血 -${hpLoss}，修为倒转 -${cultLoss}，心魔回落至 65。`;
  }
  c.cultivation = Math.max(0, c.cultivation + gain);
  c.innerDemon = demonNow;

  // 时间快进：年龄与游玩时长同步推进
  const deltaMs = Math.round(tier.years * AGE_MS_PER_YEAR);
  state.playTimeMs += deltaMs;
  const diedOfAge = advanceAge(state, deltaMs);

  // 灵根淬炼：进度满 100 则升阶（伪 → 真 → 玄 → 地 → 天）
  let rootUp: string | null = null;
  c.rootProgress = (c.rootProgress ?? 0) + tier.years * ROOT_PROGRESS_PER_YEAR * (1 + c.realmIndex * 0.15);
  const rootIdx = SPIRIT_ROOTS.findIndex((r) => r.name === c.spiritRoot);
  if (c.rootProgress >= 100 && rootIdx > 0) {
    c.rootProgress -= 100;
    c.spiritRoot = SPIRIT_ROOTS[rootIdx - 1].name;
    rootUp = c.spiritRoot;
  }
  if (c.rootProgress >= 100) c.rootProgress = 99;

  // 体质淬炼：进度满 100 则蜕变（凡体 → 灵体 → 玉体 → 道体）
  let constitutionUp: string | null = null;
  c.constitutionProgress = (c.constitutionProgress ?? 0) + tier.years * CONSTITUTION_PROGRESS_PER_YEAR * (1 + c.realmIndex * 0.15);
  const next = nextConstitution(c.constitution);
  if (c.constitutionProgress >= 100 && next) {
    c.constitutionProgress -= 100;
    c.constitution = next.id;
    constitutionUp = next.name;
    syncTechniqueStats(state);
  }
  if (c.constitutionProgress >= 100) c.constitutionProgress = 99;

  const parts = [
    `闭关${tier.years >= 1 ? `${tier.years} 年` : '一月'}结束，修为 ${gain >= 0 ? '+' : ''}${gain}，心魔 +${Math.round(demonNow - before)}（现 ${Math.round(demonNow)}）。`,
  ];
  if (backlashNote) parts.push(backlashNote);
  if (rootUp) parts.push(`灵根淬炼圆满，升阶为「${rootUp}」！`);
  if (constitutionUp) parts.push(`体质蜕变，晋为「${constitutionUp}」！`);
  const msg = parts.join('');
  addJournal(state, `闭关${tier.years >= 1 ? tier.years + ' 年' : ' 一月'}`, msg, 'story');
  return {
    ok: true,
    msg,
    years: tier.years,
    cultivationGain: gain,
    innerDemonGain: Math.round(demonNow - before),
    backlash,
    rootUp,
    constitutionUp,
    diedOfAge,
  };
}
