// 万劫问仙 · 坊市规则层（买卖交易，纯逻辑，不依赖渲染与 DOM）
// 坊市只改角色灵石与背包/法宝；价格与库存固定，便于模拟与回放复现。
import { realmName } from './constants';
import { marketDiscountMult } from './sect';
import { chainDiscountMult } from './regionEvents';
import {
  ITEM_DEFS,
  ITEM_IDS,
  PILLS,
  QUALITY_LABEL,
  QUALITY_MULT,
  TALISMANS,
  WEAPONS,
  addItem,
  ensureArts,
  inventoryLabel,
  itemCount,
  parsePillKey,
  pillKey,
  removeItem,
  type ItemId,
  type PillId,
  type Quality,
  type TalismanId,
  type WeaponId,
} from './arts';
import type { GameState } from './types';

export type MarketCategory = 'material' | 'pill' | 'talisman' | 'weapon';

export const MARKET_CATEGORY_LABEL: Record<MarketCategory, string> = {
  material: '灵材',
  pill: '丹药',
  talisman: '符箓',
  weapon: '法宝',
};

/** 坊市在售商品（id 稳定，供 UI 按钮与模拟使用） */
export interface MarketGood {
  id: string;
  category: MarketCategory;
  name: string;
  desc: string;
  /** 买入价（灵石） */
  price: number;
  icon: string;
  /** 背包键：材料 id / 丹药 key / 符箓 id */
  itemKey?: string;
  /** 法宝 id（购买后直接装备） */
  weaponId?: WeaponId;
  /** 丹药 / 法宝品质 */
  quality?: Quality;
  /** 最低境界要求 */
  minRealm?: number;
}

/** 灵材基础价（买入价） */
export const MATERIAL_PRICE: Record<ItemId, number> = {
  herb_dew: 8,
  herb_fire: 10,
  herb_ice: 12,
  herb_sun: 18,
  ore_iron: 12,
  ore_cold: 18,
  crystal: 20,
  bone: 8,
  core: 36,
  boss_soul: 120,
  ghost_jade: 80,
  puppet_core: 90,
};

/** 丹药基础价（中品价，其它品质按 QUALITY_MULT 折算） */
export const PILL_PRICE: Record<PillId, number> = {
  pill_qi: 36,
  pill_heal: 30,
  pill_spirit: 40,
  pill_break: 90,
};

/** 符箓买入价 */
export const TALISMAN_PRICE: Record<TalismanId, number> = {
  tali_fire: 48,
  tali_guard: 40,
  tali_escape: 36,
};

/** 法宝买入价（中品价） */
export const WEAPON_PRICE: Record<WeaponId, number> = {
  sword_iron: 90,
  sword_cold: 180,
  seal_crystal: 210,
  sword_devour: 360,
  puppet_arm: 300,
};

const MATERIAL_ICON: Record<ItemId, string> = {
  herb_dew: 'icon_pill',
  herb_fire: 'icon_pill',
  herb_ice: 'icon_pill',
  herb_sun: 'icon_pill',
  ore_iron: 'icon_sword',
  ore_cold: 'icon_sword',
  crystal: 'rune_array',
  bone: 'rune_talisman',
  core: 'rune_array',
  boss_soul: 'rune_talisman',
  ghost_jade: 'rune_array',
  puppet_core: 'rune_array',
};

const MATERIAL_GOODS: MarketGood[] = ITEM_IDS.map((id) => ({
  id: `m_${id}`,
  category: 'material' as const,
  name: ITEM_DEFS[id].name,
  desc: ITEM_DEFS[id].desc,
  price: MATERIAL_PRICE[id],
  icon: MATERIAL_ICON[id],
  itemKey: id,
}));

const PILL_GOODS: MarketGood[] = PILLS.map((p) => ({
  id: `p_${p.id}`,
  category: 'pill' as const,
  name: p.name,
  desc: `${p.desc}（坊市只售中品）`,
  price: PILL_PRICE[p.id],
  icon: 'icon_pill',
  itemKey: pillKey(p.id, 'mid'),
  quality: 'mid' as Quality,
}));

const TALISMAN_GOODS: MarketGood[] = TALISMANS.map((t) => ({
  id: `t_${t.id}`,
  category: 'talisman' as const,
  name: t.name,
  desc: t.desc,
  price: TALISMAN_PRICE[t.id],
  icon: 'icon_talisman',
  itemKey: t.id,
}));

const WEAPON_GOODS: MarketGood[] = WEAPONS.map((w) => ({
  id: `w_${w.id}`,
  category: 'weapon' as const,
  name: w.name,
  desc: `${w.desc}（中品攻击 +${w.bonus}）`,
  price: WEAPON_PRICE[w.id],
  icon: 'icon_sword',
  weaponId: w.id,
  quality: 'mid' as Quality,
}));

/** 坊市全部在售商品：灵材 → 丹药 → 符箓 → 法宝 */
export const MARKET_GOODS: MarketGood[] = [
  ...MATERIAL_GOODS,
  ...PILL_GOODS,
  ...TALISMAN_GOODS,
  ...WEAPON_GOODS,
];

export function findMarketGood(id: string): MarketGood | undefined {
  return MARKET_GOODS.find((g) => g.id === id);
}

export interface MarketResult {
  ok: boolean;
  msg: string;
  goodId?: string;
  price?: number;
}

/** 买入一件商品：灵石不足或境界不足时不扣灵石、不改背包 */
export function buyGood(state: GameState, goodId: string): MarketResult {
  const good = findMarketGood(goodId);
  if (!good) return { ok: false, msg: '坊市并无此物。' };
  const c = state.character;
  if (good.minRealm && c.realmIndex < good.minRealm) {
    return { ok: false, msg: `境界不足：需 ${realmName(good.minRealm)} 方可购买。` };
  }
  const price = Math.max(1, Math.round(good.price * marketDiscountMult(state) * chainDiscountMult(state)));
  if (c.spiritStones < price) {
    return { ok: false, msg: `灵石不足：需 ${price}，现有 ${c.spiritStones}。` };
  }

  let extra = '';
  if (good.category === 'weapon' && good.weaponId) {
    const def = WEAPONS.find((w) => w.id === good.weaponId);
    if (!def) return { ok: false, msg: '坊市并无此物。' };
    c.spiritStones -= price;
    const quality = good.quality ?? 'mid';
    const bonus = Math.round(def.bonus * QUALITY_MULT[quality]);
    const arts = ensureArts(state);
    const replaced = arts.weapon;
    arts.weapon = { id: def.id, name: def.name, quality, bonus };
    extra = replaced
      ? `已装备「${QUALITY_LABEL[quality]}${def.name}」（攻击 +${bonus}），替下「${QUALITY_LABEL[replaced.quality]}${replaced.name}」。`
      : `已装备「${QUALITY_LABEL[quality]}${def.name}」（攻击 +${bonus}）。`;
  } else if (good.itemKey) {
    c.spiritStones -= price;
    addItem(state, good.itemKey, 1);
    extra = `「${inventoryLabel(good.itemKey)}」已收入行囊。`;
  } else {
    return { ok: false, msg: '坊市并无此物。' };
  }
  return { ok: true, msg: `购得「${good.name}」，花费 ${price} 灵石。${extra}`, goodId: good.id, price };
}

/** 单件物品的回收价（买入价的一半，丹药按品质折算） */
export function sellPriceFor(key: string): number {
  if (key in MATERIAL_PRICE) return Math.floor(MATERIAL_PRICE[key as ItemId] * 0.5);
  if (key in TALISMAN_PRICE) return Math.floor(TALISMAN_PRICE[key as TalismanId] * 0.5);
  const pill = parsePillKey(key);
  if (pill) return Math.floor(PILL_PRICE[pill.pill.id] * QUALITY_MULT[pill.quality] * 0.5);
  return 0;
}

/** 出售 n 件背包物品，卖出即得灵石 */
export function sellItem(state: GameState, key: string, n = 1): MarketResult {
  if (n <= 0) return { ok: false, msg: '出售数量无效。' };
  const have = itemCount(state, key);
  if (have < n) {
    return { ok: false, msg: `没有足够的${inventoryLabel(key)}可出售（现有 ${have}）。` };
  }
  const unit = sellPriceFor(key);
  if (unit <= 0) return { ok: false, msg: `「${inventoryLabel(key)}」不可出售。` };
  if (!removeItem(state, key, n)) return { ok: false, msg: `没有足够的${inventoryLabel(key)}可出售。` };
  const total = unit * n;
  state.character.spiritStones += total;
  return { ok: true, msg: `售出「${inventoryLabel(key)}」×${n}，得 ${total} 灵石。`, goodId: key, price: total };
}

export interface SellableEntry {
  key: string;
  name: string;
  category: MarketCategory;
  count: number;
  /** 单价（灵石） */
  unitPrice: number;
}

/** 背包中可出售的物品列表（灵材 → 丹药 → 符箓） */
export function sellableItems(state: GameState): SellableEntry[] {
  const inv = state.inventory ?? {};
  const out: SellableEntry[] = [];
  const push = (key: string, category: MarketCategory): void => {
    const count = inv[key] ?? 0;
    if (count <= 0) return;
    const unitPrice = sellPriceFor(key);
    if (unitPrice <= 0) return;
    out.push({ key, name: inventoryLabel(key), category, count, unitPrice });
  };
  for (const id of ITEM_IDS) push(id, 'material');
  const qualities: Quality[] = ['low', 'mid', 'high', 'perfect'];
  for (const p of PILLS) {
    for (const q of qualities) push(pillKey(p.id, q), 'pill');
  }
  for (const t of TALISMANS) push(t.id, 'talisman');
  return out;
}
