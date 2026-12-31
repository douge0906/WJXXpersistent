import { describe, expect, it } from 'vitest';
import {
  BEAST_BASE,
  GATHER_COOLDOWN_MS,
  addItem,
  alchemyAttempt,
  beastAttackBonus,
  beastDrops,
  canGather,
  consumeTalisman,
  ensureArts,
  feedBeast,
  forgeAttempt,
  gatherAtPoi,
  gatherFromPoi,
  inventoryLabel,
  itemCount,
  judgeForgeHits,
  judgeTiming,
  pillKey,
  recordBeastCandidate,
  setFormation,
  talismanAttempt,
  talismanCount,
  tameBeast,
  usePill,
  weaponAttackBonus,
} from '../src/core/arts';
import { applyEffects, createNewGame } from '../src/core/game';
import { rollCharacter } from '../src/core/character';
import { createRng } from '../src/core/rng';
import type { GameState } from '../src/core/types';

function makeState(): GameState {
  const d = rollCharacter(99);
  d.name = '百艺试炼者';
  const st = createNewGame(d, 42).state;
  st.character.goldenFinger = 'pig';
  return st;
}

describe('arts · 百艺系统规则层', () => {
  it('火候与锻打品质判定', () => {
    expect(judgeTiming(0.5)).toBe('perfect');
    expect(judgeTiming(0.45)).toBe('perfect');
    expect(judgeTiming(0.4)).toBe('high');
    expect(judgeTiming(0.75)).toBe('mid');
    expect(judgeTiming(0.95)).toBe('low');
    expect(judgeForgeHits([0.5, 0.5, 0.5])).toBe('perfect');
    expect(judgeForgeHits([0.5, 0.95])).toBe('mid');
    expect(judgeForgeHits([0, 1])).toBe('low');
  });

  it('炼丹消耗材料并按品质产出丹药，材料不足不开炉', () => {
    const s = makeState();
    expect(alchemyAttempt(s, 'pill_qi', 0.5).ok).toBe(false);
    addItem(s, 'herb_dew', 2);
    const r = alchemyAttempt(s, 'pill_qi', 0.5);
    expect(r.ok).toBe(true);
    expect(r.quality).toBe('perfect');
    expect(itemCount(s, 'herb_dew')).toBe(0);
    expect(itemCount(s, pillKey('pill_qi', 'perfect'))).toBe(1);
    // 再次炼丹材料不足，不扣任何物品
    addItem(s, 'herb_dew', 1);
    const fail = alchemyAttempt(s, 'pill_qi', 0.5);
    expect(fail.ok).toBe(false);
    expect(itemCount(s, 'herb_dew')).toBe(1);
  });

  it('服用丹药按品质倍率结算并消耗一枚', () => {
    const s = makeState();
    s.character.cultivation = 0;
    addItem(s, pillKey('pill_qi', 'perfect'), 1);
    const r = usePill(s, pillKey('pill_qi', 'perfect'));
    expect(r.ok).toBe(true);
    expect(s.character.cultivation).toBe(Math.round(18 * 2.2));
    expect(itemCount(s, pillKey('pill_qi', 'perfect'))).toBe(0);
    expect(usePill(s, pillKey('pill_qi', 'perfect')).ok).toBe(false);

    // 回春丹：不超过上限
    s.character.hp = 10;
    addItem(s, pillKey('pill_heal', 'mid'), 1);
    usePill(s, pillKey('pill_heal', 'mid'));
    expect(s.character.hp).toBe(Math.min(s.character.maxHp, 10 + 32));
  });

  it('炼器落下法宝并计入攻击加成', () => {
    const s = makeState();
    addItem(s, 'ore_iron', 2);
    const r = forgeAttempt(s, 'sword_iron', [0.5, 0.5, 0.5]);
    expect(r.ok).toBe(true);
    expect(r.quality).toBe('perfect');
    expect(s.arts.weapon?.bonus).toBe(Math.round(6 * 2.2));
    expect(weaponAttackBonus(s)).toBe(Math.round(6 * 2.2));
    expect(itemCount(s, 'ore_iron')).toBe(0);
    // 材料不足
    expect(forgeAttempt(s, 'sword_cold', [0.5]).ok).toBe(false);
  });

  it('画符笔序正确才成符，错序材料已耗', () => {
    const s = makeState();
    addItem(s, 'herb_fire', 1);
    addItem(s, 'crystal', 2);
    const good = talismanAttempt(s, 'tali_fire', ['离', '震', '乾']);
    expect(good.ok).toBe(true);
    expect(talismanCount(s, 'tali_fire')).toBe(1);
    expect(itemCount(s, 'herb_fire')).toBe(0);
    expect(itemCount(s, 'crystal')).toBe(1);
    addItem(s, 'herb_fire', 1);
    const bad = talismanAttempt(s, 'tali_fire', ['乾', '震', '离']);
    expect(bad.ok).toBe(false);
    expect(itemCount(s, 'crystal')).toBe(0);
    expect(itemCount(s, 'herb_fire')).toBe(0);
    expect(talismanCount(s, 'tali_fire')).toBe(1);
    expect(consumeTalisman(s, 'tali_fire')).toBe(true);
    expect(talismanCount(s, 'tali_fire')).toBe(0);
  });

  it('阵法消耗灵晶与灵石，并按阵法修正效果结算', () => {
    const s = makeState();
    addItem(s, 'crystal', 3);
    s.character.spiritStones = 100;
    expect(setFormation(s, 'ju_ling').ok).toBe(true);
    expect(s.arts.formation).toBe('ju_ling');
    expect(itemCount(s, 'crystal')).toBe(2);
    expect(s.character.spiritStones).toBe(80);
    // 聚灵阵：正修为 +25%
    applyEffects(s, [{ type: 'cultivation', amount: 20 }]);
    expect(s.character.cultivation).toBe(25);
    // 切护身阵：负气血 ×0.75
    expect(setFormation(s, 'hu_shen').ok).toBe(true);
    s.character.hp = 100;
    applyEffects(s, [{ type: 'hp', amount: -20 }]);
    expect(s.character.hp).toBe(85);
    // 切聚财阵：正灵石 +25%
    expect(setFormation(s, 'ju_cai').ok).toBe(true);
    const stones = s.character.spiritStones;
    applyEffects(s, [{ type: 'spiritStones', amount: 20 }]);
    expect(s.character.spiritStones).toBe(stones + 25);
    // 资源不足
    expect(setFormation(s, 'ju_cai').ok).toBe(false);
  });

  it('御兽：候选记录、驯服消耗妖丹、喂食提升亲密度', () => {
    const s = makeState();
    expect(recordBeastCandidate(s, 'wolf')).toBe(true);
    expect(recordBeastCandidate(s, 'wolf')).toBe(false);
    expect(recordBeastCandidate(s, 'bandit')).toBe(false);
    expect(tameBeast(s, 'wolf', createRng(1)).ok).toBe(false);
    addItem(s, 'core', 60);
    let ok = false;
    for (let seed = 1; seed < 100 && !ok; seed++) {
      ok = tameBeast(s, 'wolf', createRng(seed)).ok;
    }
    expect(ok).toBe(true);
    expect(s.arts.beast?.kind).toBe('wolf');
    expect(s.arts.tamed).toContain('wolf');
    expect(s.arts.candidates).not.toContain('wolf');
    expect(beastAttackBonus(s)).toBe(BEAST_BASE.wolf.attack + 2);
    expect(feedBeast(s, 'herb_dew').ok).toBe(false);
    addItem(s, 'herb_dew', 1);
    expect(feedBeast(s, 'herb_dew').ok).toBe(true);
    expect(s.arts.beast?.intimacy).toBe(2);
    expect(beastAttackBonus(s)).toBe(BEAST_BASE.wolf.attack + 4);
    // 已达上限
    s.arts.beast!.intimacy = 5;
    addItem(s, 'herb_dew', 1);
    expect(feedBeast(s, 'herb_dew').ok).toBe(false);
  });

  it('采集产出与冷却', () => {
    expect(gatherFromPoi('village', createRng(1)).items).toHaveLength(0);
    const herb = gatherFromPoi('herb', createRng(1));
    expect(herb.items.length).toBeGreaterThan(0);
    const vein = gatherFromPoi('vein', createRng(2));
    expect(vein.items[0].id).toBe('ore_iron');
    const s = makeState();
    const poi = { id: 'poi_test', kind: 'herb' };
    expect(canGather(s, poi.id)).toBe(true);
    const first = gatherAtPoi(s, poi, createRng(3));
    expect(first).not.toBeNull();
    expect(first!.items.length).toBeGreaterThan(0);
    expect(gatherAtPoi(s, poi, createRng(4))).toBeNull();
    expect(canGather(s, poi.id)).toBe(false);
    s.playTimeMs += GATHER_COOLDOWN_MS;
    expect(canGather(s, poi.id)).toBe(true);
    expect(gatherAtPoi(s, poi, createRng(5))).not.toBeNull();
  });

  it('妖兽掉落、物品名与旧存档补齐', () => {
    const drops = beastDrops(['wolf', 'tiger'], createRng(1));
    expect(drops.find((d) => d.id === 'bone')?.count).toBe(2);
    expect(drops.find((d) => d.id === 'core')?.count ?? 0).toBeGreaterThanOrEqual(1);
    expect(beastDrops(['bandit'], createRng(1))).toHaveLength(0);

    expect(inventoryLabel('herb_dew')).toBe('凝露草');
    expect(inventoryLabel('pill_qi_high')).toBe('上品聚气丹');
    expect(inventoryLabel('tali_fire')).toBe('离火符');

    const s = makeState();
    delete (s as Partial<GameState>).arts;
    const arts = ensureArts(s);
    expect(arts.candidates).toEqual([]);
    expect(arts.weapon).toBeNull();
    expect(arts.beast).toBeNull();
  });
});
