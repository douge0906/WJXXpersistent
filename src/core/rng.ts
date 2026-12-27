import type { CheckSpec, DiceRoll } from './types';

/** 带状态的种子 PRNG（mulberry32），状态保存在 GameState 中以便存档与回放 */
export interface RngState {
  seed: number;
  counter: number;
}

export function nextRandom(state: RngState): { value: number; next: RngState } {
  const counter = state.counter + 1;
  let t = (state.seed + Math.imul(counter, 0x6d2b79f5)) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, next: { seed: state.seed, counter } };
}

/** 纯函数式整数随机 [min, max] */
export function randInt(state: RngState, min: number, max: number): { value: number; next: RngState } {
  const r = nextRandom(state);
  const span = max - min + 1;
  return { value: min + Math.floor(r.value * span), next: r.next };
}

/** 掷 D100（1-100） */
export function rollD100(state: RngState): { value: number; next: RngState } {
  const r = nextRandom(state);
  return { value: 1 + Math.floor(r.value * 100), next: r.next };
}

/** 按权重选择索引 */
export function weightedPick<T extends { weight: number }>(state: RngState, items: T[]): { index: number; next: RngState } {
  const total = items.reduce((s, it) => s + Math.max(0, it.weight), 0);
  const r = nextRandom(state);
  let roll = r.value * total;
  let idx = 0;
  for (let i = 0; i < items.length; i++) {
    roll -= Math.max(0, items[i].weight);
    if (roll < 0) {
      idx = i;
      break;
    }
  }
  return { index: idx, next: r.next };
}

/** 计算属性检定加值：属性值 0-100 映射为 -10 到 +25 */
export function attrBonus(attrValue: number): number {
  return Math.floor((attrValue - 50) * 0.5);
}

/** 执行一次公示骰检定 */
export function performCheck(
  state: RngState,
  check: CheckSpec,
  attrValue: number,
  extraBonus = 0,
): { roll: DiceRoll; next: RngState } {
  const d = rollD100(state);
  const ab = attrBonus(attrValue);
  const totalBonus = ab + (check.bonus ?? 0) + extraBonus;
  const total = d.value + totalBonus;
  const success = d.value >= 96 || total >= check.dc;
  return {
    roll: {
      roll: d.value,
      attrBonus: ab,
      extraBonus: (check.bonus ?? 0) + extraBonus,
      totalBonus,
      dc: check.dc,
      total,
      success,
      attr: check.attr,
      crit: d.value >= 96 && success,
      fumble: d.value <= 5 && !success,
    },
    next: d.next,
  };
}
