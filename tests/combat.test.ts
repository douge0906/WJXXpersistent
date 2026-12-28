import { describe, it, expect } from 'vitest';
import {
  makeDraft,
  startGame,
  buyFromShop,
  combatPlayerAction,
  autoCombat,
  doAction,
  resolveEventOption,
} from '../src/core/engine';
import {
  buildPlayerCombatant,
  buildEnemyCombatant,
  createCombatState,
  stepCombat,
  combatVictoryReward,
  combatDefeatPenalty,
} from '../src/core/combat';
import { parseSave, serializeSave } from '../src/core/save';
import { getRealm } from '../src/core/constants';


function freshGame(seed = 777, realmId = 0, town = true) {
  // 战斗测试不携带天赋，保持既有数值断言与随机序列稳定（天赋由 meta.test 覆盖）
  const { draft, counter } = makeDraft(seed, 0, 0);
  const s = startGame(seed, counter, draft);
  const tile = s.world.find((t) => (town ? t.type === 'town' : t.type === 'wild'))!;
  s.pos = tile.id;
  s.character.spiritStones = 5000;
  if (realmId > 0) {
    s.character.realmId = realmId;
    s.character.hp = s.character.maxHp;
  }
  return s;
}

function rngOf(seed: number) {
  return { seed, counter: 0 };
}

function enterEventCombat(s: any, templateId: string, optionId = 'fight') {
  s.phase = 'event';
  s.pendingEvent = { templateId, year: s.year, month: s.month };
  return resolveEventOption(s, optionId);
}

describe('combat · 属性构建', () => {
  it('玩家战斗属性随境界、根骨、灵宝加成提升', () => {
    const s0 = freshGame(777, 0);
    const p0 = buildPlayerCombatant(s0);
    expect(p0.attack).toBeGreaterThan(0);
    expect(p0.maxMana).toBe(3);
    const s2 = freshGame(777, 3);
    const p2 = buildPlayerCombatant(s2);
    expect(p2.attack).toBeGreaterThan(p0.attack);
    expect(p2.defense).toBeGreaterThan(p0.defense);
    expect(p2.maxMana).toBeGreaterThan(p0.maxMana);
    const withSword = buyFromShop(s2, 'tre_star_sword');
    expect(withSword.character.treasures).toContain('tre_star_sword');
    expect(buildPlayerCombatant(withSword).attack).toBe(p2.attack + 12);
  });

  it('敌人战斗属性随境界与偏移增长，法诀随类型解锁', () => {
    const e0 = buildEnemyCombatant('enemy_wolf', 0);
    const e2 = buildEnemyCombatant('enemy_wolf', 2);
    expect(e2.maxHp).toBeGreaterThan(e0.maxHp);
    expect(e2.attack).toBeGreaterThan(e0.attack);
    expect(e0.techniques.length).toBe(0);
    expect(buildEnemyCombatant('enemy_cultivator', 0).techniques.length).toBe(1);
    expect(buildEnemyCombatant('enemy_cultivator', 1).techniques.length).toBe(2);
    expect(buildEnemyCombatant('enemy_cultivator', 2).techniques.length).toBe(3);
    const offset = buildEnemyCombatant('enemy_wolf', 0, 1);
    expect(offset.attack).toBeGreaterThan(e0.attack);
  });

  it('初始战斗状态字段齐全', () => {
    const s = freshGame();
    const cs = createCombatState(s, 'enemy_wolf', { source: { type: 'wander' } });
    expect(cs.finished).toBe(false);
    expect(cs.playerWon).toBe(false);
    expect(cs.player.hp).toBe(s.character.hp);
    expect(cs.enemy.hp).toBe(cs.enemy.maxHp);
    expect(cs.turn).toBe(1);
    expect(cs.hpBefore).toBe(s.character.hp);
  });
});

describe('combat · 回合步骤', () => {
  it('普通攻击造成伤害或落空，并推进敌方回合', () => {
    const s = freshGame(777, 2);
    const cs = createCombatState(s, 'enemy_wolf', { source: { type: 'wander' } });
    const rng = rngOf(999);
    const hpBefore = cs.enemy.hp;
    const logLenBefore = cs.log.length;
    const res = stepCombat(cs, { type: 'attack' }, s.character, rng);
    expect(res.outcome).toBe('ongoing');
    expect(res.cs.enemy.hp).toBeLessThanOrEqual(hpBefore);
    expect(res.cs.log.length).toBeGreaterThan(logLenBefore);
    expect(res.cs.turn).toBe(2);
    expect(res.rng.counter).toBeGreaterThan(rng.counter);
  });

  it('法诀消耗灵力并造成更高伤害；灵力不足时提示且不推进回合', () => {
    const s = freshGame(777, 2);
    const s2 = buyFromShop(s, 'tech_flame_palm');
    const cs = createCombatState(s2, 'enemy_wolf', { source: { type: 'wander' } });
    const rng = rngOf(1234);
    const manaBefore = cs.player.mana;
    const res = stepCombat(cs, { type: 'technique', techniqueId: 'tech_flame_palm' }, s2.character, rng);
    expect(res.cs.player.mana).toBe(manaBefore - 2);
    expect(res.cs.log.some((l) => l.includes('赤焰掌'))).toBe(true);

    // 灵力不足
    const cs2 = createCombatState(s2, 'enemy_wolf', { source: { type: 'wander' } });
    cs2.player.mana = 0;
    const res2 = stepCombat(cs2, { type: 'technique', techniqueId: 'tech_flame_palm' }, s2.character, rngOf(1));
    expect(res2.outcome).toBe('ongoing');
    expect(res2.cs.turn).toBe(1);
    expect(res2.cs.log[res2.cs.log.length - 1]).toContain('灵力不足');
  });

  it('防御：受伤减半并回复 1 点灵力', () => {
    const s = freshGame(777, 0);
    const cs = createCombatState(s, 'enemy_wolf', { source: { type: 'wander' } });
    cs.player.mana = 0;
    cs.player.hp = cs.player.maxHp;
    const res = stepCombat(cs, { type: 'defend' }, s.character, rngOf(5));
    expect(res.cs.player.mana).toBe(1);
    expect(res.cs.log.some((l) => l.includes('凝神防御'))).toBe(true);
    expect(res.cs.defending).toBe(false);
  });

  it('护盾法诀：铁骨功获得护盾并回血', () => {
    const s = freshGame(777, 0);
    const s2 = buyFromShop(s, 'tech_iron_body');
    const cs = createCombatState(s2, 'enemy_wolf', { source: { type: 'wander' } });
    cs.player.hp = 20;
    const res = stepCombat(cs, { type: 'technique', techniqueId: 'tech_iron_body' }, s2.character, rngOf(8));
    expect(res.cs.log.some((l) => l.includes('铁骨功'))).toBe(true);
    // 护盾 12 或已被敌方打掉部分
    expect(res.cs.player.hp).toBeGreaterThanOrEqual(28 - 20);
    expect(res.cs.player.hp).toBeGreaterThan(20);
  });

  it('战斗内服回春丹回血并消耗丹药；日常丹不可在战斗内服', () => {
    let s = freshGame(777, 0);
    s = buyFromShop(s, 'pill_heal');
    s = buyFromShop(s, 'pill_calm');
    const cs = createCombatState(s, 'enemy_wolf', { source: { type: 'wander' } });
    cs.player.hp = 10;
    const res = stepCombat(cs, { type: 'pill', pillId: 'pill_heal' }, s.character, rngOf(11));
    expect(s.character.pills['pill_heal'] ?? 0).toBe(0);
    expect(res.cs.player.hp).toBeGreaterThan(10);
    expect(res.cs.log.some((l) => l.includes('回春丹'))).toBe(true);

    const cs2 = createCombatState(s, 'enemy_wolf', { source: { type: 'wander' } });
    const res2 = stepCombat(cs2, { type: 'pill', pillId: 'pill_calm' }, s.character, rngOf(12));
    expect(res2.cs.turn).toBe(1);
    expect(res2.cs.log[res2.cs.log.length - 1]).toContain('没有可用的丹药');
  });

  it('逃跑：高气运时成功脱身', () => {
    const s = freshGame(777, 0);
    s.character.attributes.luck = 100;
    let ok = false;
    for (let i = 0; i < 50 && !ok; i++) {
      const cs = createCombatState(s, 'enemy_wolf', { source: { type: 'wander' } });
      const res = stepCombat(cs, { type: 'flee' }, s.character, rngOf(100 + i));
      if (res.outcome === 'fled') ok = true;
    }
    expect(ok).toBe(true);
  });

  it('灵兽护主：致命伤时保留 1 点气血且只触发一次', () => {
    const s = freshGame(777, 1);
    const withTiger = buyFromShop(s, 'beast_tiger');
    expect(withTiger.character.spiritBeast).toBe('beast_tiger');
    const cs = createCombatState(withTiger, 'enemy_wolf', { source: { type: 'wander' } });
    cs.player.hp = 1;
    let guarded = false;
    for (let i = 0; i < 200 && !guarded; i++) {
      const c2 = createCombatState(withTiger, 'enemy_wolf', { source: { type: 'wander' } });
      c2.player.hp = 1;
      const res = stepCombat(c2, { type: 'attack' }, withTiger.character, rngOf(300 + i));
      if (res.cs.beastShieldUsed) {
        guarded = true;
        expect(res.outcome).toBe('ongoing');
        expect(res.cs.player.hp).toBeGreaterThanOrEqual(1);
      }
    }
    expect(guarded).toBe(true);
  });
});

describe('combat · 奖励与惩罚', () => {
  it('胜利奖励：修为 3% 上限 + 灵石，高境界敌人更多', () => {
    const s = freshGame(777, 0);
    const cs = createCombatState(s, 'enemy_wolf', { source: { type: 'wander' } });
    const r = combatVictoryReward(s, cs);
    expect(r.cultivation).toBe(2); // 60*0.03=1.8→2
    expect(r.stones).toBe(10);
    const s2 = freshGame(777, 2);
    const cs2 = createCombatState(s2, 'enemy_guard', { source: { type: 'wander' }, realmOffset: 1 });
    const r2 = combatVictoryReward(s2, cs2);
    expect(r2.cultivation).toBe(Math.round(getRealm(2).cultivationNeeded * 0.03));
    expect(r2.stones).toBe(10 + 3 * 8);
  });

  it('失败惩罚：扣修为与灵石；危险越阶且残血时致死', () => {
    const s = freshGame(777, 0);
    s.character.cultivation = 50;
    s.character.spiritStones = 100;
    const cs = createCombatState(s, 'enemy_wolf', { source: { type: 'wander' } });
    const pen = combatDefeatPenalty(s, cs);
    expect(pen.cultivationLoss).toBe(3); // 60*0.05=3
    expect(pen.stonesLoss).toBe(20);
    expect(pen.lethal).toBe(false);

    const csLethal = createCombatState(s, 'enemy_wolf', { source: { type: 'wander' }, realmOffset: 2 });
    csLethal.hpBefore = 1;
    expect(combatDefeatPenalty(s, csLethal).lethal).toBe(true);
  });
});

describe('combat · 引擎集成', () => {
  it('事件战斗：选战斗选项进入 combat 阶段，代价先结算，胜利应用 success 并返回 playing', () => {
    let s = freshGame(888, 2);
    const stonesBefore = s.character.spiritStones;
    s = enterEventCombat(s, 'combat_rogue', 'fight');
    expect(s.phase).toBe('combat');
    expect(s.pendingCombat).not.toBeNull();
    expect(s.pendingCombat!.enemy.name).toBe('拦路劫修');
    expect(s.pendingCombat!.source).toEqual({ type: 'event', templateId: 'combat_rogue', optionId: 'fight' });
    expect(s.character.spiritStones).toBe(stonesBefore);

    // 手动打完
    let guard = 0;
    while (s.phase === 'combat' && guard++ < 200) {
      s = combatPlayerAction(s, { type: 'attack' });
    }
    expect(['playing', 'dead']).toContain(s.phase);
    if (s.phase === 'playing') {
      expect(s.pendingCombat).toBeNull();
      expect(s.lastResolution).not.toBeNull();
      expect(s.stats.eventsResolved).toBe(1);
      expect(s.usedTemplates.includes('combat_rogue')).toBe(false); // once 未设置
    }
  });

  it('事件战斗：autoCombat 能打完并结算', () => {
    let s = freshGame(999, 3);
    s = enterEventCombat(s, 'combat_beast', 'fight');
    expect(s.phase).toBe('combat');
    s = autoCombat(s);
    expect(s.phase).not.toBe('combat');
    expect(s.pendingCombat).toBeNull();
    expect(s.stats.combats).toBeGreaterThanOrEqual(1);
  });

  it('战斗阶段中其他行动被忽略', () => {
    let s = freshGame(321, 1);
    s = enterEventCombat(s, 'combat_beast', 'fight');
    expect(s.phase).toBe('combat');
    const same = doAction(s, 'cultivate');
    expect(same).toBe(s);
    const same2 = doAction(s, 'wander');
    expect(same2).toBe(s);
  });

  it('战斗胜利：奖励与事件成功效果叠加，修为不超上限', () => {
    let s = freshGame(555, 5);
    s.character.cultivation = 0;
    s = enterEventCombat(s, 'combat_spar', 'fight');
    // 强制秒杀：给敌人 1 血
    s.pendingCombat!.enemy.hp = 1;
    let guard = 0;
    while (s.phase === 'combat' && guard++ < 50) {
      s = combatPlayerAction(s, { type: 'attack' });
      if (s.phase === 'combat') s.pendingCombat!.enemy.hp = 1;
    }
    expect(s.phase).toBe('playing');
    expect(s.character.cultivation).toBeGreaterThan(0);
    expect(s.character.cultivation).toBeLessThanOrEqual(18000);
  });

  it('战斗失败：气血归 1，修为灵石扣减', () => {
    let s = freshGame(556, 0);
    s.character.cultivation = 50;
    s.character.spiritStones = 100;
    s = enterEventCombat(s, 'combat_beast', 'fight');
    s.pendingCombat!.player.hp = 1;
    let guard = 0;
    while (s.phase === 'combat' && guard++ < 50) {
      s = combatPlayerAction(s, { type: 'defend' });
      if (s.phase === 'combat') s.pendingCombat!.player.hp = 1;
    }
    expect(s.phase).toBe('playing');
    expect(s.character.hp).toBe(1);
    expect(s.character.cultivation).toBeLessThan(50);
    expect(s.character.spiritStones).toBeLessThan(100);
  });

  it('存档往返保留 pendingCombat 与 pills', () => {
    let s = freshGame(557, 1);
    s = buyFromShop(s, 'pill_heal');
    s = enterEventCombat(s, 'combat_beast', 'fight');
    const raw = serializeSave(s);
    const back = parseSave(raw)!;
    expect(back.phase).toBe('combat');
    expect(back.pendingCombat!.enemy.name).toBe(s.pendingCombat!.enemy.name);
    expect(back.character.pills['pill_heal']).toBe(1);
  });
});
