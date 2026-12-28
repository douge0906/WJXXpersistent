// 万劫问仙 · 回合制战斗内核（纯函数，确定性 RNG）
import { ENEMY_BY_ID, TECHNIQUE_BY_ID, PILL_BY_ID, type EnemyTemplate } from '../content/items';
import { getRealm } from './constants';
import { attackBonusOf, defenseBonusOf, effectiveAttributes, ownedBeast } from './items';
import { aggregateTalentEffects } from './talents';
import { nextRandom, rollD100, type RngState } from './rng';
import type { Character, CombatState, Combatant, GameState } from './types';

/** 命中基础值：D100 <= 85 + (攻速-守速)*2，限制 50–98 */
export const COMBAT_HIT_BASE = 85;
export const COMBAT_HIT_MIN = 50;
export const COMBAT_HIT_MAX = 98;
/** 暴击：D100 <= 10，伤害 ×1.5 */
export const COMBAT_CRIT_CHANCE = 10;
export const COMBAT_CRIT_MULT = 1.5;
/** 游历遭遇战：地格危险 >= 2 且未触发事件时，12% 概率遭遇 */
export const WANDER_ENCOUNTER_CHANCE = 0.12;
export const WANDER_ENCOUNTER_MIN_DANGER = 2;

export type CombatActionType = 'attack' | 'defend' | 'technique' | 'pill' | 'flee';

export interface CombatAction {
  type: CombatActionType;
  techniqueId?: string;
  pillId?: string;
}

export interface CombatStepResult {
  cs: CombatState;
  rng: RngState;
  outcome: 'ongoing' | 'won' | 'lost' | 'fled';
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/** 玩家战斗属性 */
export function buildPlayerCombatant(state: GameState): Combatant {
  const c = state.character;
  const attrs = effectiveAttributes(c);
  const maxMana = 3 + Math.floor(c.realmId / 2);
  const te = aggregateTalentEffects(c.talents);
  return {
    name: c.name,
    hp: Math.max(1, Math.min(c.hp, c.maxHp)),
    maxHp: Math.max(1, c.maxHp),
    attack: Math.round((10 + Math.floor(attrs.physique / 10) + c.realmId * 6 + attackBonusOf(c)) * te.attackMult),
    defense: 5 + Math.floor(attrs.physique / 15) + c.realmId * 3 + defenseBonusOf(c),
    speed: 10 + Math.floor(attrs.luck / 15),
    mana: maxMana,
    maxMana,
    techniques: [...c.techniques],
    treasures: [...c.treasures],
    isPlayer: true,
  };
}

/** 敌人战斗属性（按玩家境界 + 偏移生成） */
export function buildEnemyCombatant(templateId: string, playerRealm: number, realmOffset = 0, attackScaleOverride?: number): Combatant {
  const tpl: EnemyTemplate = ENEMY_BY_ID[templateId] ?? ENEMY_BY_ID['enemy_wolf'];
  const realm = clamp(playerRealm + realmOffset, 0, 9);
  const attackScale = attackScaleOverride ?? tpl.attackScale;
  const hp = Math.round((55 + realm * 30) * tpl.hpScale);
  const maxMana = 2 + Math.floor(realm / 2);
  const techniques: string[] = [];
  if (tpl.kind === 'rogue') techniques.push('tech_sword_qi');
  if (tpl.kind === 'cultivator') {
    techniques.push('tech_sword_qi');
    if (realm >= 1) techniques.push('tech_flame_palm');
    if (realm >= 2) techniques.push('tech_thunder_script');
  }
  if (tpl.kind === 'beast' && realm >= 2) techniques.push('tech_flame_palm');
  return {
    name: tpl.name,
    hp,
    maxHp: hp,
    attack: Math.round((9 + realm * 6) * attackScale),
    defense: Math.round((3 + realm * 2) * (0.9 + tpl.hpScale * 0.1)),
    speed: 8 + realm,
    mana: maxMana,
    maxMana,
    techniques,
    treasures: [],
    isPlayer: false,
  };
}

/** 创建一场战斗的初始状态（不改 GameState） */
export function createCombatState(
  state: GameState,
  enemyTemplateId: string,
  opts: { realmOffset?: number; attackScale?: number; source: CombatState['source']; enemyKind?: CombatState['enemyKind'] } ,
): CombatState {
  const player = buildPlayerCombatant(state);
  const enemy = buildEnemyCombatant(enemyTemplateId, state.character.realmId, opts.realmOffset ?? 0, opts.attackScale);
  const tpl = ENEMY_BY_ID[enemyTemplateId] ?? ENEMY_BY_ID['enemy_wolf'];
  return {
    player,
    enemy,
    turn: 1,
    log: [`遭遇${enemy.name}（${getRealm(clamp(state.character.realmId + (opts.realmOffset ?? 0), 0, 9)).name}境），战斗开始。`],
    finished: false,
    playerWon: false,
    defending: false,
    shield: 0,
    enemyShield: 0,
    beastShieldUsed: false,
    enemyKind: opts.enemyKind ?? tpl.kind,
    source: opts.source,
    hpBefore: state.character.hp,
    enemyRealmOffset: opts.realmOffset ?? 0,
  };
}

function hitChance(attacker: Combatant, defender: Combatant): number {
  return clamp(COMBAT_HIT_BASE + (attacker.speed - defender.speed) * 2, COMBAT_HIT_MIN, COMBAT_HIT_MAX);
}

function rollAttackDamage(rng: RngState, attacker: Combatant, defender: Combatant, multiplier: number): { dmg: number; crit: boolean; hit: boolean; next: RngState } {
  const hitRoll = rollD100(rng);
  let next = hitRoll.next;
  if (hitRoll.value > hitChance(attacker, defender)) {
    return { dmg: 0, crit: false, hit: false, next };
  }
  const critRoll = rollD100(next);
  next = critRoll.next;
  const crit = critRoll.value <= COMBAT_CRIT_CHANCE;
  const variance = nextRandom(next);
  next = variance.next;
  const factor = 0.85 + variance.value * 0.3;
  const raw = attacker.attack * multiplier * (crit ? COMBAT_CRIT_MULT : 1) - defender.defense * 0.5;
  const dmg = Math.max(1, Math.round(raw * factor));
  return { dmg, crit, hit: true, next };
}

/** 对目标造成伤害（含护盾、防御减伤） */
function dealDamageToEnemy(cs: CombatState, dmg: number): number {
  let left = dmg;
  if ((cs.enemyShield ?? 0) > 0) {
    const absorbed = Math.min(cs.enemyShield ?? 0, left);
    cs.enemyShield = (cs.enemyShield ?? 0) - absorbed;
    left -= absorbed;
  }
  cs.enemy.hp = Math.max(0, cs.enemy.hp - left);
  return left;
}

/** 对玩家造成伤害（含护盾、防御姿态、灵兽护主） */
function dealDamageToPlayer(cs: CombatState, dmg: number, beastGuard: boolean): number {
  let left = dmg;
  if (cs.defending) left = Math.max(1, Math.round(left * 0.5));
  if ((cs.shield ?? 0) > 0) {
    const absorbed = Math.min(cs.shield ?? 0, left);
    cs.shield = (cs.shield ?? 0) - absorbed;
    left -= absorbed;
  }
  cs.player.hp = Math.max(0, cs.player.hp - left);
  if (cs.player.hp <= 0 && beastGuard && !cs.beastShieldUsed) {
    cs.beastShieldUsed = true;
    cs.player.hp = 1;
    cs.log.push('灵兽护主，替你挡下了致命一击！');
  }
  return left;
}

function playerAttack(cs: CombatState, rng: RngState, multiplier: number, label: string): { rng: RngState; enemyDead: boolean } {
  const r = rollAttackDamage(rng, cs.player, cs.enemy, multiplier);
  if (!r.hit) {
    cs.log.push(`${label}落空，被${cs.enemy.name}闪开了。`);
  } else {
    const actual = dealDamageToEnemy(cs, r.dmg);
    const absorbed = r.dmg - actual;
    const shieldText = absorbed > 0 ? `（护盾抵消 ${absorbed}）` : '';
    cs.log.push(`${label}命中${cs.enemy.name}，造成 ${actual} 点伤害${r.crit ? '（暴击！）' : ''}${shieldText}。`);
  }
  return { rng: r.next, enemyDead: cs.enemy.hp <= 0 };
}

function enemyTurn(cs: CombatState, rng: RngState, beastGuard: boolean): { rng: RngState; playerDead: boolean } {
  let next = rng;
  // 每 4 回合 20% 概率防御
  if (cs.turn % 4 === 0) {
    const d = nextRandom(next);
    next = d.next;
    if (d.value < 0.2) {
      const shield = Math.max(4, Math.round(cs.enemy.defense * 1.5));
      cs.enemyShield = (cs.enemyShield ?? 0) + shield;
      cs.log.push(`${cs.enemy.name}凝神戒备，获得 ${shield} 点护盾。`);
      return { rng: next, playerDead: false };
    }
  }
  // 灵力足够时 40% 概率用法诀
  const usable = cs.enemy.techniques
    .map((id) => TECHNIQUE_BY_ID[id])
    .filter((t) => t && t.combatEffect && cs.enemy.mana >= t.combatEffect.manaCost && (t.combatEffect.damageMultiplier ?? 0) > 0);
  if (usable.length > 0) {
    const d = nextRandom(next);
    next = d.next;
    if (d.value < 0.4) {
      const pick = nextRandom(next);
      next = pick.next;
      const tech = usable[Math.floor(pick.value * usable.length)];
      const eff = tech.combatEffect!;
      cs.enemy.mana -= eff.manaCost;
      const r = rollAttackDamage(next, cs.enemy, cs.player, eff.damageMultiplier ?? 1);
      next = r.next;
      if (!r.hit) {
        cs.log.push(`${cs.enemy.name}施展【${tech.name}】，却被你避开。`);
      } else {
        const actual = dealDamageToPlayer(cs, r.dmg, beastGuard);
        cs.log.push(`${cs.enemy.name}施展【${tech.name}】，命中你，造成 ${actual} 点伤害${r.crit ? '（暴击！）' : ''}。`);
      }
      return { rng: next, playerDead: cs.player.hp <= 0 };
    }
  }
  // 普攻
  const r = rollAttackDamage(next, cs.enemy, cs.player, 1);
  next = r.next;
  if (!r.hit) {
    cs.log.push(`${cs.enemy.name}攻来，你侧身避开。`);
  } else {
    const actual = dealDamageToPlayer(cs, r.dmg, beastGuard);
    cs.log.push(`${cs.enemy.name}攻击命中，你受到 ${actual} 点伤害${r.crit ? '（暴击！）' : ''}${cs.defending ? '（防御减半）' : ''}。`);
  }
  return { rng: next, playerDead: cs.player.hp <= 0 };
}

/**
 * 执行玩家的一次战斗行动并推进敌方回合。
 * 注意：会直接修改传入的 cs 与 char.pills（调用方应先克隆）。
 */
export function stepCombat(cs: CombatState, action: CombatAction, char: Character, rng: RngState): CombatStepResult {
  let next = rng;
  const beastGuard = Boolean(ownedBeast(char)?.shieldOnce);
  cs.defending = false;

  if (action.type === 'flee') {
    const attrs = effectiveAttributes(char);
    const chance = clamp(0.45 + (attrs.luck - 50) * 0.004, 0.25, 0.85);
    const d = nextRandom(next);
    next = d.next;
    if (d.value < chance) {
      cs.log.push('你寻得空隙，脱身而去。');
      return { cs, rng: next, outcome: 'fled' };
    }
    cs.log.push('你试图脱身，却被对方缠住！');
  } else if (action.type === 'defend') {
    cs.defending = true;
    cs.player.mana = Math.min(cs.player.maxMana, cs.player.mana + 1);
    cs.log.push('你凝神防御，本回合受伤减半，灵力 +1。');
  } else if (action.type === 'pill') {
    const def = action.pillId ? PILL_BY_ID[action.pillId] : undefined;
    const count = action.pillId ? char.pills[action.pillId] ?? 0 : 0;
    if (!def || def.use === 'daily' || count <= 0) {
      cs.log.push('没有可用的丹药。');
      return { cs, rng: next, outcome: 'ongoing' };
    }
    char.pills[action.pillId!] = count - 1;
    if (char.pills[action.pillId!] <= 0) delete char.pills[action.pillId!];
    const eff = def.combatEffect ?? {};
    if (eff.heal) {
      const healed = Math.min(eff.heal, cs.player.maxHp - cs.player.hp);
      cs.player.hp += healed;
      cs.log.push(`你服下【${def.name}】，回复 ${healed} 点气血。`);
    }
    if (eff.mana) {
      const gain = Math.min(eff.mana, cs.player.maxMana - cs.player.mana);
      cs.player.mana += gain;
      cs.log.push(`你服下【${def.name}】，回复 ${gain} 点灵力。`);
    }
  } else if (action.type === 'technique') {
    const tech = action.techniqueId ? TECHNIQUE_BY_ID[action.techniqueId] : undefined;
    const eff = tech?.combatEffect;
    if (!tech || !eff || !cs.player.techniques.includes(tech.id) || cs.player.mana < eff.manaCost) {
      cs.log.push('灵力不足或未习得该法诀。');
      return { cs, rng: next, outcome: 'ongoing' };
    }
    cs.player.mana -= eff.manaCost;
    if (eff.shield) {
      cs.shield = (cs.shield ?? 0) + eff.shield;
      cs.log.push(`你施展【${tech.name}】，获得 ${eff.shield} 点护盾。`);
    }
    if (eff.heal) {
      const healed = Math.min(eff.heal, cs.player.maxHp - cs.player.hp);
      cs.player.hp += healed;
      cs.log.push(`你施展【${tech.name}】，回复 ${healed} 点气血。`);
    }
    if (eff.damageMultiplier) {
      const r = playerAttack(cs, next, eff.damageMultiplier, `你施展【${tech.name}】，`);
      next = r.rng;
      if (r.enemyDead) {
        cs.log.push(`${cs.enemy.name}倒下了。`);
        return { cs, rng: next, outcome: 'won' };
      }
    }
  } else {
    // attack
    const r = playerAttack(cs, next, 1, '你挥出一击，');
    next = r.rng;
    if (r.enemyDead) {
      cs.log.push(`${cs.enemy.name}倒下了。`);
      return { cs, rng: next, outcome: 'won' };
    }
  }

  // 敌方回合
  const e = enemyTurn(cs, next, beastGuard);
  next = e.rng;
  cs.defending = false;
  if (e.playerDead) {
    cs.log.push('你眼前一黑，倒了下去。');
    return { cs, rng: next, outcome: 'lost' };
  }
  cs.turn += 1;
  return { cs, rng: next, outcome: 'ongoing' };
}

/** 战斗胜利奖励（不含事件效果） */
export function combatVictoryReward(state: GameState, cs: CombatState): { cultivation: number; stones: number } {
  const need = getRealm(state.character.realmId).cultivationNeeded;
  const cultivation = Math.max(1, Math.round(need * 0.03));
  const enemyRealm = clamp(state.character.realmId + (cs.enemyRealmOffset ?? 0), 0, 9);
  const stones = 10 + enemyRealm * 8;
  return { cultivation, stones };
}

/** 战斗失败惩罚（不含事件效果） */
export function combatDefeatPenalty(state: GameState, cs: CombatState): { cultivationLoss: number; stonesLoss: number; lethal: boolean } {
  const c = state.character;
  const need = getRealm(c.realmId).cultivationNeeded;
  const cultivationLoss = Math.min(c.cultivation, Math.round(need * 0.05));
  const stonesLoss = Math.floor(c.spiritStones * 0.2);
  const hpBefore = cs.hpBefore ?? c.hp;
  const lethal = (cs.enemyRealmOffset ?? 0) >= 2 && hpBefore < c.maxHp * 0.25;
  return { cultivationLoss, stonesLoss, lethal };
}
