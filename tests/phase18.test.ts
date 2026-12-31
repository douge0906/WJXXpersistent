// 万劫问仙 · 阶段 18：五行反应（元素光环 + 异种命中爆裂/连锁）规则层测试
import { describe, expect, it } from 'vitest';
import { ELEMENTS, type Element } from '../src/core/constants';
import { createRng } from '../src/core/rng';
import { rollCharacter } from '../src/core/character';
import { createNewGame } from '../src/core/game';
import { castSkill, createCombatState, createEnemy, damageEnemy, playerSkills } from '../src/core/combat';
import {
  AURA_DURATION,
  ELEMENT_GENERATES,
  auraElementOf,
  reactionBetween,
  resolveAura,
} from '../src/core/reactions';
import { simulate } from '../src/sim/simulate';
import type { GameState } from '../src/core/types';

const ALL: Element[] = ['metal', 'wood', 'water', 'fire', 'earth'];

function makeState(seed = 7): GameState {
  const { state } = createNewGame(rollCharacter(seed), seed);
  state.character.goldenFinger = 'pig';
  return state;
}

describe('阶段 18 · 反应矩阵', () => {
  it('同种元素无反应；相克（任一方向）爆裂 0.7；相生（任一方向）连锁 0.5', () => {
    let beatsCount = 0;
    let genCount = 0;
    for (const a of ALL) {
      for (const b of ALL) {
        const rx = reactionBetween(a, b);
        if (a === b) {
          expect(rx).toBeNull();
          continue;
        }
        expect(rx).not.toBeNull();
        const isBeats = ELEMENTS[a].beats === b || ELEMENTS[b].beats === a;
        if (isBeats) {
          beatsCount += 1;
          expect(rx!.name).toBe('五行爆裂');
          expect(rx!.mult).toBe(0.7);
        } else {
          genCount += 1;
          expect(ELEMENT_GENERATES[a] === b || ELEMENT_GENERATES[b] === a).toBe(true);
          expect(rx!.name).toBe('五行连锁');
          expect(rx!.mult).toBe(0.5);
        }
      }
    }
    expect(beatsCount).toBe(10);
    expect(genCount).toBe(10);
  });

  it('相生环与相克环互不重叠且覆盖全部异种组合', () => {
    for (const a of ALL) {
      expect(ELEMENT_GENERATES[a]).not.toBe(a);
      expect(ELEMENTS[a].beats).not.toBe(ELEMENT_GENERATES[a]);
    }
  });
});

describe('阶段 18 · 光环结算', () => {
  it('首击置光环无反应；同种命中仅刷新持续时间', () => {
    const e: { aura?: { element: Element; expiresAt: number } } = {};
    expect(resolveAura(e, 'wood', 0)).toBeNull();
    expect(e.aura).toEqual({ element: 'wood', expiresAt: AURA_DURATION });
    expect(resolveAura(e, 'wood', 3)).toBeNull();
    expect(e.aura!.expiresAt).toBe(3 + AURA_DURATION);
    expect(auraElementOf(e, 3)).toBe('wood');
  });

  it('异种命中触发反应并切换光环；过期后不再反应', () => {
    const e: { aura?: { element: Element; expiresAt: number } } = {};
    resolveAura(e, 'wood', 0);
    const rx = resolveAura(e, 'fire', 1); // 木生火 → 连锁
    expect(rx?.name).toBe('五行连锁');
    expect(e.aura?.element).toBe('fire');
    // 金克木无关：fire→metal 为平？火生土、土生金、// metal 与 fire：ELEMENTS.fire.beats=metal → 爆裂
    const rx2 = resolveAura(e, 'metal', 2);
    expect(rx2?.name).toBe('五行爆裂');
    expect(auraElementOf(e, 2 + AURA_DURATION + 0.1)).toBeNull();
    expect(resolveAura(e, 'water', 2 + AURA_DURATION + 0.1)).toBeNull();
    expect(e.aura?.element).toBe('water');
  });
});

describe('阶段 18 · 战斗集成', () => {
  function weakCombat() {
    const combat = createCombatState();
    combat.active = true;
    const e = createEnemy('demonLord', 1, 0, 0, createRng(5), 'e1');
    e.hp = e.maxHp = 100000;
    combat.enemies = [e];
    return { combat, e };
  }

  it('damageEnemy：术法元素置光环，异种元素追加反应伤害', () => {
    const { combat, e } = weakCombat();
    const rng = createRng(42);
    const h1 = damageEnemy(combat, e, 100, rng, { element: 'wood' });
    expect(h1.reaction).toBeUndefined();
    expect(e.aura?.element).toBe('wood');
    const hpAfter1 = e.hp;
    const h2 = damageEnemy(combat, e, 100, rng, { element: 'fire' }); // 木生火：连锁 0.5
    expect(h2.reaction?.name).toBe('五行连锁');
    const main2 = h2.damage - h2.reaction!.damage;
    expect(h2.reaction!.damage).toBe(Math.max(1, Math.round(main2 * 0.5)));
    expect(e.hp).toBe(hpAfter1 - h2.damage);
    expect(e.aura?.element).toBe('fire');
    const h3 = damageEnemy(combat, e, 100, rng, { element: 'fire' });
    expect(h3.reaction).toBeUndefined();
  });

  it('无元素命中不置光环也不消耗光环', () => {
    const { combat, e } = weakCombat();
    const rng = createRng(43);
    damageEnemy(combat, e, 50, rng, { element: 'water' });
    expect(e.aura?.element).toBe('water');
    const h = damageEnemy(combat, e, 50, rng);
    expect(h.reaction).toBeUndefined();
    expect(e.aura?.element).toBe('water');
  });

  it('光环过期：战斗时钟推进后异种命中无反应', () => {
    const { combat, e } = weakCombat();
    const rng = createRng(44);
    damageEnemy(combat, e, 50, rng, { element: 'wood' });
    combat.elapsed += AURA_DURATION + 1;
    const h = damageEnemy(combat, e, 50, rng, { element: 'fire' });
    expect(h.reaction).toBeUndefined();
    expect(e.aura?.element).toBe('fire');
  });

  it('castSkill 术法命中置光环；随后异种元素命中触发连锁', () => {
    const st = makeState(9);
    st.character.element = 'wood';
    st.character.hp = st.character.maxHp;
    st.character.mp = st.character.maxMp;
    const { combat, e } = weakCombat();
    const rng = createRng(45);
    const skills = playerSkills(st.character);
    const res = castSkill(combat, st.character, skills, 'spell', { x: 0, y: 0 }, { x: 1, y: 0 }, rng, 0);
    expect(res.ok).toBe(true);
    expect(e.aura?.element).toBe('wood');
    const h = damageEnemy(combat, e, 80, rng, { element: 'fire' });
    expect(h.reaction?.name).toBe('五行连锁');
  });

  it('反应追加伤害可击杀：killed 与计数正确', () => {
    const { combat, e } = weakCombat();
    const rng = createRng(46);
    damageEnemy(combat, e, 10, rng, { element: 'wood' });
    e.hp = 100; // 主伤（约 75）杀不死、主伤+爆裂（约 +52）必杀
    const before = combat.enemiesDefeated;
    // metal 克 wood（ELEMENTS.metal.beats = wood）→ 爆裂 0.7；raw 100 必在连锁+主伤下击杀
    const h = damageEnemy(combat, e, 100, rng, { element: 'metal' });
    expect(h.reaction?.name).toBe('五行爆裂');
    expect(h.killed).toBe(true);
    expect(e.alive).toBe(false);
    expect(combat.enemiesDefeated).toBe(before + 1);
  });
});

describe('阶段 18 · 模拟集成', () => {
  it('模拟器：多局五行反应发生、哈希可复现', { timeout: 60000 }, async () => {
    const a = await simulate({ games: 10, seed: 20261231 });
    const b = await simulate({ games: 10, seed: 20261231 });
    expect(a.summary.hash).toBe(b.summary.hash);
    expect(a.summary.totals.reactions).toBeGreaterThan(0);
    for (const l of a.summary.lives) {
      expect(l.reactions).toBeGreaterThanOrEqual(0);
    }
  });
});
