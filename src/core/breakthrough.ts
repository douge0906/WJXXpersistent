// 万劫问仙 · 境界突破与天劫（确定性规则层）
// 修为达到当前境界需求即可破境；踏入元婴（realmIndex >= 3）及以上须渡天劫。
import { REALMS, TRIBULATION_FROM_REALM, realmName } from './constants';
import type { GameState } from './types';
import { addJournal, forceBreakthrough } from './game';
import { ensureArts, itemCount, removeItem } from './arts';
import { ensureCave } from './cave';

/** 运功抵御一波天雷消耗的灵力 */
export const TRIBULATION_GUARD_MP = 12;

export interface BreakthroughStatus {
  ready: boolean;
  has: number;
  need: number;
  realmIndex: number;
  nextRealm: string | null;
  needsTribulation: boolean;
  maxed: boolean;
}

export function breakthroughStatus(state: GameState): BreakthroughStatus {
  const c = state.character;
  const maxed = c.realmIndex >= REALMS.length - 1;
  const need = REALMS[c.realmIndex]?.cultivationNeeded ?? Infinity;
  const has = c.cultivation;
  return {
    ready: !maxed && has >= need,
    has,
    need,
    realmIndex: c.realmIndex,
    nextRealm: maxed ? null : realmName(c.realmIndex + 1),
    needsTribulation: !maxed && c.realmIndex >= TRIBULATION_FROM_REALM,
    maxed,
  };
}

/** 渡天劫的雷劫波数：随境界递增（元婴 3 波，之后每两境 +1） */
export function tribulationWaves(realmIndex: number): number {
  return 3 + Math.max(0, Math.floor((realmIndex - TRIBULATION_FROM_REALM) / 2));
}

/** 单波天雷基础伤害 */
export function tribulationWaveDamage(state: GameState, waveIndex: number): number {
  const c = state.character;
  const base = 14 + c.realmIndex * 4 + waveIndex * 3;
  // 体魄减伤（最多 35%）
  const bodyCut = Math.min(0.35, c.attributes.physique * 0.003);
  return Math.max(1, Math.round(base * (1 - bodyCut)));
}

export interface TribulationState {
  /** 目标境界下标 */
  targetRealm: number;
  waves: number;
  cleared: number;
  hp: number;
  mp: number;
  log: string[];
  finished: boolean;
  success: boolean;
}

/** 开始渡劫（要求当前已可突破）。不改变角色境界。 */
export function createTribulation(state: GameState): TribulationState {
  const c = state.character;
  return {
    targetRealm: c.realmIndex + 1,
    waves: tribulationWaves(c.realmIndex),
    cleared: 0,
    hp: c.hp,
    mp: c.mp,
    log: [`天劫将至：${realmName(c.realmIndex)} 欲入 ${realmName(c.realmIndex + 1)}，共 ${tribulationWaves(c.realmIndex)} 道天雷。`],
    finished: false,
    success: false,
  };
}

export type TribulationAction = 'guard' | 'resist';

export interface TribulationStep {
  ok: boolean;
  msg: string;
  damage: number;
  finished: boolean;
  success: boolean;
}

/**
 * 承受一道天雷。
 * - guard：运功抵御，消耗 TRIBULATION_GUARD_MP 灵力，伤害减半（灵力不足则只能硬抗）
 * - resist：硬抗，承受全额伤害
 * 引雷会触发天劫减伤类传承天赋（见 core/reincarnation）。
 */
export function takeTribulationWave(
  state: GameState,
  trib: TribulationState,
  action: TribulationAction,
  opts?: { talentReduce?: number; guardianReduce?: number },
): TribulationStep {
  if (trib.finished) {
    return { ok: false, msg: '天劫已落幕。', damage: 0, finished: true, success: trib.success };
  }
  const c = state.character;
  if (trib.cleared >= trib.waves) {
    trib.finished = true;
    trib.success = true;
    return { ok: false, msg: '天雷已尽。', damage: 0, finished: true, success: true };
  }
  const base = tribulationWaveDamage(state, trib.cleared);
  let mult = 1;
  let usedGuard = false;
  if (action === 'guard' && trib.mp >= TRIBULATION_GUARD_MP) {
    trib.mp -= TRIBULATION_GUARD_MP;
    c.mp = trib.mp;
    mult *= 0.5;
    usedGuard = true;
  }
  // 护身阵：受到的伤害 -25%
  if (state.arts?.formation === 'hu_shen') mult *= 0.75;
  // 传承天赋「雷劫不侵」
  if (opts?.talentReduce) mult *= Math.max(0.4, 1 - opts.talentReduce);
  if (opts?.guardianReduce) mult *= Math.max(0.4, 1 - opts.guardianReduce);
  const damage = Math.max(1, Math.round(base * mult));
  trib.hp = Math.max(0, trib.hp - damage);
  c.hp = trib.hp;

  trib.cleared += 1;
  const label = usedGuard ? '运功抵御' : '硬抗';
  let msg = `第 ${trib.cleared} 道天雷（${label}）：气血 -${damage}。`;
  trib.log.push(msg);

  if (trib.hp <= 0) {
    trib.finished = true;
    trib.success = false;
    trib.hp = 1;
    c.hp = 1;
    // 渡劫失败：散去三成所需修为，境界停滞
    const need = REALMS[c.realmIndex].cultivationNeeded;
    const loss = Math.min(c.cultivation, Math.floor(need * 0.3));
    c.cultivation -= loss;
    msg = `第 ${trib.cleared} 道天雷将你击倒（气血 -${damage}），渡劫失败，修为 -${loss}。`;
    trib.log.push(msg);
    addJournal(state, '天劫失败', `冲击${realmName(trib.targetRealm)}未成，天雷难当，修为散去 ${loss}。`, 'system');
  } else if (trib.cleared >= trib.waves) {
    trib.finished = true;
    trib.success = true;
    msg = `最后一道天雷落下（气血 -${damage}），雷云散尽！`;
    trib.log.push(msg);
  }
  return { ok: true, msg, damage, finished: trib.finished, success: trib.success };
}

/** 天劫结束后的结算：成功则直接破境并记日志；返回新境界名或 null */
export function completeTribulation(state: GameState, trib: TribulationState): string | null {
  if (!trib.finished || !trib.success) return null;
  const c = state.character;
  const realm = forceBreakthrough(state);
  if (!realm) return null;
  c.cultivation = Math.max(0, c.cultivation - (REALMS[trib.targetRealm - 1]?.cultivationNeeded ?? 0));
  addJournal(state, '渡过天劫', `九霄雷劫加身而不陨，破境 → ${realm}。`, 'system');
  return realm;
}


// ---- 阶段 29：渡劫护法 ----

export type GuardianId = 'guard_none' | 'guard_beast' | 'guard_talisman' | 'guard_cave';

export interface GuardianDef {
  id: GuardianId;
  name: string;
  desc: string;
  reduce: number;
}

export const GUARDIANS: GuardianDef[] = [
  { id: 'guard_none', name: '无人护法', desc: '独自迎雷', reduce: 0 },
  { id: 'guard_beast', name: '灵兽护法', desc: '灵兽在旁掠阵，天雷伤害 -15%', reduce: 0.15 },
  { id: 'guard_talisman', name: '护身符箓', desc: '消耗护身符一张，天雷伤害 -25%', reduce: 0.25 },
  { id: 'guard_cave', name: '洞府阵护', desc: '借洞府灵脉布阵，天雷伤害 -20%（需清修洞府）', reduce: 0.2 },
];

export function guardianDef(id: string): GuardianDef | undefined {
  return GUARDIANS.find((g) => g.id === id);
}

export interface GuardianOption extends GuardianDef {
  available: boolean;
  reason: string;
}

export function guardianOptions(state: GameState): GuardianOption[] {
  const arts = ensureArts(state);
  const caveLevel = ensureCave(state).level;
  return GUARDIANS.map((g) => {
    if (g.id === 'guard_none') return { ...g, available: true, reason: '随时可选' };
    if (g.id === 'guard_beast') {
      return arts.beast
        ? { ...g, available: true, reason: '灵兽在侧' }
        : { ...g, available: false, reason: '尚无灵兽' };
    }
    if (g.id === 'guard_talisman') {
      const n = itemCount(state, 'tali_guard');
      return n > 0
        ? { ...g, available: true, reason: '护身符 ' + n }
        : { ...g, available: false, reason: '护身符不足（坊市有售）' };
    }
    return caveLevel >= 2
      ? { ...g, available: true, reason: '洞府灵脉齐备' }
      : { ...g, available: false, reason: '需清修洞府（2 级）' };
  });
}

export function chooseGuardian(state: GameState, id: string): { ok: boolean; msg: string } {
  const def = guardianDef(id);
  if (!def) return { ok: false, msg: '并无此护法。' };
  const opt = guardianOptions(state).find((o) => o.id === id);
  if (!opt?.available) return { ok: false, msg: '不可选：' + (opt?.reason ?? '条件不足') };
  if (id === 'guard_talisman' && !removeItem(state, 'tali_guard', 1)) {
    return { ok: false, msg: '护身符不足。' };
  }
  state.flags.pendingGuardian = id;
  return {
    ok: true,
    msg: id === 'guard_none' ? '已定：无人护法，独自迎雷。' : '已定护法：' + def.name + '，天雷伤害 -' + Math.round(def.reduce * 100) + '%。',
  };
}

export function pendingGuardianReduce(state: GameState): number {
  const id = state.flags.pendingGuardian;
  return typeof id === 'string' ? guardianDef(id)?.reduce ?? 0 : 0;
}

export function clearPendingGuardian(state: GameState): string | null {
  const id = state.flags.pendingGuardian;
  delete state.flags.pendingGuardian;
  return typeof id === 'string' && id !== 'guard_none' ? id : null;
}
