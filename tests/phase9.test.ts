import { describe, expect, it } from 'vitest';
import {
  MARKET_CATEGORY_LABEL,
  MARKET_GOODS,
  MATERIAL_PRICE,
  PILL_PRICE,
  TALISMAN_PRICE,
  WEAPON_PRICE,
  buyGood,
  findMarketGood,
  sellItem,
  sellPriceFor,
  sellableItems,
} from '../src/core/market';
import { addItem, inventoryLabel, itemCount, pillKey, talismanCount } from '../src/core/arts';
import { createNewGame } from '../src/core/game';
import { rollCharacter } from '../src/core/character';
import type { GameState } from '../src/core/types';

function makeState(stones = 500): GameState {
  const d = rollCharacter(20261231);
  d.name = '坊市试炼者';
  const { state } = createNewGame(d, 99);
  state.character.spiritStones = stones;
  return state;
}

describe('坊市 · 买卖规则层（阶段 9）', () => {
  it('商品目录覆盖灵材/丹药/符箓/法宝四类且 id 唯一', () => {
    expect(Object.keys(MARKET_CATEGORY_LABEL)).toEqual(['material', 'pill', 'talisman', 'weapon']);
    const ids = MARKET_GOODS.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const cat of ['material', 'pill', 'talisman', 'weapon'] as const) {
      expect(MARKET_GOODS.some((g) => g.category === cat)).toBe(true);
    }
    for (const g of MARKET_GOODS) {
      expect(g.price).toBeGreaterThan(0);
      expect(g.icon.length).toBeGreaterThan(0);
      expect(g.name.length).toBeGreaterThan(0);
      expect(findMarketGood(g.id)).toBe(g);
    }
    expect(findMarketGood('no_such_good')).toBeUndefined();
  });

  it('价格表与商品一致（灵材/丹药/符箓/法宝）', () => {
    expect(findMarketGood('m_herb_dew')?.price).toBe(MATERIAL_PRICE.herb_dew);
    expect(findMarketGood('m_core')?.price).toBe(MATERIAL_PRICE.core);
    expect(findMarketGood('p_pill_break')?.price).toBe(PILL_PRICE.pill_break);
    expect(findMarketGood('t_tali_fire')?.price).toBe(TALISMAN_PRICE.tali_fire);
    expect(findMarketGood('w_seal_crystal')?.price).toBe(WEAPON_PRICE.seal_crystal);
  });

  it('灵石不足时不扣灵石、不改背包', () => {
    const state = makeState(5);
    const res = buyGood(state, 'm_herb_dew');
    expect(res.ok).toBe(false);
    expect(res.msg).toBe('灵石不足：需 8，现有 5。');
    expect(state.character.spiritStones).toBe(5);
    expect(itemCount(state, 'herb_dew')).toBe(0);
  });

  it('购买灵材：扣灵石并收入行囊', () => {
    const state = makeState(100);
    const res = buyGood(state, 'm_herb_dew');
    expect(res.ok).toBe(true);
    expect(res.goodId).toBe('m_herb_dew');
    expect(res.price).toBe(8);
    expect(res.msg).toContain('购得「凝露草」，花费 8 灵石。');
    expect(state.character.spiritStones).toBe(92);
    expect(itemCount(state, 'herb_dew')).toBe(1);
  });

  it('购买丹药：得到中品丹药', () => {
    const state = makeState(200);
    const res = buyGood(state, 'p_pill_qi');
    expect(res.ok).toBe(true);
    expect(state.character.spiritStones).toBe(164);
    expect(itemCount(state, pillKey('pill_qi', 'mid'))).toBe(1);
    expect(inventoryLabel(pillKey('pill_qi', 'mid'))).toContain('聚气丹');
  });

  it('购买符箓：收入行囊并可从符箓数量读出', () => {
    const state = makeState(200);
    const res = buyGood(state, 't_tali_guard');
    expect(res.ok).toBe(true);
    expect(state.character.spiritStones).toBe(160);
    expect(talismanCount(state, 'tali_guard')).toBe(1);
  });

  it('购买法宝：中品属性按品质倍率计算并直接装备，重复购买会替换', () => {
    const state = makeState(500);
    const first = buyGood(state, 'w_sword_iron');
    expect(first.ok).toBe(true);
    expect(first.msg).toContain('已装备「中品玄铁剑」（攻击 +6）。');
    expect(state.arts.weapon).toEqual({ id: 'sword_iron', name: '玄铁剑', quality: 'mid', bonus: 6 });
    expect(state.character.spiritStones).toBe(410);

    const second = buyGood(state, 'w_seal_crystal');
    expect(second.ok).toBe(true);
    expect(second.msg).toContain('替下「中品玄铁剑」');
    expect(state.arts.weapon).toEqual({ id: 'seal_crystal', name: '灵晶法印', quality: 'mid', bonus: 14 });
    expect(state.character.spiritStones).toBe(410 - 210);
  });

  it('未知商品返回明确失败信息且不动灵石', () => {
    const state = makeState(100);
    const res = buyGood(state, 'm_not_exist');
    expect(res.ok).toBe(false);
    expect(res.msg).toBe('坊市并无此物。');
    expect(state.character.spiritStones).toBe(100);
  });

  it('境界不足的商品会被拦下', () => {
    const state = makeState(1000);
    // 目前商品表没有境界门槛；临时注入一件验证规则分支
    const good = findMarketGood('w_seal_crystal')!;
    good.minRealm = 5;
    try {
      const res = buyGood(state, 'w_seal_crystal');
      expect(res.ok).toBe(false);
      expect(res.msg).toContain('境界不足：需');
      expect(state.character.spiritStones).toBe(1000);
    } finally {
      delete good.minRealm;
    }
  });

  it('回收价 = 买入价一半（丹药按品质折算，未知道具为 0）', () => {
    expect(sellPriceFor('herb_dew')).toBe(4);
    expect(sellPriceFor('core')).toBe(18);
    expect(sellPriceFor('tali_fire')).toBe(24);
    expect(sellPriceFor(pillKey('pill_break', 'perfect'))).toBe(Math.floor(90 * 2.2 * 0.5));
    expect(sellPriceFor(pillKey('pill_qi', 'low'))).toBe(Math.floor(36 * 0.6 * 0.5));
    expect(sellPriceFor('unknown_key')).toBe(0);
  });

  it('出售：扣除背包、增加灵石并给出提示', () => {
    const state = makeState(0);
    addItem(state, 'herb_dew', 3);
    const res = sellItem(state, 'herb_dew', 2);
    expect(res.ok).toBe(true);
    expect(res.msg).toBe('售出「凝露草」×2，得 8 灵石。');
    expect(itemCount(state, 'herb_dew')).toBe(1);
    expect(state.character.spiritStones).toBe(8);
  });

  it('出售失败分支：数量无效 / 数量不足 / 不可出售', () => {
    const state = makeState(0);
    expect(sellItem(state, 'herb_dew', 0).msg).toBe('出售数量无效。');
    expect(sellItem(state, 'herb_dew', 1).msg).toContain('没有足够');
    addItem(state, 'unknown_key', 1);
    expect(sellItem(state, 'unknown_key', 1).msg).toContain('不可出售');
    expect(state.character.spiritStones).toBe(0);
  });

  it('sellableItems 只列出持有且可出售的物品，数量准确', () => {
    const state = makeState(0);
    expect(sellableItems(state)).toEqual([]);
    addItem(state, 'ore_iron', 2);
    addItem(state, pillKey('pill_heal', 'high'), 1);
    addItem(state, 'tali_escape', 4);
    const list = sellableItems(state);
    expect(list.map((e) => [e.key, e.count])).toEqual([
      ['ore_iron', 2],
      [pillKey('pill_heal', 'high'), 1],
      ['tali_escape', 4],
    ]);
    expect(list[0].unitPrice).toBe(6);
    expect(list[2].unitPrice).toBe(18);
  });

  it('买入再卖出会净亏一半灵石（循环不刷钱）', () => {
    const state = makeState(100);
    buyGood(state, 'm_herb_sun');
    expect(state.character.spiritStones).toBe(82);
    sellItem(state, 'herb_sun', 1);
    expect(state.character.spiritStones).toBe(91);
    expect(itemCount(state, 'herb_sun')).toBe(0);
  });

  it('坊市交易不影响角色其它属性与背包里的原有物品', () => {
    const state = makeState(100);
    addItem(state, 'core', 1);
    const before = JSON.stringify(state.character);
    const res = buyGood(state, 'm_bone');
    expect(res.ok).toBe(true);
    expect(state.character.spiritStones).toBe(92);
    expect(itemCount(state, 'core')).toBe(1);
    expect(itemCount(state, 'bone')).toBe(1);
    expect(before).not.toBe(JSON.stringify(state.character));
  });
});
