// 万劫问仙 · 即时动作战斗规则内核（纯逻辑，不依赖渲染与 DOM）
// WASD 走位、左键普攻、数字键 1–4 释放技能、空格/Shift 闪避；命中/冷却/敌人追击都在这里计算。
import { ELEMENTS, type Element } from './constants';
import type { Character } from './types';
import type { Rng } from './rng';

export type SkillId = 'spell' | 'sword' | 'talisman' | 'heal';
export type EnemyKind = 'bandit' | 'demonCultivator' | 'rogue' | 'wolf' | 'tiger' | 'serpent';

export const ENEMY_KINDS: EnemyKind[] = ['bandit', 'demonCultivator', 'rogue', 'wolf', 'tiger', 'serpent'];

export const ENEMY_NAMES: Record<EnemyKind, string> = {
  bandit: '山匪',
  demonCultivator: '魔修',
  rogue: '散修',
  wolf: '苍狼',
  tiger: '赤瞳灵虎',
  serpent: '青鳞蟒',
};

export interface EnemyBase {
  hp: number;
  damage: number;
  speed: number;
  attackRange: number;
  attackCooldown: number;
  aggroRange: number;
}

export const ENEMY_BASE: Record<EnemyKind, EnemyBase> = {
  bandit: { hp: 58, damage: 6, speed: 2.4, attackRange: 1.5, attackCooldown: 1.5, aggroRange: 11 },
  demonCultivator: { hp: 76, damage: 9, speed: 2.7, attackRange: 1.7, attackCooldown: 1.7, aggroRange: 12 },
  rogue: { hp: 64, damage: 7, speed: 2.8, attackRange: 1.6, attackCooldown: 1.4, aggroRange: 11 },
  wolf: { hp: 46, damage: 5, speed: 3.3, attackRange: 1.4, attackCooldown: 1.1, aggroRange: 10 },
  tiger: { hp: 88, damage: 11, speed: 3.0, attackRange: 1.6, attackCooldown: 1.6, aggroRange: 12 },
  serpent: { hp: 60, damage: 8, speed: 2.5, attackRange: 1.7, attackCooldown: 1.5, aggroRange: 10 },
};

export interface SkillDef {
  id: SkillId;
  name: string;
  desc: string;
  key: string;
  cooldown: number;
  mpCost: number;
  /** 目标半径（瓦片） */
  range: number;
  damage: number;
  heal?: number;
}

const ELEMENT_SPELL: Record<Element, string> = {
  metal: '庚金剑气',
  wood: '青木缠藤',
  water: '玄水寒掌',
  fire: '离火符',
  earth: '厚土震',
};

/** 当前角色的四项战斗技能（数值随属性与境界成长） */
export function playerSkills(c: Character): SkillDef[] {
  const a = c.attributes;
  const r = c.realmIndex;
  return [
    {
      id: 'spell',
      name: ELEMENT_SPELL[c.element],
      desc: `五行术法 · ${ELEMENTS[c.element].name}行`,
      key: '1',
      cooldown: 2.2,
      mpCost: 8,
      range: 2.4,
      damage: Math.round(16 + a.comprehension * 0.35 + r * 9),
    },
    {
      id: 'sword',
      name: '流光飞剑',
      desc: '剑诀 · 近身点杀',
      key: '2',
      cooldown: 1.4,
      mpCost: 6,
      range: 2.0,
      damage: Math.round(12 + a.physique * 0.3 + r * 7),
    },
    {
      id: 'talisman',
      name: '镇邪符',
      desc: '符箓 · 以自身为心，范围镇杀',
      key: '3',
      cooldown: 6,
      mpCost: 14,
      range: 4.5,
      damage: Math.round(24 + a.comprehension * 0.4 + r * 11),
    },
    {
      id: 'heal',
      name: '回气丹',
      desc: '丹术 · 回复气血',
      key: '4',
      cooldown: 12,
      mpCost: 0,
      range: 0,
      damage: 0,
      heal: Math.round(c.maxHp * 0.25 + c.maxMp * 0.05),
    },
  ];
}

export interface EnemyState {
  id: string;
  kind: EnemyKind;
  name: string;
  x: number;
  y: number;
  facing: number;
  hp: number;
  maxHp: number;
  damage: number;
  speed: number;
  attackRange: number;
  attackCooldown: number;
  attackTimer: number;
  aggroRange: number;
  alive: boolean;
  hitFlash: number;
}

export interface CombatState {
  active: boolean;
  enemies: EnemyState[];
  cooldowns: Record<SkillId, number>;
  playerInvuln: number;
  basicCooldown: number;
  elapsed: number;
  damageTaken: number;
  enemiesDefeated: number;
  basicHits: number;
  skillCasts: number;
}

export function createCombatState(): CombatState {
  return {
    active: false,
    enemies: [],
    cooldowns: { spell: 0, sword: 0, talisman: 0, heal: 0 },
    playerInvuln: 0,
    basicCooldown: 0,
    elapsed: 0,
    damageTaken: 0,
    enemiesDefeated: 0,
    basicHits: 0,
    skillCasts: 0,
  };
}

let enemySeq = 0;

export function createEnemy(
  kind: EnemyKind,
  x: number,
  y: number,
  realmIndex: number,
  rng: Rng,
  id?: string,
): EnemyState {
  const base = ENEMY_BASE[kind];
  const hp = Math.round(base.hp * (1 + realmIndex * 0.35));
  return {
    id: id ?? `e_${++enemySeq}_${Math.floor(rng.next() * 1e6).toString(36)}`,
    kind,
    name: ENEMY_NAMES[kind],
    x,
    y,
    facing: 0,
    hp,
    maxHp: hp,
    damage: Math.round(base.damage * (1 + realmIndex * 0.25)),
    speed: base.speed,
    attackRange: base.attackRange,
    attackCooldown: base.attackCooldown,
    attackTimer: 0.4,
    aggroRange: base.aggroRange,
    alive: true,
    hitFlash: 0,
  };
}

/** 在玩家周围环形生成敌人 */
export function spawnEnemies(
  kinds: EnemyKind[],
  around: { x: number; y: number },
  realmIndex: number,
  rng: Rng,
): EnemyState[] {
  return kinds.map((kind, i) => {
    const ang = (i / Math.max(1, kinds.length)) * Math.PI * 2 + rng.range(0, Math.PI * 2);
    const radius = 2.8 + rng.range(0, 2.0);
    return createEnemy(kind, around.x + Math.sin(ang) * radius, around.y + Math.cos(ang) * radius, realmIndex, rng);
  });
}

export interface CombatTickResult {
  damageToPlayer: number;
  hits: Array<{ enemyId: string; damage: number }>;
}

/** 推进一帧战斗：冷却、敌人追击与出手、玩家受击无敌帧 */
export function tickCombat(
  combat: CombatState,
  player: { x: number; y: number },
  character: Character,
  dt: number,
  rng: Rng,
): CombatTickResult {
  const result: CombatTickResult = { damageToPlayer: 0, hits: [] };
  if (!combat.active) return result;

  combat.elapsed += dt;
  combat.playerInvuln = Math.max(0, combat.playerInvuln - dt);
  combat.basicCooldown = Math.max(0, combat.basicCooldown - dt);
  for (const id of Object.keys(combat.cooldowns) as SkillId[]) {
    combat.cooldowns[id] = Math.max(0, combat.cooldowns[id] - dt);
  }

  for (const e of combat.enemies) {
    if (!e.alive) continue;
    e.hitFlash = Math.max(0, e.hitFlash - dt);
    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const dist = Math.hypot(dx, dy);
    if (dist > e.aggroRange) continue;
    if (dist > e.attackRange) {
      const step = Math.min(dist - e.attackRange, e.speed * dt);
      e.x += (dx / dist) * step;
      e.y += (dy / dist) * step;
      e.facing = Math.atan2(dx, dy);
      e.attackTimer = Math.max(0, e.attackTimer - dt);
    } else {
      e.facing = Math.atan2(dx, dy);
      e.attackTimer -= dt;
      if (e.attackTimer <= 0 && combat.playerInvuln <= 0) {
        e.attackTimer = e.attackCooldown;
        const raw = e.damage * (0.85 + rng.next() * 0.3);
        const mitigation = 1 - Math.min(0.5, character.attributes.physique * 0.004);
        const dmg = Math.max(1, Math.round(raw * mitigation));
        combat.playerInvuln = 0.5;
        combat.damageTaken += dmg;
        result.damageToPlayer += dmg;
        result.hits.push({ enemyId: e.id, damage: dmg });
      }
    }
  }
  return result;
}

export interface CastResult {
  ok: boolean;
  reason?: string;
  skill?: SkillDef;
  totalDamage: number;
  hits: Array<{ enemyId: string; damage: number; killed: boolean }>;
  heal?: number;
}

function dealDamage(
  combat: CombatState,
  enemies: EnemyState[],
  raw: number,
  rng: Rng,
): { totalDamage: number; hits: Array<{ enemyId: string; damage: number; killed: boolean }> } {
  const hits: Array<{ enemyId: string; damage: number; killed: boolean }> = [];
  let totalDamage = 0;
  for (const e of enemies) {
    const dmg = Math.max(1, Math.round(raw * (0.9 + rng.next() * 0.2)));
    e.hp = Math.max(0, e.hp - dmg);
    e.hitFlash = 0.18;
    totalDamage += dmg;
    const killed = e.hp <= 0;
    if (killed) {
      e.alive = false;
      combat.enemiesDefeated += 1;
    }
    hits.push({ enemyId: e.id, damage: dmg, killed });
  }
  return { totalDamage, hits };
}

/** 左键普攻：以点击地面位置为圆心命中范围内最近的敌人；bonus 为法宝/灵兽等的额外攻击 */
export function castBasicAttack(
  combat: CombatState,
  character: Character,
  aim: { x: number; y: number },
  rng: Rng,
  bonus = 0,
): CastResult {
  if (!combat.active) return { ok: false, reason: '未在战斗中', totalDamage: 0, hits: [] };
  if (combat.basicCooldown > 0) return { ok: false, reason: '出手间隔中', totalDamage: 0, hits: [] };
  const inRange = combat.enemies
    .filter((e) => e.alive && Math.hypot(e.x - aim.x, e.y - aim.y) <= 2.2)
    .sort((a, b) => Math.hypot(a.x - aim.x, a.y - aim.y) - Math.hypot(b.x - aim.x, b.y - aim.y));
  if (inRange.length === 0) return { ok: false, reason: '目标不在范围内', totalDamage: 0, hits: [] };

  combat.basicCooldown = 0.35;
  const base = Math.round(6 + character.attributes.physique * 0.18 + character.realmIndex * 4) + Math.max(0, Math.round(bonus));
  const { totalDamage, hits } = dealDamage(combat, [inRange[0]], base, rng);
  combat.basicHits += 1;
  return { ok: true, totalDamage, hits };
}

/** 数字键技能：治疗作用于自身；术法/剑诀以瞄准点为目标；符箓以自身为心；bonus 为法宝/灵兽/符箓的额外伤害 */
export function castSkill(
  combat: CombatState,
  character: Character,
  skills: SkillDef[],
  skillId: SkillId,
  playerPos: { x: number; y: number },
  aim: { x: number; y: number },
  rng: Rng,
  bonus = 0,
): CastResult {
  if (!combat.active) return { ok: false, reason: '未在战斗中', totalDamage: 0, hits: [] };
  const skill = skills.find((s) => s.id === skillId);
  if (!skill) return { ok: false, reason: '未知技能', totalDamage: 0, hits: [] };
  if (combat.cooldowns[skillId] > 0) return { ok: false, reason: '技能冷却中', skill, totalDamage: 0, hits: [] };
  if (character.mp < skill.mpCost) return { ok: false, reason: '灵力不足', skill, totalDamage: 0, hits: [] };

  if (skillId === 'heal') {
    const before = character.hp;
    character.hp = Math.min(character.maxHp, character.hp + (skill.heal ?? 0));
    character.mp = Math.max(0, character.mp - skill.mpCost);
    combat.cooldowns[skillId] = skill.cooldown;
    combat.skillCasts += 1;
    return { ok: true, skill, totalDamage: 0, hits: [], heal: character.hp - before };
  }

  const center = skillId === 'talisman' ? playerPos : aim;
  const targets = combat.enemies.filter(
    (e) => e.alive && Math.hypot(e.x - center.x, e.y - center.y) <= skill.range,
  );
  if (targets.length === 0) {
    return { ok: false, reason: '范围内没有敌人', skill, totalDamage: 0, hits: [] };
  }

  character.mp = Math.max(0, character.mp - skill.mpCost);
  combat.cooldowns[skillId] = skill.cooldown;
  combat.skillCasts += 1;
  const raw = skill.damage + Math.max(0, Math.round(bonus));
  const { totalDamage, hits } = dealDamage(combat, targets, raw, rng);
  return { ok: true, skill, totalDamage, hits };
}

/** 最近的存活敌人（供数字键技能自动瞄准） */
export function nearestEnemy(
  combat: CombatState,
  pos: { x: number; y: number },
  maxDist = 7,
): EnemyState | null {
  let best: EnemyState | null = null;
  let bestDist = Infinity;
  for (const e of combat.enemies) {
    if (!e.alive) continue;
    const d = Math.hypot(e.x - pos.x, e.y - pos.y);
    if (d <= maxDist && d < bestDist) {
      best = e;
      bestDist = d;
    }
  }
  return best;
}

export function allEnemiesDead(combat: CombatState): boolean {
  return combat.enemies.length > 0 && combat.enemies.every((e) => !e.alive);
}

/** 按地标类型决定可能出现的敌人组合 */
export function enemyKindsForPoi(kind: string, rng: Rng): EnemyKind[] {
  switch (kind) {
    case 'den':
      return rng.chance(0.35) ? [rng.pick(['wolf', 'serpent'] as EnemyKind[]), 'tiger'] : [rng.pick(['wolf', 'serpent'] as EnemyKind[])];
    case 'vein':
      return rng.chance(0.4) ? ['serpent', 'tiger'] : ['serpent'];
    case 'ruin':
      return rng.chance(0.5) ? ['bandit', 'rogue'] : ['rogue'];
    case 'secret':
      return rng.chance(0.5) ? ['demonCultivator', 'rogue'] : ['demonCultivator'];
    default:
      return ['bandit'];
  }
}
