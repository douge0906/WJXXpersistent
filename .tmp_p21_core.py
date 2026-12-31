import pathlib

def load(rel):
    p = pathlib.Path(rel)
    raw = p.read_bytes().decode('utf-8')
    return p, ('\r\n' in raw), raw.replace('\r\n', '\n')

def save(p, crlf, t):
    p.write_bytes((t.replace('\n', '\r\n') if crlf else t).encode('utf-8'))

misses = []
def rep(t, old, new, label, count=1):
    if old not in t:
        misses.append(label)
        return t
    return t.replace(old, new, count)

# boss.ts
p, crlf, t = load('src/core/boss.ts')
t = rep(t, "export const BOSS_SUMMON_KINDS: EnemyKind[] = ['ghost', 'puppet'];",
"""export const BOSS_SUMMON_KINDS: EnemyKind[] = ['ghost', 'puppet'];
export const BOSS_ENRAGE_HP = 0.3;
export const BOSS_FRENZY_HP = 0.1;
export const BOSS_ENRAGE_DAMAGE_MULT = 1.5;
export const BOSS_FRENZY_DAMAGE_MULT = 1.8;
export const BOSS_ENRAGE_SPEED_MULT = 1.4;
export const BOSS_FRENZY_SPEED_MULT = 1.3;
export const BOSS_AOE_COOLDOWN_ENRAGED = 4;
export const BOSS_AOE_COOLDOWN_FRENZY = 3;
export const BOSS_AOE_RADIUS_ENRAGED = 4.5;
export const BOSS_AOE_RADIUS_FRENZY = 5;
export const BOSS_ENRAGE_REWARD_MULT = 1.5;""", 'boss consts')
t = rep(t, """export function bossReward(state: GameState): BossReward {
  const r = state.character.realmIndex;
  return { stones: 60 + r * 10, cultivation: 25 + r * 5 };
}""",
"""export function bossReward(state: GameState, enraged = false): BossReward {
  const r = state.character.realmIndex;
  const mult = enraged ? BOSS_ENRAGE_REWARD_MULT : 1;
  return { stones: Math.round((60 + r * 10) * mult), cultivation: Math.round((25 + r * 5) * mult) };
}

/** 狂暴阶段（0 常态 / 1 狂暴 / 2 嗜血）对应的伤害倍率 */
export function bossTierDamageMult(tier: number): number {
  return tier >= 2 ? BOSS_FRENZY_DAMAGE_MULT : tier >= 1 ? BOSS_ENRAGE_DAMAGE_MULT : 1;
}

export function bossTierAoeCooldown(tier: number): number {
  return tier >= 2 ? BOSS_AOE_COOLDOWN_FRENZY : tier >= 1 ? BOSS_AOE_COOLDOWN_ENRAGED : BOSS_AOE_COOLDOWN;
}

export function bossTierAoeRadius(tier: number): number {
  return tier >= 2 ? BOSS_AOE_RADIUS_FRENZY : tier >= 1 ? BOSS_AOE_RADIUS_ENRAGED : BOSS_AOE_RADIUS;
}""", 'boss reward+helpers')
save(p, crlf, t)

# combat.ts
p, crlf, t = load('src/core/combat.ts')
t = rep(t, "  bossName,\n} from './boss';",
"""  bossName,
  BOSS_ENRAGE_HP,
  BOSS_FRENZY_HP,
  BOSS_ENRAGE_SPEED_MULT,
  BOSS_FRENZY_SPEED_MULT,
  bossTierDamageMult,
  bossTierAoeCooldown,
  bossTierAoeRadius,
} from './boss';""", 'combat import')
# EnemyState.enrageTier（按索引插在 EnemyState 的 boss 字段后）
ei = t.find('export interface EnemyState')
bi = t.find('  boss?: boolean;', ei)
if bi < 0:
    misses.append('enrageTier field')
else:
    line_end = t.index('\n', bi)
    t = t[:line_end + 1] + '  enrageTier?: number;\n' + t[line_end + 1:]
# CombatTickResult.enrages 字段
ci = t.find('export interface CombatTickResult')
si = t.find('  summons:', ci)
if si < 0:
    misses.append('enrages field')
else:
    line_end = t.index('\n', si)
    t = t[:line_end + 1] + '  enrages: Array<{ id: string; x: number; y: number; tier: number; name: string }>;\n' + t[line_end + 1:]
t = rep(t, "{ damageToPlayer: 0, hits: [], statusDamage: [], aoeBursts: [], summons: [] }",
           "{ damageToPlayer: 0, hits: [], statusDamage: [], aoeBursts: [], summons: [], enrages: [] }", 'result init')
# 狂暴判定（插在半血召唤前）
t = rep(t, "      if (!e.summoned && e.hp <= e.maxHp / 2) {",
"""      const frac = e.hp / Math.max(1, e.maxHp);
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
      if (!e.summoned && e.hp <= e.maxHp / 2) {""", 'enrage block')
t = rep(t, "        e.skillTimer = BOSS_AOE_COOLDOWN;",
           "        e.skillTimer = bossTierAoeCooldown(e.enrageTier ?? 0);", 'aoe cd tier')
t = rep(t, "        if (dist <= BOSS_AOE_RADIUS && combat.playerInvuln <= 0) {",
           "        if (dist <= bossTierAoeRadius(e.enrageTier ?? 0) && combat.playerInvuln <= 0) {", 'aoe radius tier')
t = rep(t, "          const raw = e.damage * BOSS_AOE_DAMAGE_MULT * (0.85 + rng.next() * 0.3);",
           "          const raw = e.damage * BOSS_AOE_DAMAGE_MULT * bossTierDamageMult(e.enrageTier ?? 0) * (0.85 + rng.next() * 0.3);", 'aoe dmg tier')
t = rep(t, "        const raw = e.damage * (0.85 + rng.next() * 0.3);",
           "        const raw = e.damage * bossTierDamageMult(e.enrageTier ?? 0) * (0.85 + rng.next() * 0.3);", 'melee dmg tier')
save(p, crlf, t)
print('MISSES:', misses)
