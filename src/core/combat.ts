// 万劫问仙 · 即时动作战斗规则内核（纯逻辑，不依赖渲染与 DOM）
// WASD 走位、左键普攻、数字键 1–4 释放技能、空格/Shift 闪避；命中/冷却/敌人追击都在这里计算。
import { type Element } from './constants';
import type { Character } from './types';
import type { Rng } from './rng';
import {
  ELITE_DAMAGE_MULT,
  ELITE_HP_MULT,
  ELITE_REWARD_MULT,
  difficultyRewardMult,
  type DifficultyId,
} from './difficulty';
import {
  BOSS_AOE_COOLDOWN,
  BOSS_AOE_DAMAGE_MULT,
  BOSS_DAMAGE_MULT,
  BOSS_HP_MULT,
  BOSS_SUMMON_KINDS,
  bossName,
  BOSS_ENRAGE_HP,
  BOSS_FRENZY_HP,
  BOSS_ENRAGE_SPEED_MULT,
  BOSS_FRENZY_SPEED_MULT,
  bossTierDamageMult,
  bossTierAoeCooldown,
  bossTierAoeRadius,
} from './boss';
import {
  ELEMENT_SPELLS,
  ENEMY_ELEMENT,
  SWORD_INTENT_MAX,
  SWORD_TECHNIQUES,
  addSwordIntent,
  canUseSwordTech,
  elementBeats,
  recordElementCast,
  createElementCastState,
  swordDamage,
  type ComboDef,
  type ElementCastState,
  type SpellDef,
  type SpellStatus,
  type SwordDef,
  type SwordState,
} from './sword';
import { resolveAura, type AuraState } from './reactions';

import { customSpellPlaceholder, customSpellSkillDef } from './customSpells';
import type { CustomSpellDef } from './arts';

export type SkillId = 'spell' | 'sword' | 'talisman' | 'heal' | 'swordIntent' | 'swordFly' | 'custom1' | 'custom2';
export type EnemyKind =
  | 'bandit'
  | 'demonCultivator'
  | 'rogue'
  | 'wolf'
  | 'tiger'
  | 'serpent'
  | 'ghost'
  | 'puppet'
  | 'demonLord';

export const ENEMY_KINDS: EnemyKind[] = [
  'bandit',
  'demonCultivator',
  'rogue',
  'wolf',
  'tiger',
  'serpent',
  'ghost',
  'puppet',
  'demonLord',
];

export const ENEMY_NAMES: Record<EnemyKind, string> = {
  bandit: '山匪',
  demonCultivator: '魔修',
  rogue: '散修',
  wolf: '苍狼',
  tiger: '赤瞳灵虎',
  serpent: '青鳞蟒',
  ghost: '鬼修',
  puppet: '傀儡',
  demonLord: '魔将',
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
  ghost: { hp: 70, damage: 10, speed: 3.0, attackRange: 1.6, attackCooldown: 1.4, aggroRange: 12 },
  puppet: { hp: 112, damage: 12, speed: 1.9, attackRange: 1.6, attackCooldown: 2.0, aggroRange: 10 },
  demonLord: { hp: 156, damage: 18, speed: 2.25, attackRange: 1.8, attackCooldown: 1.6, aggroRange: 14 },
};

/** 战斗胜利时的基础战利品（灵石 / 修为），再乘难度与精英倍率 */
export const ENEMY_REWARDS: Record<EnemyKind, { stones: number; cultivation: number }> = {
  bandit: { stones: 4, cultivation: 1 },
  demonCultivator: { stones: 6, cultivation: 2 },
  rogue: { stones: 5, cultivation: 2 },
  wolf: { stones: 3, cultivation: 1 },
  tiger: { stones: 6, cultivation: 2 },
  serpent: { stones: 4, cultivation: 2 },
  ghost: { stones: 7, cultivation: 3 },
  puppet: { stones: 7, cultivation: 3 },
  demonLord: { stones: 18, cultivation: 8 },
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
  /** 术法五行（仅 id === 'spell' 时有效） */
  element?: Element;
  /** 剑诀定义（仅剑修技能有效） */
  sword?: SwordDef;
  /** 符箓/镇邪等以自身为心 */
  selfCentered?: boolean;
}

/** 当前角色的战斗技能：术法 / 基础剑诀 / 镇邪符 / 回气丹 / 剑意技 / 飞剑（随境界解锁） */
export function playerSkills(c: Character, arts?: { customSpells?: CustomSpellDef[] }): SkillDef[] {
  const a = c.attributes;
  const r = c.realmIndex;
  const spell = ELEMENT_SPELLS[c.element];
  const list: SkillDef[] = [
    {
      id: 'spell',
      name: spell.name,
      desc: `${spell.desc}（${spell.effectDesc}）`,
      key: '1',
      cooldown: spell.cooldown,
      mpCost: spell.mpCost,
      range: spell.range,
      damage: Math.round(spell.damage + a.comprehension * 0.35 + r * 8),
      element: c.element,
    },
    {
      id: 'sword',
      name: '剑气斩',
      desc: '剑诀 · 近身横扫，命中回复剑意',
      key: '2',
      cooldown: 1.4,
      mpCost: 6,
      range: 2.2,
      damage: Math.round(12 + a.physique * 0.3 + r * 7),
      sword: SWORD_TECHNIQUES[0],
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
      selfCentered: true,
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
  const intent = SWORD_TECHNIQUES[1];
  list.push({
    id: 'swordIntent',
    name: intent.name,
    desc: intent.desc,
    key: '5',
    cooldown: intent.cooldown,
    mpCost: intent.mpCost,
    range: intent.range,
    damage: swordDamage(c, intent),
    sword: intent,
  });
  if (r >= 2) {
    const fly = SWORD_TECHNIQUES[2];
    list.push({
      id: 'swordFly',
      name: fly.name,
      desc: fly.desc,
      key: '6',
      cooldown: fly.cooldown,
      mpCost: fly.mpCost,
      range: fly.range,
      damage: swordDamage(c, fly),
      sword: fly,
    });
  }
  const customs = arts?.customSpells ?? [];
  for (let i = 0; i < 2; i++) {
    const sp = customs[i];
    list.push(sp ? customSpellSkillDef(sp, i, c) : customSpellPlaceholder(i));
  }
  return list;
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
  /** 五行属性（来自敌人种类） */
  element: Element;
  /** 状态：灼烧 / 冻结 / 破甲 / 眩晕 */
  status: SpellStatus;
  statusTimer: number;
  /** 破甲剩余时间 */
  armorBreak: number;
  /** 眩晕剩余时间 */
  stun: number;
  /** 冻结剩余时间（减速 60%） */
  freeze: number;
  /** 灼烧每秒伤害 */
  burnDps: number;
  /** 精英敌人：气血与伤害更高、名字带前缀、战利品更丰 */
  elite: boolean;
  /** 魔君（Boss）：气血伤害大幅强化，带周期范围技与半血召唤 */
  boss?: boolean;
  enrageTier?: number;
  /** 魔君范围技冷却计时 */
  skillTimer?: number;
  /** 魔君是否已在半血时召唤魔仆 */
  summoned?: boolean;
  /** 五行反应残留光环：最近一次元素命中留下的元素，4 秒内有效 */
  aura?: AuraState;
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
  /** 剑意（0–100） */
  sword: SwordState;
  /** 五行术法连携状态 */
  elementCasts: ElementCastState;
  /** 上一次触发的组合技 */
  lastCombo: ComboDef | null;
}

export function createCombatState(): CombatState {
  return {
    active: false,
    enemies: [],
    cooldowns: { spell: 0, sword: 0, talisman: 0, heal: 0, swordIntent: 0, swordFly: 0, custom1: 0, custom2: 0 },
    playerInvuln: 0,
    basicCooldown: 0,
    elapsed: 0,
    damageTaken: 0,
    enemiesDefeated: 0,
    basicHits: 0,
    skillCasts: 0,
    sword: { intent: 0 },
    elementCasts: createElementCastState(),
    lastCombo: null,
  };
}

let enemySeq = 0;

export interface EnemySpawnOptions {
  /** 气血倍率（难度） */
  hpMult?: number;
  /** 伤害倍率（难度） */
  damageMult?: number;
  /** 强制精英（undefined 则由 spawnEnemies 按概率决定） */
  elite?: boolean;
  /** 魔君（Boss） */
  boss?: boolean;
}

export function createEnemy(
  kind: EnemyKind,
  x: number,
  y: number,
  realmIndex: number,
  rng: Rng,
  id?: string,
  opts?: EnemySpawnOptions,
): EnemyState {
  const base = ENEMY_BASE[kind];
  const elite = opts?.elite === true;
  const boss = opts?.boss === true;
  const hpMult = (opts?.hpMult ?? 1) * (elite ? ELITE_HP_MULT : 1) * (boss ? BOSS_HP_MULT : 1);
  const dmgMult = (opts?.damageMult ?? 1) * (elite ? ELITE_DAMAGE_MULT : 1) * (boss ? BOSS_DAMAGE_MULT : 1);
  const hp = Math.max(1, Math.round(base.hp * (1 + realmIndex * 0.35) * hpMult));
  return {
    id: id ?? `e_${++enemySeq}_${Math.floor(rng.next() * 1e6).toString(36)}`,
    kind,
    name: boss ? bossName(kind) : elite ? `精英·${ENEMY_NAMES[kind]}` : ENEMY_NAMES[kind],
    x,
    y,
    facing: 0,
    hp,
    maxHp: hp,
    damage: Math.max(1, Math.round(base.damage * (1 + realmIndex * 0.25) * dmgMult)),
    speed: base.speed,
    attackRange: base.attackRange,
    attackCooldown: base.attackCooldown,
    attackTimer: 0.4,
    aggroRange: base.aggroRange,
    alive: true,
    hitFlash: 0,
    element: ENEMY_ELEMENT[kind] ?? 'earth',
    status: null,
    statusTimer: 0,
    armorBreak: 0,
    stun: 0,
    freeze: 0,
    burnDps: 0,
    elite,
    boss,
    skillTimer: boss ? BOSS_AOE_COOLDOWN : undefined,
  };
}

/** 在玩家周围环形生成敌人（可按难度倍率与精英概率生成） */
export function spawnEnemies(
  kinds: EnemyKind[],
  around: { x: number; y: number },
  realmIndex: number,
  rng: Rng,
  opts?: { hpMult?: number; damageMult?: number; eliteChance?: number; boss?: boolean },
): EnemyState[] {
  return kinds.map((kind, i) => {
    const ang = (i / Math.max(1, kinds.length)) * Math.PI * 2 + rng.range(0, Math.PI * 2);
    const radius = 2.8 + rng.range(0, 2.0);
    const elite = (opts?.eliteChance ?? 0) > 0 && rng.chance(opts!.eliteChance!);
    const boss = i === 0 && opts?.boss === true;
    return createEnemy(kind, around.x + Math.sin(ang) * radius, around.y + Math.cos(ang) * radius, realmIndex, rng, undefined, {
      hpMult: opts?.hpMult,
      damageMult: opts?.damageMult,
      elite: boss ? false : elite,
      boss,
    });
  });
}

export interface CombatReward {
  stones: number;
  cultivation: number;
}

/** 战斗胜利的战利品：按敌人种类基础奖励 × 精英倍率 × 难度倍率 */
export function combatReward(
  enemies: Array<{ kind: EnemyKind; elite: boolean }>,
  difficulty: DifficultyId | string | undefined,
): CombatReward {
  const mult = difficultyRewardMult(difficulty);
  let stones = 0;
  let cultivation = 0;
  for (const e of enemies) {
    const r = ENEMY_REWARDS[e.kind] ?? { stones: 3, cultivation: 2 };
    const em = e.elite ? ELITE_REWARD_MULT : 1;
    stones += r.stones * em;
    cultivation += r.cultivation * em;
  }
  return { stones: Math.round(stones * mult), cultivation: Math.round(cultivation * mult) };
}

export interface CombatTickResult {
  damageToPlayer: number;
  /** 魔君范围技爆发的中心点（供上层放特效） */
  aoeBursts: Array<{ x: number; y: number }>;
  /** 本帧新召唤的魔仆（已加入 enemies，上层需补模型与血条） */
  summons: EnemyState[];
  enrages: Array<{ id: string; x: number; y: number; tier: number; name: string }>;
  hits: Array<{ enemyId: string; damage: number }>;
  /** 状态伤害（灼烧）与自然回复等视觉提示用 */
  statusDamage: Array<{ enemyId: string; damage: number }>;
}

/** 推进一帧战斗：冷却、敌人追击与出手、玩家受击无敌帧、敌人状态（灼烧/冻结/破甲/眩晕） */
export function tickCombat(
  combat: CombatState,
  player: { x: number; y: number },
  character: Character,
  dt: number,
  rng: Rng,
): CombatTickResult {
  const result: CombatTickResult = { damageToPlayer: 0, hits: [], statusDamage: [], aoeBursts: [], summons: [], enrages: [] };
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

    // 状态计时
    e.armorBreak = Math.max(0, e.armorBreak - dt);
    e.stun = Math.max(0, e.stun - dt);
    e.freeze = Math.max(0, e.freeze - dt);
    if (e.burnDps > 0) {
      e.statusTimer = Math.max(0, e.statusTimer - dt);
      const burn = Math.max(1, Math.round(e.burnDps * dt));
      e.hp = Math.max(0, e.hp - burn);
      result.statusDamage.push({ enemyId: e.id, damage: burn });
      if (e.hp <= 0) {
        e.alive = false;
        e.status = null;
        e.burnDps = 0;
        combat.enemiesDefeated += 1;
        continue;
      }
      if (e.statusTimer <= 0) {
        e.burnDps = 0;
        if (e.status === 'burn') e.status = null;
      }
    }

    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const dist = Math.hypot(dx, dy);
    if (dist > e.aggroRange) continue;
    // 眩晕时不动也不出手
    if (e.stun > 0) {
      e.facing = Math.atan2(dx, dy);
      continue;
    }
    // 魔君：半血召唤魔仆 + 周期范围技
    if (e.boss) {
      const frac = e.hp / Math.max(1, e.maxHp);
      const tierNow = e.enrageTier ?? 0;
      if (frac <= BOSS_FRENZY_HP && tierNow < 2) {
        e.enrageTier = 2;
        e.speed *= BOSS_FRENZY_SPEED_MULT;
        e.name = `嗜血·${bossName(e.kind)}`;
        result.enrages.push({ id: e.id, x: e.x, y: e.y, tier: 2, name: e.name });
      } else if (frac <= BOSS_ENRAGE_HP && tierNow < 1) {
        e.enrageTier = 1;
        e.speed *= BOSS_ENRAGE_SPEED_MULT;
        e.name = `狂暴·${bossName(e.kind)}`;
        result.enrages.push({ id: e.id, x: e.x, y: e.y, tier: 1, name: e.name });
      }
      if (!e.summoned && e.hp <= e.maxHp / 2) {
        e.summoned = true;
        const minions = spawnEnemies(BOSS_SUMMON_KINDS, { x: e.x, y: e.y }, character.realmIndex, rng, {});
        for (const m of minions) {
          combat.enemies.push(m);
          result.summons.push(m);
        }
      }
      e.skillTimer = (e.skillTimer ?? BOSS_AOE_COOLDOWN) - dt;
      if (e.skillTimer <= 0) {
        e.skillTimer = bossTierAoeCooldown(e.enrageTier ?? 0);
        result.aoeBursts.push({ x: e.x, y: e.y });
        if (dist <= bossTierAoeRadius(e.enrageTier ?? 0) && combat.playerInvuln <= 0) {
          const raw = e.damage * BOSS_AOE_DAMAGE_MULT * bossTierDamageMult(e.enrageTier ?? 0) * (0.85 + rng.next() * 0.3);
          const mitigation = 1 - Math.min(0.5, character.attributes.physique * 0.004);
          const aoeDmg = Math.max(1, Math.round(raw * mitigation));
          combat.playerInvuln = 0.5;
          combat.damageTaken += aoeDmg;
          result.damageToPlayer += aoeDmg;
          result.hits.push({ enemyId: e.id, damage: aoeDmg });
        }
      }
    }
    const slow = e.freeze > 0 ? 0.4 : 1;
    if (dist > e.attackRange) {
      const step = Math.min(dist - e.attackRange, e.speed * slow * dt);
      e.x += (dx / dist) * step;
      e.y += (dy / dist) * step;
      e.facing = Math.atan2(dx, dy);
      e.attackTimer = Math.max(0, e.attackTimer - dt);
    } else {
      e.facing = Math.atan2(dx, dy);
      e.attackTimer -= dt * slow;
      if (e.attackTimer <= 0 && combat.playerInvuln <= 0) {
        e.attackTimer = e.attackCooldown;
        const raw = e.damage * bossTierDamageMult(e.enrageTier ?? 0) * (0.85 + rng.next() * 0.3);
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
  hits: Array<{ enemyId: string; damage: number; killed: boolean; relation?: string; reaction?: { name: string; damage: number } }>;
  heal?: number;
  /** 本次施放触发的五行连携 */
  combo?: ComboDef;
  /** 本次施放后剑意值 */
  swordIntent?: number;
  /** 本次施放附加的状态 */
  statuses?: Array<{ enemyId: string; status: SpellStatus }>;
}

/** 单敌伤害结算：五行相克倍率、破甲增伤、元素光环反应（异种元素追加爆裂/连锁） */
export interface EnemyHitResult {
  damage: number;
  killed: boolean;
  relation?: string;
  reaction?: { name: string; damage: number };
}

export function damageEnemy(
  combat: CombatState,
  e: EnemyState,
  raw: number,
  rng: Rng,
  opts?: { element?: Element; skipElement?: boolean },
): EnemyHitResult {
  let rawDmg = raw;
  let relation: string | undefined;
  if (opts?.element && !opts.skipElement) {
    const mult = elementBeats(opts.element, e.element);
    rawDmg = raw * mult;
    relation = mult > 1 ? '克制' : mult < 1 ? '被克' : undefined;
  }
  // 破甲：敌人受伤 +25%
  if (e.armorBreak > 0) rawDmg *= 1.25;
  const dmg = Math.max(1, Math.round(rawDmg * (0.9 + rng.next() * 0.2)));
  e.hp = Math.max(0, e.hp - dmg);
  e.hitFlash = 0.18;
  let killed = e.hp <= 0;
  let reaction: { name: string; damage: number } | undefined;
  let total = dmg;
  // 五行反应：敌人存活时，异种元素命中在残留光环上爆发追加伤害，反应后光环转为本次元素
  if (!killed && opts?.element && !opts.skipElement) {
    const rx = resolveAura(e, opts.element, combat.elapsed);
    if (rx) {
      const extra = Math.max(1, Math.round(dmg * rx.mult));
      e.hp = Math.max(0, e.hp - extra);
      reaction = { name: rx.name, damage: extra };
      total += extra;
      killed = e.hp <= 0;
    }
  }
  if (killed) {
    e.alive = false;
    combat.enemiesDefeated += 1;
  }
  return { damage: total, killed, relation, reaction };
}

function dealDamage(
  combat: CombatState,
  enemies: EnemyState[],
  raw: number,
  rng: Rng,
  opts?: { element?: Element; skipElement?: boolean },
): { totalDamage: number; hits: Array<{ enemyId: string } & EnemyHitResult> } {
  const hits: Array<{ enemyId: string } & EnemyHitResult> = [];
  let totalDamage = 0;
  for (const e of enemies) {
    const res = damageEnemy(combat, e, raw, rng, opts);
    totalDamage += res.damage;
    hits.push({ enemyId: e.id, ...res });
  }
  return { totalDamage, hits };
}

/** 对敌人施加术法状态 */
function applyStatus(enemies: EnemyState[], status: NonNullable<SpellStatus>, baseDamage: number): void {
  for (const e of enemies) {
    if (!e.alive) continue;
    e.status = status;
    if (status === 'burn') {
      e.burnDps = Math.max(1, Math.round(baseDamage * 0.22));
      e.statusTimer = 6;
    } else if (status === 'freeze') {
      e.freeze = 2;
      e.statusTimer = 2;
    } else if (status === 'armorBreak') {
      e.armorBreak = 6;
      e.statusTimer = 6;
    } else if (status === 'stun') {
      e.stun = 1.2;
      e.statusTimer = 1.2;
    }
  }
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
  addSwordIntent(combat.sword, 10);
  return { ok: true, totalDamage, hits, swordIntent: combat.sword.intent };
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
  if (skill.sword) {
    const check = canUseSwordTech(combat.sword, skill.sword, character);
    if (!check.ok) return { ok: false, reason: check.reason, skill, totalDamage: 0, hits: [] };
  }

  if (skillId === 'heal') {
    const before = character.hp;
    character.hp = Math.min(character.maxHp, character.hp + (skill.heal ?? 0));
    character.mp = Math.max(0, character.mp - skill.mpCost);
    combat.cooldowns[skillId] = skill.cooldown;
    combat.skillCasts += 1;
    return { ok: true, skill, totalDamage: 0, hits: [], heal: character.hp - before };
  }

  const center = skill.selfCentered ? playerPos : aim;
  const targets = combat.enemies.filter(
    (e) => e.alive && Math.hypot(e.x - center.x, e.y - center.y) <= skill.range,
  );
  if (targets.length === 0) {
    return { ok: false, reason: '范围内没有敌人', skill, totalDamage: 0, hits: [] };
  }

  character.mp = Math.max(0, character.mp - skill.mpCost);
  combat.cooldowns[skillId] = skill.cooldown;
  combat.skillCasts += 1;

  // 剑意技消耗全部剑意并造成额外倍率（剑意越满伤害越高）
  let raw = skill.damage + Math.max(0, Math.round(bonus));
  let intentGain = skill.sword?.swordGain ?? 0;
  if (skillId === 'swordIntent') {
    raw = Math.round(raw * (1 + (combat.sword.intent / SWORD_INTENT_MAX) * 0.6));
    combat.sword.intent = 0;
  }
  // 术法：五行相克加成 + 状态效果 + 连携
  let element: Element | undefined = skill.element;
  let combo: ComboDef | null = null;
  if ((skillId === 'spell' || skillId === 'custom1' || skillId === 'custom2') && skill.element) {
    combo = recordElementCast(combat.elementCasts, skill.element, combat.elapsed);
    combat.lastCombo = combo;
    if (combo) raw = Math.round(raw * combo.multiplier);
  }

  const { totalDamage: initialDamage, hits } = dealDamage(combat, targets, raw, rng, { element });
  let totalDamage = initialDamage;
  if (intentGain > 0) addSwordIntent(combat.sword, intentGain);

  const statuses: Array<{ enemyId: string; status: SpellStatus }> = [];
  let heal = 0;
  if ((skillId === 'spell' || skillId === 'custom1' || skillId === 'custom2') && skill.element) {
    const spell: SpellDef = ELEMENT_SPELLS[skill.element];
    if (spell.effect !== 'leech') {
      applyStatus(targets, spell.effect, totalDamage / Math.max(1, targets.length));
      for (const t of targets) statuses.push({ enemyId: t.id, status: spell.effect });
    } else {
      heal = Math.round(totalDamage * 0.3);
      character.hp = Math.min(character.maxHp, character.hp + heal);
    }
    if (combo) {
      if (combo.bonus === 'heal') {
        const extra = Math.round(totalDamage * 0.15);
        heal += extra;
        character.hp = Math.min(character.maxHp, character.hp + extra);
      } else if (combo.bonus === 'explode') {
        // 爆裂：对命中敌人追加一次真实伤害
        const extra = Math.round(totalDamage * 0.25);
        const applied = dealDamage(combat, targets.filter((t) => t.alive), extra, rng);
        for (const h of applied.hits) {
          const orig = hits.find((x) => x.enemyId === h.enemyId);
          if (orig) {
            orig.damage += h.damage;
            orig.killed = orig.killed || h.killed;
          } else {
            hits.push(h);
          }
        }
        totalDamage = hits.reduce((sum, h) => sum + h.damage, 0);
      } else if (combo.bonus === 'slowAll') {
        for (const e of combat.enemies) if (e.alive) e.freeze = Math.max(e.freeze, 2.5);
      } else if (combo.bonus === 'stunAll') {
        for (const e of combat.enemies) if (e.alive) e.stun = Math.max(e.stun, 1.2);
      }
    }
  }

  return {
    ok: true,
    skill,
    totalDamage,
    hits,
    heal: heal > 0 ? heal : undefined,
    combo: combo ?? undefined,
    swordIntent: combat.sword.intent,
    statuses,
  };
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

/** 按地标类型与境界决定可能出现的敌人组合（高境界出现鬼修、傀儡、魔将） */
export function enemyKindsForPoi(kind: string, rng: Rng, realmIndex = 0): EnemyKind[] {
  switch (kind) {
    case 'den':
      if (realmIndex >= 5 && rng.chance(0.2)) return [rng.pick(['wolf', 'serpent'] as EnemyKind[]), 'demonLord'];
      return rng.chance(0.35) ? [rng.pick(['wolf', 'serpent'] as EnemyKind[]), 'tiger'] : [rng.pick(['wolf', 'serpent'] as EnemyKind[])];
    case 'vein':
      if (realmIndex >= 2 && rng.chance(0.35)) return ['serpent', 'puppet'];
      return rng.chance(0.4) ? ['serpent', 'tiger'] : ['serpent'];
    case 'ruin':
      if (realmIndex >= 1 && rng.chance(0.4)) {
        return rng.chance(0.5) ? ['ghost', 'rogue'] : ['puppet', 'bandit'];
      }
      return rng.chance(0.5) ? ['bandit', 'rogue'] : ['rogue'];
    case 'secret':
      if (realmIndex >= 4 && rng.chance(0.25)) return ['demonLord'];
      if (realmIndex >= 2 && rng.chance(0.5)) {
        return rng.chance(0.5) ? ['ghost', 'demonCultivator'] : ['puppet', 'demonCultivator'];
      }
      return rng.chance(0.5) ? ['demonCultivator', 'rogue'] : ['demonCultivator'];
    default:
      return ['bandit'];
  }
}
