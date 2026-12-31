import { describe, expect, it } from 'vitest';
import {
  allEnemiesDead,
  castBasicAttack,
  castSkill,
  createCombatState,
  createEnemy,
  enemyKindsForPoi,
  nearestEnemy,
  playerSkills,
  spawnEnemies,
  tickCombat,
} from '../src/core/combat';
import { createCharacter, rollCharacter } from '../src/core/character';
import { createRng } from '../src/core/rng';

function makeChar() {
  const d = rollCharacter(42);
  d.name = '试剑人';
  d.attributes = { physique: 60, comprehension: 60, luck: 50, mind: 60 };
  return createCharacter(d);
}

describe('combat · 即时动作战斗内核', () => {
  it('技能随属性与境界成长，高境界解锁飞剑', () => {
    const c = makeChar();
    const skills = playerSkills(c);
    expect(skills.map((s) => s.id)).toEqual(['spell', 'sword', 'talisman', 'heal', 'swordIntent', 'custom1', 'custom2']);
    expect(skills.map((s) => s.key)).toEqual(['1', '2', '3', '4', '5', '7', '8']);
    const spell0 = skills.find((s) => s.id === 'spell')!;
    c.realmIndex = 2;
    const skills2 = playerSkills(c);
    const spell2 = skills2.find((s) => s.id === 'spell')!;
    expect(spell2.damage).toBeGreaterThan(spell0.damage);
    expect(skills2.map((s) => s.id)).toContain('swordFly');
  });

  it('敌人属性随境界缩放，环形生成在玩家周围', () => {
    const rng = createRng(1);
    const e0 = createEnemy('wolf', 10, 10, 0, rng);
    const e2 = createEnemy('wolf', 10, 10, 2, rng);
    expect(e2.hp).toBeGreaterThan(e0.hp);
    expect(e2.damage).toBeGreaterThan(e0.damage);
    const spawned = spawnEnemies(['bandit', 'wolf'], { x: 20, y: 20 }, 0, createRng(2));
    expect(spawned).toHaveLength(2);
    for (const e of spawned) {
      const d = Math.hypot(e.x - 20, e.y - 20);
      expect(d).toBeGreaterThan(2.5);
      expect(d).toBeLessThan(5);
    }
  });

  it('非战斗状态拒绝出手', () => {
    const c = makeChar();
    const combat = createCombatState();
    expect(castSkill(combat, c, playerSkills(c), 'spell', { x: 0, y: 0 }, { x: 0, y: 0 }, createRng(1)).reason).toBe('未在战斗中');
    expect(castBasicAttack(combat, c, { x: 0, y: 0 }, createRng(1)).reason).toBe('未在战斗中');
  });

  it('普攻命中范围内敌人并进入出手间隔', () => {
    const c = makeChar();
    const rng = createRng(3);
    const combat = createCombatState();
    combat.active = true;
    const enemy = createEnemy('bandit', 5, 5, 0, rng);
    combat.enemies.push(enemy);
    const hpBefore = enemy.hp;
    const res = castBasicAttack(combat, c, { x: 5, y: 5 }, rng);
    expect(res.ok).toBe(true);
    expect(res.totalDamage).toBeGreaterThan(0);
    expect(enemy.hp).toBeLessThan(hpBefore);
    expect(combat.basicCooldown).toBe(0.35);
    expect(castBasicAttack(combat, c, { x: 5, y: 5 }, rng).reason).toBe('出手间隔中');
    // 太远则打不到
    combat.basicCooldown = 0;
    expect(castBasicAttack(combat, c, { x: 50, y: 50 }, rng).reason).toBe('目标不在范围内');
  });

  it('技能：扣蓝、冷却、范围判定、灵力不足', () => {
    const c = makeChar();
    const rng = createRng(4);
    const combat = createCombatState();
    combat.active = true;
    const enemy = createEnemy('bandit', 10, 10, 0, rng);
    combat.enemies.push(enemy);
    const skills = playerSkills(c);
    // 范围内没有敌人不会扣蓝
    const fail = castSkill(combat, c, skills, 'spell', { x: 0, y: 0 }, { x: 0, y: 0 }, rng);
    expect(fail.ok).toBe(false);
    expect(fail.reason).toBe('范围内没有敌人');
    expect(c.mp).toBe(c.maxMp);
    // 命中
    const mpBefore = c.mp;
    const spell = skills.find((s) => s.id === 'spell')!;
    const hit = castSkill(combat, c, skills, 'spell', { x: 0, y: 0 }, { x: 10, y: 10 }, rng);
    expect(hit.ok).toBe(true);
    expect(hit.hits).toHaveLength(1);
    expect(c.mp).toBe(mpBefore - spell.mpCost);
    expect(combat.cooldowns.spell).toBeGreaterThan(0);
    // 冷却中
    expect(castSkill(combat, c, skills, 'spell', { x: 0, y: 0 }, { x: 10, y: 10 }, rng).reason).toBe('技能冷却中');
    // 灵力不足
    c.mp = 0;
    combat.cooldowns.sword = 0;
    expect(castSkill(combat, c, skills, 'sword', { x: 0, y: 0 }, { x: 10, y: 10 }, rng).reason).toBe('灵力不足');
  });

  it('符箓以玩家为心，治疗回复自身且不超上限', () => {
    const c = makeChar();
    const rng = createRng(5);
    const combat = createCombatState();
    combat.active = true;
    const near = createEnemy('wolf', 3, 0, 0, rng);
    const far = createEnemy('wolf', 20, 0, 0, rng);
    combat.enemies.push(near, far);
    const skills = playerSkills(c);
    const tal = castSkill(combat, c, skills, 'talisman', { x: 0, y: 0 }, { x: 20, y: 0 }, rng);
    expect(tal.ok).toBe(true);
    expect(tal.hits.map((h) => h.enemyId)).toEqual([near.id]);

    c.hp = Math.max(1, c.maxHp - 5);
    const heal = castSkill(combat, c, skills, 'heal', { x: 0, y: 0 }, { x: 0, y: 0 }, rng);
    expect(heal.ok).toBe(true);
    expect(heal.heal).toBeGreaterThan(0);
    expect(c.hp).toBeLessThanOrEqual(c.maxHp);
  });

  it('击杀与 allEnemiesDead、nearestEnemy', () => {
    const c = makeChar();
    const rng = createRng(6);
    const combat = createCombatState();
    combat.active = true;
    const enemy = createEnemy('wolf', 1, 0, 0, rng);
    enemy.hp = 1;
    combat.enemies.push(enemy);
    expect(nearestEnemy(combat, { x: 0, y: 0 }, 5)?.id).toBe(enemy.id);
    expect(allEnemiesDead(combat)).toBe(false);
    const res = castBasicAttack(combat, c, { x: 1, y: 0 }, rng);
    expect(res.ok).toBe(true);
    expect(res.hits[0].killed).toBe(true);
    expect(enemy.alive).toBe(false);
    expect(allEnemiesDead(combat)).toBe(true);
    expect(nearestEnemy(combat, { x: 0, y: 0 }, 5)).toBeNull();
  });

  it('tickCombat：敌人追击、攻击、无敌帧与冷却衰减', () => {
    const c = makeChar();
    const rng = createRng(7);
    const combat = createCombatState();
    combat.active = true;
    const enemy = createEnemy('bandit', 6, 0, 0, rng);
    combat.enemies.push(enemy);
    const startX = enemy.x;
    tickCombat(combat, { x: 0, y: 0 }, c, 0.1, rng);
    expect(enemy.x).toBeLessThan(startX);
    expect(combat.elapsed).toBeCloseTo(0.1);

    enemy.x = 0.5;
    enemy.y = 0;
    enemy.attackTimer = 0;
    const hit = tickCombat(combat, { x: 0, y: 0 }, c, 0.1, rng);
    expect(hit.damageToPlayer).toBeGreaterThan(0);
    expect(combat.damageTaken).toBe(hit.damageToPlayer);
    expect(combat.playerInvuln).toBe(0.5);
    // 无敌帧内再次 tick 不受伤
    enemy.attackTimer = 0;
    const hit2 = tickCombat(combat, { x: 0, y: 0 }, c, 0.1, rng);
    expect(hit2.damageToPlayer).toBe(0);

    // 非战斗状态 tick 不推进
    combat.active = false;
    const t = combat.elapsed;
    tickCombat(combat, { x: 0, y: 0 }, c, 1, rng);
    expect(combat.elapsed).toBe(t);
  });

  it('地标类型决定敌人组合', () => {
    const rng = createRng(8);
    for (let i = 0; i < 20; i++) {
      expect(enemyKindsForPoi('den', rng).every((k) => k === 'wolf' || k === 'serpent' || k === 'tiger')).toBe(true);
      expect(enemyKindsForPoi('vein', rng).every((k) => k === 'serpent' || k === 'tiger')).toBe(true);
      expect(enemyKindsForPoi('ruin', rng).every((k) => k === 'bandit' || k === 'rogue')).toBe(true);
      expect(enemyKindsForPoi('secret', rng).every((k) => k === 'demonCultivator' || k === 'rogue')).toBe(true);
      expect(enemyKindsForPoi('village', rng)).toEqual(['bandit']);
    }
  });
});
