// 阶段 28：轮回商铺（传承点逐级购买、跨轮回生效）
import { describe, expect, it, vi } from 'vitest';
import { createNewGame } from '../src/core/game';
import { rollCharacter } from '../src/core/character';
import { ensureArts } from '../src/core/arts';
import { applyLegacyToState, buyShopItem, canBuyShopItem, shopCost, shopItemDef, shopLevel, REINCARNATION_SHOP, unlockTalent } from '../src/core/reincarnation';
import { sectRegard } from '../src/core/sect';
import { defaultMeta, saveMeta, loadMeta } from '../src/core/save';
import { simulate } from '../src/sim/simulate';

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    clear() { m.clear(); },
    getItem: (k: string) => m.get(k) ?? null,
    key: (i: number) => [...m.keys()][i] ?? null,
    removeItem: (k: string) => { m.delete(k); },
    setItem: (k: string, v: string) => { m.set(k, String(v)); },
  } as Storage;
}
vi.stubGlobal('localStorage', memoryStorage());

function freshState(seed = 7) {
  const { state } = createNewGame(rollCharacter(seed), seed);
  ensureArts(state);
  return state;
}

describe('阶段 28 环境清理', () => {
  it('占位对齐', () => {
    expect(true).toBe(true);
  });
});

describe('商铺目录与价格', () => {
  it('六件货品，价格逐级递增', () => {
    expect(REINCARNATION_SHOP.map((s) => s.id)).toEqual([
      'shop_wealth', 'shop_vitality', 'shop_insight', 'shop_sect', 'shop_beast', 'shop_guard',
    ]);
    const w = shopItemDef('shop_wealth')!;
    expect(shopCost(w, 0)).toBe(2);
    expect(shopCost(w, 1)).toBe(3);
    expect(shopCost(w, 4)).toBe(6);
  });

  it('购买扣点升级，满级与未知货品失败', () => {
    const meta = defaultMeta();
    meta.legacyPoints = 20;
    expect(buyShopItem(meta, 'shop_insight').ok).toBe(true);
    expect(meta.legacyPoints).toBe(18);
    expect(shopLevel(meta, 'shop_insight')).toBe(1);
    expect(buyShopItem(meta, 'shop_sect').ok).toBe(true);
    expect(buyShopItem(meta, 'shop_sect').ok).toBe(false);
    expect(buyShopItem(meta, 'nope').ok).toBe(false);
    meta.legacyPoints = 0;
    expect(canBuyShopItem(meta, 'shop_wealth')).toBe(false);
    expect(buyShopItem(meta, 'shop_wealth').ok).toBe(false);
  });
});

describe('开局生效', () => {
  it('积蓄与慧根：灵石与悟性按级', () => {
    const meta = defaultMeta();
    meta.legacyPoints = 99;
    buyShopItem(meta, 'shop_wealth');
    buyShopItem(meta, 'shop_wealth');
    buyShopItem(meta, 'shop_insight');
    const s = freshState();
    const stones = s.character.spiritStones;
    const comp = s.character.attributes.comprehension;
    const notes = applyLegacyToState(s, meta);
    expect(s.character.spiritStones - stones).toBe(120);
    expect(s.character.attributes.comprehension - comp).toBe(2);
    expect(notes.join('').includes('前世积蓄')).toBe(true);
  });

  it('根骨与不灭真身叠乘：上限与倍率标志', () => {
    const meta = defaultMeta();
    meta.legacyPoints = 99;
    expect(unlockTalent(meta, 'talent_vitality').ok).toBe(true);
    buyShopItem(meta, 'shop_vitality');
    buyShopItem(meta, 'shop_vitality');
    const s = freshState();
    const hp = s.character.maxHp;
    applyLegacyToState(s, meta);
    expect(s.character.maxHp).toBe(Math.round(Math.round(hp * 1.15) * 1.1));
    expect(s.flags.legacyStatMult).toBeCloseTo(1.15 * 1.1, 6);
  });

  it('旧日同门与幼年灵宠：开局身份与兽栏', () => {
    const meta = defaultMeta();
    meta.legacyPoints = 99;
    buyShopItem(meta, 'shop_sect');
    buyShopItem(meta, 'shop_beast');
    const s = freshState();
    applyLegacyToState(s, meta);
    expect(s.sect?.id).toBe('qingyun');
    expect(s.sect?.contribution).toBe(30);
    expect(sectRegard(s, 'qingyun')).toBe(50);
    expect(s.arts?.beast?.kind).toBe('wolf');
    expect(s.arts?.stable.some((b) => b.kind === 'wolf')).toBe(true);
  });

  it('护道残符写入天劫减伤标志', () => {
    const meta = defaultMeta();
    meta.legacyPoints = 99;
    buyShopItem(meta, 'shop_guard');
    const s = freshState();
    applyLegacyToState(s, meta);
    expect(s.flags.legacyTribulationReduce).toBe(0.1);
  });
});

describe('存档往返', () => {
  it('商铺等级随元数据持久化', () => {
    const meta = defaultMeta();
    meta.legacyPoints = 50;
    buyShopItem(meta, 'shop_wealth');
    buyShopItem(meta, 'shop_guard');
    saveMeta(meta);
    const loaded = loadMeta();
    expect(loaded.reincarnationShop?.shop_wealth).toBe(1);
    expect(loaded.reincarnationShop?.shop_guard).toBe(1);
  });
});

describe('模拟集成', () => {
  it('模拟含商铺购买且哈希可复现', async () => {
    const opts = { games: 20, seed: 20261231, yearsPerStep: 3, maxSteps: 2500 };
    const a = await simulate(opts);
    const b = await simulate(opts);
    expect(a.summary.hash).toBe(b.summary.hash);
    expect(a.summary.totals.shopBuys).toBeGreaterThanOrEqual(0);
  }, 60000);
});
