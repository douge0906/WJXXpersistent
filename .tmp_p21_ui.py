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

# app.ts：狂暴事件浮字 + 讨伐奖励加成
p, crlf, t = load('src/app.ts')
t = rep(t, """      for (const aoe of tick.aoeBursts) {
        worldRender?.spawnFx('fire', aoe.x, aoe.y);
        spawnFloatText('魔君范围技！', aoe.x, r.getGroundHeight(aoe.x, aoe.y) + 2.6, aoe.y, 'float-info');
      }""",
"""      for (const aoe of tick.aoeBursts) {
        worldRender?.spawnFx('fire', aoe.x, aoe.y);
        spawnFloatText('魔君范围技！', aoe.x, r.getGroundHeight(aoe.x, aoe.y) + 2.6, aoe.y, 'float-info');
      }
      for (const en of tick.enrages) {
        worldRender?.spawnFx('fire', en.x, en.y);
        spawnFloatText(en.tier >= 2 ? '魔君嗜血！' : '魔君狂暴！', en.x, r.getGroundHeight(en.x, en.y) + 3.2, en.y, 'float-info');
      }""", 'app enrage fx')
t = rep(t, "        const br = bossReward(state);",
"""        const wasEnraged = combat.enemies.some((e) => e.boss && (e.enrageTier ?? 0) >= 1);
        const br = bossReward(state, wasEnraged);""", 'app boss reward enraged')
t = rep(t, "'魔君讨伐：妖丹 ×2、破境丹 ×1');",
"""'魔君讨伐：妖丹 ×2、破境丹 ×1');
        if (wasEnraged) lines.push('魔君讨伐（狂暴加成 ×1.5）：灵石与修为酬谢翻倍');""", 'app enrage line')
save(p, crlf, t)

# hud.ts：狂暴血条样式类
p, crlf, t = load('src/ui/hud.ts')
t = rep(t, """    if (bossEnemy) {
      bossBarEl.style.display = '';""",
"""    if (bossEnemy) {
      bossBarEl.style.display = '';
      bossBarEl.classList.toggle('enraged', (bossEnemy.enrageTier ?? 0) >= 1);""", 'hud enraged on')
t = rep(t, """    } else {
      bossBarEl.style.display = 'none';
    }""",
"""    } else {
      bossBarEl.style.display = 'none';
      bossBarEl.classList.remove('enraged');
    }""", 'hud enraged off')
save(p, crlf, t)

# styles.css
p = pathlib.Path('src/ui/styles.css')
raw = p.read_bytes().decode('utf-8')
crlf = '\r\n' in raw
t = raw.replace('\r\n', '\n')
t += """
/* 阶段 21：魔君狂暴血条 */
.boss-bar.enraged .boss-bar-fill { background: linear-gradient(180deg, #ff9a5c, #c22e12); animation: bossPulse 0.8s ease-in-out infinite alternate; }
@keyframes bossPulse { from { filter: brightness(1); } to { filter: brightness(1.45); } }
"""
save(p, crlf, t)

# simulate.ts
p, crlf, t = load('src/sim/simulate.ts')
si = t.index('export interface SimCombatResult')
ri = t.index('  bossKills: number;', si) + len('  bossKills: number;')
t = t[:ri] + '\n  bossEnrages: number;' + t[ri:]
t = rep(t, "bossKills: bossSpawned ? 1 : 0 };", "bossKills: bossSpawned ? 1 : 0, bossEnrages };", 'sim ret won', 99)
t = rep(t, "bossKills: 0 };", "bossKills: 0, bossEnrages };", 'sim ret lost')
t = rep(t, "    bossKills: won && bossSpawned ? 1 : 0,", "    bossKills: won && bossSpawned ? 1 : 0,\n    bossEnrages,", 'sim ret final')
t = rep(t, "  bossKills: number;", "  bossKills: number;\n  bossEnrages: number;", 'sim types', 99)
t = rep(t, "bossKills: 0,", "bossKills: 0, bossEnrages: 0,", 'sim totals init', 99)
t = rep(t, "    totals.bossKills += l.bossKills;", "    totals.bossKills += l.bossKills;\n    totals.bossEnrages += l.bossEnrages;", 'sim totals agg')
t = rep(t, "l.bossKills,", "l.bossKills, l.bossEnrages,", 'sim hash', 99)
t = rep(t, "customCreated, bossKills, devilBacklash,", "customCreated, bossKills, bossEnrages, devilBacklash,", 'sim life literal')
t = rep(t, "let bossKills = 0;", "let bossKills = 0;\n  let bossEnrages = 0;", 'sim declare')
t = rep(t, "bossKills += res.bossKills;", "bossKills += res.bossKills;\n        bossEnrages += res.bossEnrages;", 'sim accumulate')
# simulateCombat 内部累计：声明放在 beastSkills 声明后、tick 累加在 tickCombat 调用后
t = rep(t, "let beastSkills = 0;", "let beastSkills = 0;\n  let bossEnrages = 0;", 'simCombat declare')
t = rep(t, "const tick = tickCombat(combat, state.position, c, dt, rng);",
           "const tick = tickCombat(combat, state.position, c, dt, rng);\n    bossEnrages += tick.enrages.length;", 'simCombat accumulate')
save(p, crlf, t)

# CLI
p, crlf, t = load('scripts/simulate.mjs')
t = rep(t, "魔君讨伐 ${s.totals.bossKills}", "魔君讨伐 ${s.totals.bossKills}（狂暴 ${s.totals.bossEnrages}）", 'cli')
save(p, crlf, t)
print('MISSES:', misses)
