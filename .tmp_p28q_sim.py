# -*- coding: utf-8 -*-
import pathlib, sys
ROOT = pathlib.Path(r'D:\workdsh\wanjie-wenxian')
MISSES = []

def patch(rel, pairs):
    p = ROOT / rel
    with open(p, encoding='utf-8', newline='') as f:
        text = f.read()
    orig = text
    for old, new in pairs:
        if old not in text:
            MISSES.append(f'{rel}: {old[:60]!r}')
            continue
        text = text.replace(old, new, 1)
    if text != orig:
        with open(p, 'w', encoding='utf-8', newline='') as f:
            f.write(text)
        print('patched:', rel)

sim_pairs = [
    ("} from '../core/golden';",
     "} from '../core/golden';\nimport { relieveDemon, seclude } from '../core/cultivation';"),
    ("  /** 金手指主动使用/领奖次数 */\n  goldenUses: number;",
     "  /** 金手指主动使用/领奖次数 */\n  goldenUses: number;\n  /** 闭关修炼次数 */\n  seclusions: number;\n  /** 走火入魔次数 */\n  devilBacklash: number;"),
    ("    goldenUses: number;\n    losses: number;",
     "    goldenUses: number;\n    seclusions: number;\n    devilBacklash: number;\n    losses: number;"),
    ("    goldenUses: 0,\n    losses: 0,",
     "    goldenUses: 0,\n    seclusions: 0,\n    devilBacklash: 0,\n    losses: 0,"),
    ("    totals.goldenUses += l.goldenUses;",
     "    totals.goldenUses += l.goldenUses;\n    totals.seclusions += l.seclusions;\n    totals.devilBacklash += l.devilBacklash;"),
    ("l.goldenUses, l.legacy,",
     "l.goldenUses, l.seclusions, l.devilBacklash, l.legacy,"),
    ("function tryGolden(state: GameState): number {",
     """function trySeclusion(state: GameState, rng: Rng, step: number): { seclusions: number; backlash: number } {
  if (step % 12 !== 0) return { seclusions: 0, backlash: 0 };
  const roll = rng.next();
  const tier = roll < 0.3 ? 'sit' : roll < 0.6 ? 'short' : roll < 0.9 ? 'long' : 'deep';
  const res = seclude(state, tier);
  return { seclusions: 1, backlash: res.backlash ? 1 : 0 };
}

function tryGolden(state: GameState): number {"""),
    ("    let goldenUses = 0;",
     "    let goldenUses = 0;\n    let seclusions = 0;\n    let devilBacklash = 0;"),
    ("""        const gr = gatherAtPoi(st, poi, lifeRng);
        if (gr && gr.items.length > 0) {""",
     """        const gr = gatherAtPoi(st, poi, lifeRng);
        if (gr && gr.items.length > 0) relieveDemon(st, 1);
        if (gr && gr.items.length > 0) {"""),
    ("      goldenUses += tryGolden(st);",
     """      goldenUses += tryGolden(st);

      // 5g) 修炼闭关：每 12 步选一档闭关（快进岁月、涨修为、淬灵根体质、积心魔）
      {
        const sc = trySeclusion(st, lifeRng, step);
        seclusions += sc.seclusions;
        devilBacklash += sc.backlash;
      }"""),
    ("      goldenUses,\n      losses,",
     "      goldenUses,\n      seclusions,\n      devilBacklash,\n      losses,"),
]
patch('src/sim/simulate.ts', sim_pairs)

cli_pairs = [
    ("金手指 ${s.totals.goldenUses} · 传承点",
     "金手指 ${s.totals.goldenUses} · 闭关 ${s.totals.seclusions}（走火入魔 ${s.totals.devilBacklash}） · 传承点"),
]
patch('scripts/simulate.mjs', cli_pairs)

print('MISSES:', len(MISSES))
for m in MISSES:
    print(' MISS:', m)
sys.exit(1 if MISSES else 0)
