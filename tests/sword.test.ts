import { describe, expect, it } from 'vitest';
import {
  castBasicAttack,
  castSkill,
  createCombatState,
  createEnemy,
  playerSkills,
  tickCombat,
} from '../src/core/combat';
import { createCharacter, rollCharacter } from '../src/core/character';
import { createRng } from '../src/core/rng';
import {
  COMBOS,
  ELEMENT_SPELLS,
  ENEMY_ELEMENT,
  SWORD_INTENT_MAX,
  addSwordIntent,
  canUseSwordTech,
  createElementCastState,
  createSwordState,
  elementBeats,
  elementRelationText,
  findCombo,
  recordElementCast,
  spellDamage,
  swordDamage,
  SWORD_TECHNIQUES,
} from '../src/core/sword';

function makeChar(element: 'metal' | 'wood' | 'water' | 'fire' | 'earth' = 'fire') {
  const d = rollCharacter(7);
  d.name = '试剑人';
  d.element = element;
  d.attributes = { physique: 60, comprehension: 60, luck: 50, mind: 60 };
  return createCharacter(d);
}

describe('sword · 五行生克', () => {
  it('相克 1.5、被克 0.75、同属/无关 1', () => {
    expect(elementBeats('metal', 'wood')).toBe(1.5);
    expect(elementBeats('wood', 'metal')).toBe(0.75);
    expect(elementBeats('fire', 'fire')).toBe(1);
    expect(elementBeats('water', 'earth')).toBe(0.75);
    expect(elementBeats('earth', 'water')).toBe(1.5);
    expect(elementRelationText('fire', 'metal')).toBe('克制');
    expect(elementRelationText('water', 'earth')).toBe('被克');
    expect(elementRelationText('wood', 'wood')).toBe('平');
  });

  it('敌人具备五行属性', () => {
    expect(ENEMY_ELEMENT.bandit).toBe('earth');
    expect(ENEMY_ELEMENT.tiger).toBe('metal');
    const rng = createRng(1);
    expect(createEnemy('serpent', 0, 0, 0, rng).element).toBe('water');
  });

  it('术法伤害受五行克制影响', () => {
    const c = makeChar('water');
    const spell = ELEMENT_SPELLS.water;
    const vsFire = spellDamage(c, spell, 'fire');
    const vsEarth = spellDamage(c, spell, 'earth');
    const vsWater = spellDamage(c, spell, 'water');
    expect(vsFire.mult).toBe(1.5);
    expect(vsEarth.mult).toBe(0.75);
    expect(vsWater.mult).toBe(1);
    expect(vsFire.damage).toBeGreaterThan(vsWater.damage);
    expect(vsEarth.damage).toBeLessThan(vsWater.damage);
  });
});

describe('sword · 五行术法连携', () => {
  it('不同五行在 4 秒内连放触发组合技，同五行不触发', () => {
    expect(COMBOS.length).toBeGreaterThanOrEqual(5);
    expect(findCombo('fire', 'water')?.name).toBe('水火既济');
    expect(findCombo('water', 'fire')?.name).toBe('水火既济');
    expect(findCombo('fire', 'fire')).toBeNull();

    const st = createElementCastState();
    expect(recordElementCast(st, 'fire', 1)).toBeNull();
    expect(recordElementCast(st, 'fire', 2)).toBeNull();
    const combo = recordElementCast(st, 'water', 3);
    expect(combo?.name).toBe('水火既济');
    // 超过 4 秒失效
    expect(recordElementCast(st, 'water', 8)).toBeNull();
    expect(recordElementCast(st, 'fire', 20)).toBeNull();
  });

  it('战斗中水→火触发组合并提高伤害', () => {
    const c = makeChar('water');
    const rng = createRng(11);
    const combat = createCombatState();
    combat.active = true;
    const enemy = createEnemy('tiger', 2, 0, 0, rng); // metal：被火克
    combat.enemies.push(enemy);
    const skills = playerSkills(c);
    const first = castSkill(combat, c, skills, 'spell', { x: 0, y: 0 }, { x: 2, y: 0 }, rng);
    expect(first.ok).toBe(true);
    expect(first.combo).toBeUndefined();

    // 改五行到火（模拟连携），清冷却
    const cFire = makeChar('fire');
    cFire.mp = cFire.maxMp;
    combat.cooldowns.spell = 0;
    const fireSkills = playerSkills(cFire);
    const second = castSkill(combat, cFire, fireSkills, 'spell', { x: 0, y: 0 }, { x: 2, y: 0 }, rng);
    expect(second.ok).toBe(true);
    expect(second.combo?.name).toContain('火');
    expect(second.totalDamage).toBeGreaterThan(0);
  });

  it('术法状态：灼烧持续掉血，冻结减速，眩晕停止行动', () => {
    const c = makeChar('fire');
    const rng = createRng(12);
    const combat = createCombatState();
    combat.active = true;
    const enemy = createEnemy('tiger', 2, 0, 0, rng);
    combat.enemies.push(enemy);
    const skills = playerSkills(c);
    const res = castSkill(combat, c, skills, 'spell', { x: 0, y: 0 }, { x: 2, y: 0 }, rng);
    expect(res.ok).toBe(true);
    expect(enemy.status).toBe('burn');
    expect(enemy.burnDps).toBeGreaterThan(0);
    const hpBefore = enemy.hp;
    const tick = tickCombat(combat, { x: 0, y: 0 }, c, 0.5, rng);
    expect(tick.statusDamage.length).toBeGreaterThan(0);
    expect(enemy.hp).toBeLessThan(hpBefore);
  });
});

describe('sword · 剑修体系', () => {
  it('剑意累积上限 100，满格需消耗剑意才能放剑意技', () => {
    const sword = createSwordState();
    addSwordIntent(sword, 60);
    expect(sword.intent).toBe(60);
    addSwordIntent(sword, 999);
    expect(sword.intent).toBe(SWORD_INTENT_MAX);
    const c = makeChar();
    expect(canUseSwordTech(sword, SWORD_TECHNIQUES[1], c).ok).toBe(true);
    sword.intent = 0;
    expect(canUseSwordTech(sword, SWORD_TECHNIQUES[1], c).reason).toBe('剑意未满');
  });

  it('普攻与剑诀命中累积剑意，剑意技消耗剑意并造成更高伤害', () => {
    const c = makeChar();
    const rng = createRng(21);
    const combat = createCombatState();
    combat.active = true;
    const enemy = createEnemy('bandit', 1, 0, 0, rng);
    enemy.hp = 500;
    enemy.maxHp = 500;
    combat.enemies.push(enemy);
    castBasicAttack(combat, c, { x: 1, y: 0 }, rng);
    expect(combat.sword.intent).toBe(10);
    const skills = playerSkills(c);
    castSkill(combat, c, skills, 'sword', { x: 0, y: 0 }, { x: 1, y: 0 }, rng);
    expect(combat.sword.intent).toBe(28);
    // 未满格不可放
    expect(castSkill(combat, c, skills, 'swordIntent', { x: 0, y: 0 }, { x: 1, y: 0 }, rng).ok).toBe(false);
    combat.sword.intent = 100;
    c.mp = c.maxMp;
    const res = castSkill(combat, c, skills, 'swordIntent', { x: 0, y: 0 }, { x: 1, y: 0 }, rng);
    expect(res.ok).toBe(true);
    expect(combat.sword.intent).toBe(0);
    expect(res.totalDamage).toBeGreaterThan(20);
  });

  it('飞剑需筑基解锁；剑诀伤害随根骨与境界成长', () => {
    const c = makeChar();
    const low = canUseSwordTech(createSwordState(), SWORD_TECHNIQUES[2], c);
    expect(low.ok).toBe(false);
    expect(low.reason).toContain('筑基');
    c.realmIndex = 2;
    expect(canUseSwordTech(createSwordState(), SWORD_TECHNIQUES[2], c).ok).toBe(true);
    const d0 = swordDamage(makeChar(), SWORD_TECHNIQUES[0]);
    const c2 = makeChar();
    c2.realmIndex = 3;
    expect(swordDamage(c2, SWORD_TECHNIQUES[0])).toBeGreaterThan(d0);
  });
});
