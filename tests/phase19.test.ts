// 万劫问仙 · 阶段 19：自创术法（元素 × 形态悟创，技能槽 7/8）规则层测试
import { describe, expect, it } from 'vitest';
import { rollCharacter } from '../src/core/character';
import { createNewGame } from '../src/core/game';
import { addItem, itemCount } from '../src/core/arts';
import { castSkill, createCombatState, playerSkills, spawnEnemies } from '../src/core/combat';
import { ELEMENT_SPELLS } from '../src/core/sword';
import { createRng } from '../src/core/rng';
import {
  CUSTOM_MATERIAL,
  CUSTOM_SPELL_FORMS,
  CUSTOM_SPELL_MATERIAL_COST,
  CUSTOM_SPELL_STONE_COST,
  createCustomSpell,
  customSpellFormDef,
  customSpellSkillDef,
  ensureCustomSpells,
  forgetCustomSpell,
  MAX_CUSTOM_SPELLS,
} from '../src/core/customSpells';
import { loadGameFromSlot, saveGameToSlot, setActiveSlot } from '../src/core/save';
import { simulate } from '../src/sim/simulate';
import type { GameState } from '../src/core/types';

function makeState(seed = 7): GameState {
  const { state } = createNewGame(rollCharacter(seed), seed);
  state.character.element = 'wood';
  state.character.spiritStones = 500;
  addItem(state, 'herb_dew', 4);
  addItem(state, 'crystal', 4);
  return state;
}

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => Array.from(data.keys())[i] ?? null,
    removeItem: (k) => { data.delete(k); },
    setItem: (k, v) => { data.set(k, v); },
  };
}

describe('阶段 19 · 自创术法目录与占位槽', () => {
  it('三种形态数值递增合理，未知形态回退裂空', () => {
    expect(CUSTOM_SPELL_FORMS.map((f) => f.id)).toEqual(['bolt', 'nova', 'swift']);
    expect(customSpellFormDef('bolt').damageMult).toBeGreaterThan(customSpellFormDef('swift').damageMult);
    expect(customSpellFormDef('bogus').id).toBe('bolt');
    expect(CUSTOM_MATERIAL.wood).toBe('herb_dew');
    expect(CUSTOM_MATERIAL.metal).toBe('crystal');
  });

  it('未创术法时 7/8 为占位槽', () => {
    const state = makeState();
    const skills = playerSkills(state.character, state.arts);
    const c1 = skills.find((s) => s.id === 'custom1')!;
    const c2 = skills.find((s) => s.id === 'custom2')!;
    expect(c1).toBeTruthy();
    expect(c1.name).toBe('未创术法');
    expect(c1.key).toBe('7');
    expect(c1.damage).toBe(0);
    expect(c2.key).toBe('8');
    // 无 arts 实参同样追加占位槽（模拟器早期路径兼容）
    const bare = playerSkills(state.character);
    expect(bare.map((s) => s.key).slice(-2)).toEqual(['7', '8']);
  });
});

describe('阶段 19 · 悟创与忘却', () => {
  it('悟创成功：扣灵石与灵材、命名去空格、载入槽位', () => {
    const state = makeState();
    const stones0 = state.character.spiritStones;
    const res = createCustomSpell(state, '  青木裂天诀  ', 'wood', 'bolt');
    expect(res.ok).toBe(true);
    expect(res.spell?.name).toBe('青木裂天诀');
    expect(res.spell?.id).toBe('custom1');
    expect(state.character.spiritStones).toBe(stones0 - CUSTOM_SPELL_STONE_COST);
    expect(itemCount(state, 'herb_dew')).toBe(4 - CUSTOM_SPELL_MATERIAL_COST);
    expect(res.msg).toContain('青木裂天诀');
  });

  it('留空名号自动命名', () => {
    const state = makeState();
    const res = createCustomSpell(state, '', 'metal', 'nova');
    expect(res.ok).toBe(true);
    expect(res.spell?.name).toBe('庚金灵爆诀');
  });

  it('灵石不足 / 灵材不足 / 非法参数被拒且不扣费', () => {
    const s1 = makeState();
    s1.character.spiritStones = CUSTOM_SPELL_STONE_COST - 1;
    const r1 = createCustomSpell(s1, 'x', 'wood', 'bolt');
    expect(r1.ok).toBe(false);
    expect(r1.msg).toContain('灵石不足');
    expect(ensureCustomSpells(s1)).toHaveLength(0);

    const s2 = makeState();
    s2.inventory = {};
    const r2 = createCustomSpell(s2, 'x', 'wood', 'bolt');
    expect(r2.ok).toBe(false);
    expect(r2.msg).toContain('凝露草不足');

    const s3 = makeState();
    expect(createCustomSpell(s3, 'x', 'bogus', 'bolt').ok).toBe(false);
    expect(createCustomSpell(s3, 'x', 'wood', 'bogus').ok).toBe(false);
    expect(s3.character.spiritStones).toBe(500);
  });

  it('槽满拒绝第三门；忘却后槽位重排', () => {
    const state = makeState();
    addItem(state, 'herb_dew', 4);
    expect(createCustomSpell(state, '一诀', 'wood', 'bolt').ok).toBe(true);
    expect(createCustomSpell(state, '二诀', 'wood', 'swift').ok).toBe(true);
    expect(MAX_CUSTOM_SPELLS).toBe(2);
    const r3 = createCustomSpell(state, '三诀', 'wood', 'nova');
    expect(r3.ok).toBe(false);
    expect(r3.msg).toContain('槽已满');

    const f = forgetCustomSpell(state, 'custom1');
    expect(f.ok).toBe(true);
    const list = ensureCustomSpells(state);
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe('二诀');
    expect(list[0].id).toBe('custom1');
    expect(forgetCustomSpell(state, 'custom9').ok).toBe(false);
  });
});

describe('阶段 19 · 数值与战斗结算', () => {
  it('技能定义伤害 = (元素基础 + 悟性×0.35 + 境界×8) × 形态倍率', () => {
    const state = makeState();
    const res = createCustomSpell(state, '裂空诀', 'wood', 'bolt');
    const spell = res.spell!;
    const def = customSpellSkillDef(spell, 0, state.character);
    const expected = Math.round(
      (ELEMENT_SPELLS.wood.damage + state.character.attributes.comprehension * 0.35 + state.character.realmIndex * 8) * 1.6,
    );
    expect(def.damage).toBe(expected);
    expect(def.element).toBe('wood');
    expect(def.key).toBe('7');
    expect(def.range).toBe(7);
  });

  it('playerSkills 载入已创术法，第二槽仍占位', () => {
    const state = makeState();
    createCustomSpell(state, '裂空诀', 'wood', 'bolt');
    const skills = playerSkills(state.character, state.arts);
    expect(skills.find((s) => s.id === 'custom1')?.name).toBe('裂空诀');
    expect(skills.find((s) => s.id === 'custom1')?.element).toBe('wood');
    expect(skills.find((s) => s.id === 'custom2')?.name).toBe('未创术法');
  });

  it('施放自创术法命中敌人并施加元素状态', () => {
    const state = makeState();
    const c = state.character;
    c.mp = c.maxMp;
    createCustomSpell(state, '裂空诀', 'wood', 'bolt');
    const skills = playerSkills(c, state.arts);
    const combat = createCombatState();
    combat.active = true;
    const rng = createRng(99);
    combat.enemies = spawnEnemies(['wolf'], state.position, 0, rng);
    const enemy = combat.enemies[0];
    const hp0 = enemy.hp;
    c.hp = Math.max(1, c.maxHp - 30);
    const hpBefore = c.hp;
    const res = castSkill(combat, c, skills, 'custom1', state.position, { x: enemy.x, y: enemy.y }, rng, 0);
    expect(res.ok).toBe(true);
    expect(res.hits.length).toBeGreaterThan(0);
    expect(res.hits[0].damage).toBeGreaterThan(0);
    expect(enemy.hp).toBeLessThan(hp0);
    // 木行效果为汲取（leech）：命中后反哺气血，而非挂状态
    expect(ELEMENT_SPELLS.wood.effect).toBe('leech');
    expect(c.hp).toBeGreaterThan(hpBefore);
  });
});

describe('阶段 19 · 存档与旧档防御', () => {
  it('ensureCustomSpells 过滤非法条目并规范化槽位', () => {
    const state = makeState();
    state.arts.customSpells = [
      { id: 'x', name: '坏诀', element: 'bogus' as never, form: 'bolt', createdAt: 0 },
      { id: 'zz', name: '好诀', element: 'fire', form: 'nova', createdAt: 1 },
    ];
    const list = ensureCustomSpells(state);
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe('好诀');
    expect(list[0].id).toBe('custom1');
  });

  it('存档往返保留自创术法', () => {
    const storage = memoryStorage();
    Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
    const state = makeState();
    createCustomSpell(state, '存档诀', 'wood', 'swift');
    setActiveSlot(1);
    saveGameToSlot(1, state);
    const loaded = loadGameFromSlot(1)!;
    const list = ensureCustomSpells(loaded);
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe('存档诀');
    expect(list[0].form).toBe('swift');
  });
});

describe('阶段 19 · 模拟器集成', () => {
  it('批量模拟中悟创自创术法且哈希可复现', async () => {
    const opts = { games: 5, seed: 20261231, yearsPerStep: 3, maxSteps: 1500 };
    const a = await simulate(opts);
    const b = await simulate(opts);
    expect(a.summary.totals.customCreated).toBeGreaterThan(0);
    expect(a.summary.hash).toBe(b.summary.hash);
    expect(a.summary.lives.some((l) => l.customCreated > 0)).toBe(true);
  }, 60000);
});
