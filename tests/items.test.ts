import { describe, it, expect } from 'vitest';
import { makeDraft, startGame, buyFromShop, takePill, cultivationRate, breakthroughChance } from '../src/core/engine';
import { TECHNIQUES, TREASURES, SPIRIT_BEASTS, PILLS, shopEntries } from '../src/content/items';
import { canBuy, effectiveAttributes, breakthroughBonusOf, attackBonusOf } from '../src/core/items';
import { SAVE_VERSION } from '../src/core/constants';
import { parseSave, serializeSave, migrateV5 } from '../src/core/save';

function freshGame(seed = 4242, realmId = 0) {
  const { draft, counter } = makeDraft(seed, 0);
  const s = startGame(seed, counter, draft);
  // 把玩家放到城镇，便于测试坊市
  const town = s.world.find((t) => t.type === 'town')!;
  s.pos = town.id;
  s.character.spiritStones = 5000;
  if (realmId > 0) {
    s.character.realmId = realmId;
    s.character.hp = s.character.maxHp;
  }
  return s;
}

describe('items · 内容数据', () => {
  it('法诀 8 / 灵宝 8 / 灵兽 6 / 丹药 6，id 唯一且说明齐全', () => {
    expect(TECHNIQUES.length).toBe(8);
    expect(TREASURES.length).toBe(8);
    expect(SPIRIT_BEASTS.length).toBe(6);
    expect(PILLS.length).toBe(6);
    const all = [...TECHNIQUES, ...TREASURES, ...SPIRIT_BEASTS, ...PILLS];
    const ids = all.map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const x of all) {
      expect(x.name).toBeTruthy();
      expect(x.description).toBeTruthy();
    }
  });

  it('坊市目录：法诀/灵宝/灵兽不可重复、丹药可重复，价格递增', () => {
    const list = shopEntries();
    expect(list.filter((e) => e.kind === 'technique').length).toBe(8);
    expect(list.filter((e) => e.kind === 'treasure').length).toBe(8);
    expect(list.filter((e) => e.kind === 'beast').length).toBe(6);
    expect(list.filter((e) => e.kind === 'pill').length).toBe(6);
    for (const e of list) {
      expect(e.price).toBeGreaterThan(0);
      expect(e.description).toBeTruthy();
      if (e.kind === 'pill') expect(e.repeatable).toBe(true);
      else expect(e.repeatable).toBe(false);
    }
    const prices = list.filter((e) => e.kind === 'technique').map((e) => e.price);
    expect(Math.max(...prices)).toBeGreaterThan(Math.min(...prices) * 10);
  });
});

describe('items · 购买与效果', () => {
  it('城镇内可购买法诀，扣灵石、习得并累加被动', () => {
    const s = freshGame();
    const before = { ...s.character.attributes };
    const entry = shopEntries().find((e) => e.id === 'tech_iron_body')!;
    const next = buyFromShop(s, entry.id);
    expect(next).not.toBe(s);
    expect(next.character.spiritStones).toBe(s.character.spiritStones - entry.price);
    expect(next.character.techniques).toContain('tech_iron_body');
    expect(next.character.attributes.physique).toBe(Math.min(100, before.physique + 3));
    // 重复购买失败
    expect(canBuy(next, entry).ok).toBe(false);
    expect(buyFromShop(next, entry.id)).toBe(next);
  });

  it('非城镇或灵石不足时购买失败', () => {
    const s = freshGame();
    const entry = shopEntries().find((e) => e.id === 'tech_sword_qi')!;
    const poor = { ...s, character: { ...s.character, spiritStones: 0 } };
    expect(canBuy(poor, entry).ok).toBe(false);
    const wild = s.world.find((t) => t.type === 'wild')!;
    const away = { ...s, pos: wild.id };
    expect(canBuy(away, entry).ok).toBe(false);
    expect(buyFromShop(away, entry.id)).toBe(away);
  });

  it('品阶门槛：凡人境买不到玄阶法诀，筑基后可买', () => {
    const s = freshGame();
    const entry = shopEntries().find((e) => e.id === 'tech_ice_heart')!;
    expect(canBuy(s, entry).ok).toBe(false);
    const high = { ...s, character: { ...s.character, realmId: 2 } };
    expect(canBuy(high, entry).ok).toBe(true);
  });

  it('灵宝攻击/防御加成进入战斗属性，法诀/灵宝/灵兽累加突破加成', () => {
    const s = freshGame(4242, 3);
    const withSword = buyFromShop(s, 'tre_star_sword');
    expect(withSword.character.treasures).toContain('tre_star_sword');
    expect(attackBonusOf(withSword.character)).toBeGreaterThan(0);
    // 灵兽：被动作用于有效四维
    const withBeast = buyFromShop(withSword, 'beast_tortoise');
    expect(withBeast.character.spiritBeast).toBe('beast_tortoise');
    const base = effectiveAttributes(withSword.character);
    const buffed = effectiveAttributes(withBeast.character);
    expect(buffed.physique).toBe(Math.min(100, base.physique + 4));
    // 突破加成：灵兽加成计入（beast_crane +2%）
    const withCrane = buyFromShop(withSword, 'beast_crane');
    expect(breakthroughBonusOf(withCrane.character)).toBeGreaterThan(breakthroughBonusOf(withSword.character));
    // 灵宝加成：照心镜 +4%
    const withMirror = buyFromShop(s, 'tre_mirror');
    expect(breakthroughBonusOf(withMirror.character)).toBeGreaterThan(breakthroughBonusOf(s.character));
  });

  it('服丹：清心丹降心魔、聚灵丹加修为、龙血丹加气血上限、破境丹加突破率并在突破后清零', () => {
    let s = freshGame(4242, 4);
    s.character.heartDemon = 30;
    s = buyFromShop(s, 'pill_calm');
    s = takePill(s, 'pill_calm');
    expect(s.character.heartDemon).toBe(20);
    expect(s.character.pills['pill_calm'] ?? 0).toBe(0);

    s = buyFromShop(s, 'pill_gather');
    const before = s.character.cultivation;
    s = takePill(s, 'pill_gather');
    expect(s.character.cultivation).toBeGreaterThan(before);

    s = buyFromShop(s, 'pill_dragon_blood');
    const hpBefore = s.character.maxHp;
    s = takePill(s, 'pill_dragon_blood');
    expect(s.character.maxHp).toBe(hpBefore + 15);

    s = buyFromShop(s, 'pill_breakthrough');
    const chanceBefore = breakthroughChance(s);
    s = takePill(s, 'pill_breakthrough');
    expect(breakthroughChance(s)).toBeGreaterThan(chanceBefore);
    expect(s.character.flags['pill_breakthrough_bonus']).toBe(8);
  });

  it('战斗用丹平时不能服，日常丹正常服用', () => {
    let s = freshGame();
    s = buyFromShop(s, 'pill_heal');
    expect(takePill(s, 'pill_heal')).toBe(s);
    expect(s.character.pills['pill_heal']).toBe(1);
  });

  it('法诀被动提升修炼效率', () => {
    const s = freshGame(4242, 2);
    const r0 = cultivationRate(s);
    const s2 = buyFromShop(s, 'tech_flame_palm'); // 悟性 +2
    expect(s2.character.techniques).toContain('tech_flame_palm');
    expect(cultivationRate(s2)).toBeGreaterThan(r0);
  });
});

describe('items · 存档兼容', () => {
  it('v5 存档迁移到 v6 补全 pills/pendingCombat，且保留已有物品', () => {
    const s = freshGame();
    const old = { ...s, version: 5, character: { ...s.character } } as any;
    delete old.character.pills;
    delete old.pendingCombat;
    old.character.techniques = ['tech_sword_qi'];
    const raw = JSON.stringify({ version: 5, savedAt: 1, state: old });
    const parsed = parseSave(raw)!;
    expect(parsed.version).toBe(SAVE_VERSION);
    expect(parsed.character.pills).toEqual({});
    expect(parsed.pendingCombat).toBeNull();
    expect(parsed.character.techniques).toEqual(['tech_sword_qi']);

    const migrated = migrateV5(old);
    expect(migrated.version).toBe(SAVE_VERSION);
    expect(migrated.pendingCombat).toBeNull();
    expect(migrated.character.pills).toEqual({});
  });

  it('v6 存档序列化往返一致（含丹药与物品）', () => {
    let s = freshGame();
    s = buyFromShop(s, 'pill_heal');
    s = buyFromShop(s, 'tech_sword_qi');
    const back = parseSave(serializeSave(s))!;
    expect(back.character.pills['pill_heal']).toBe(1);
    expect(back.character.techniques).toContain('tech_sword_qi');
    expect(back.version).toBe(SAVE_VERSION);
  });
});
