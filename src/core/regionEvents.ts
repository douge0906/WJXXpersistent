// 万劫问仙 · 区域事件链（阶段 30）
// 先后到访特定配对的地标（2 游戏日内）触发连锁增益；每条链有 1 日冷却。
import { addJournal } from './game';
import { adjustRegard, ensureSect } from './sect';
import type { GameState } from './types';

/** 触发窗口：2 游戏日（playTimeMs 口径） */
export const CHAIN_WINDOW_MS = 1200000;
/** 同链冷却：1 游戏日 */
export const CHAIN_COOLDOWN_MS = 600000;

export interface RegionChainDef {
  id: string;
  from: string;
  to: string;
  title: string;
  desc: string;
}

export const REGION_CHAINS: RegionChainDef[] = [
  { id: 'chain_vein_market', from: 'vein', to: 'market', title: '灵脉外溢', desc: '坊市折扣 +20%（持续两日）' },
  { id: 'chain_den_herb', from: 'den', to: 'herb', title: '妖窟清剿', desc: '灵草园采集 +1（持续两日）' },
  { id: 'chain_ruin_secret', from: 'ruin', to: 'secret', title: '古阵共鸣', desc: '顿悟修为 +40' },
  { id: 'chain_market_sect', from: 'market', to: 'sect', title: '名声远播', desc: '本宗声望 +5（无宗门则灵石 +30）' },
];

export interface ChainResult {
  chain: RegionChainDef;
  msg: string;
}

function chainCdKey(id: string): string {
  return 'chainCd_' + id;
}

/** 记录一次地标到访；命中事件链时结算增益并返回结果，否则 null。 */
export function notePoiVisit(state: GameState, kind: string): ChainResult | null {
  const now = state.playTimeMs;
  const lastKind = typeof state.flags.lastPoiKind === 'string' ? state.flags.lastPoiKind : null;
  const lastAt = typeof state.flags.lastPoiAt === 'number' ? state.flags.lastPoiAt : -Infinity;
  state.flags.lastPoiKind = kind;
  state.flags.lastPoiAt = now;
  if (!lastKind || lastKind === kind) return null;
  if (now - lastAt > CHAIN_WINDOW_MS) return null;
  const chain = REGION_CHAINS.find((c) => c.from === lastKind && c.to === kind);
  if (!chain) return null;
  const cdAt = state.flags[chainCdKey(chain.id)];
  if (typeof cdAt === 'number' && now - cdAt < CHAIN_COOLDOWN_MS) return null;
  state.flags[chainCdKey(chain.id)] = now;
  let detail = '';
  if (chain.id === 'chain_vein_market') {
    state.flags.chainDiscount = 0.2;
    state.flags.chainDiscountUntil = now + CHAIN_WINDOW_MS;
    detail = '坊市折扣 +20%，持续两日。后续在坊市购买自动生效。';
  } else if (chain.id === 'chain_den_herb') {
    state.flags.chainGatherUntil = now + CHAIN_WINDOW_MS;
    detail = '灵草园采集额外 +1，持续两日。';
  } else if (chain.id === 'chain_ruin_secret') {
    state.character.cultivation += 40;
    detail = '古阵共鸣，顿悟修为 +40。';
  } else {
    const sect = ensureSect(state);
    if (sect.id) {
      adjustRegard(state, sect.id, 5);
      detail = '名声远播，本宗声望 +5。';
    } else {
      state.character.spiritStones += 30;
      detail = '路过的商客打赏，灵石 +30。';
    }
  }
  const msg = `区域事件链【${chain.title}】：${detail}`;
  addJournal(state, chain.title, msg, 'explore');
  return { chain, msg };
}

/** 事件链坊市折扣倍率（无增益时 1） */
export function chainDiscountMult(state: GameState): number {
  const until = state.flags.chainDiscountUntil;
  const cut = state.flags.chainDiscount;
  if (typeof until !== 'number' || typeof cut !== 'number') return 1;
  return state.playTimeMs <= until ? Math.max(0.5, 1 - cut) : 1;
}

/** 事件链采集增益（妖窟清剿持续期内 +1） */
export function chainGatherBonus(state: GameState): number {
  const until = state.flags.chainGatherUntil;
  return typeof until === 'number' && state.playTimeMs <= until ? 1 : 0;
}
