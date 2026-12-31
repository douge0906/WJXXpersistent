import { describe, expect, it } from 'vitest';
import {
  BEAST_MAX_INTIMACY,
  addItem,
  beastAttackBonus,
  ensureArts,
  feedBeast,
  itemCount,
  tameBeast,
} from '../src/core/arts';
import {
  BEAST_DEFS,
  BEAST_KINDS,
  applyBeastSkillEffect,
  beastAttackTotal,
  beastEvolutionCheck,
  beastSkillOf,
  beastSkillText,
  beastStable,
  evolveBeast,
  switchBeast,
  type BeastSkillTarget,
} from '../src/core/beasts';
import { rollCharacter } from '../src/core/character';
import { createNewGame } from '../src/core/game';
import { createRng } from '../src/core/rng';
import type { GameState } from '../src/core/types';
import { AiRuntime } from '../src/ai/runtime';
import { DEFAULT_AI_CONFIG } from '../src/ai/config';
import { ScriptedAiProvider, scriptedReply } from '../src/ai/providers/scripted';
import { generateBeastLegend } from '../src/ai/director';
import { validateBeastLegend } from '../src/ai/schemas';
import { simulate } from '../src/sim/simulate';

function makeState(seed = 123): GameState {
  const d = rollCharacter(20261231);
  d.name = '御兽试炼者';
  const { state } = createNewGame(d, seed);
  return state;
}

/** 反复尝试直到驯服成功（每次耗 1 妖丹，成功概率由规则决定） */
function tameUntilSuccess(state: GameState, kind: 'wolf' | 'tiger' | 'serpent'): void {
  addItem(state, 'core', 200);
  if (!state.arts.candidates.includes(kind)) state.arts.candidates.push(kind);
  for (let s = 1; s < 200; s++) {
    if (tameBeast(state, kind, createRng(s)).ok) return;
  }
  throw new Error(`无法驯服 ${kind}`);
}

describe('御兽系统 · 规则层（阶段 14）', () => {
  it('灵兽目录：3 种灵兽各具兽技与进化，兽技 id 唯一且效果合法', () => {
    expect(BEAST_KINDS).toEqual(['wolf', 'tiger', 'serpent']);
    const skillIds = new Set<string>();
    const effects = new Set<string>();
    for (const kind of BEAST_KINDS) {
      const def = BEAST_DEFS[kind];
      expect(def.name.length).toBeGreaterThan(0);
      expect(def.desc.length).toBeGreaterThan(0);
      expect(def.skill.id).toBeTruthy();
      expect(skillIds.has(def.skill.id)).toBe(false);
      skillIds.add(def.skill.id);
      expect(def.skill.cooldown).toBeGreaterThan(0);
      expect(def.skill.damageMult).toBeGreaterThan(1);
      expect(def.skill.effectText.length).toBeGreaterThan(0);
      effects.add(def.skill.effect);

      const evo = def.evolution;
      expect(evo.name).not.toBe(def.name);
      expect(evo.materials.length).toBeGreaterThan(0);
      expect(evo.stones).toBeGreaterThan(0);
      expect(evo.attackBonus).toBeGreaterThan(0);
      expect(evo.skill.id).not.toBe(def.skill.id);
      expect(skillIds.has(evo.skill.id)).toBe(false);
      skillIds.add(evo.skill.id);
      expect(evo.skill.damageMult).toBeGreaterThan(def.skill.damageMult);
    }
    expect(effects.has('stun')).toBe(true);
    expect(effects.has('armorBreak')).toBe(true);
  });

  it('兽技随进化切换，说明文案随形态变化', () => {
    const state = makeState();
    const wolf = { kind: 'wolf' as const, name: '苍狼', intimacy: 5 };
    expect(beastSkillOf(null)).toBeNull();
    expect(beastSkillOf(wolf)?.id).toBe('skill_wolf_pounce');
    expect(beastSkillText(wolf)).toContain('裂风扑袭');
    expect(beastSkillText(wolf)).toContain('冷却 6 秒');
    const evolved = { ...wolf, evolved: true };
    expect(beastSkillOf(evolved)?.id).toBe('skill_wolf_frost');
    expect(beastSkillText(evolved)).toContain('霜月啸月');
    expect(beastSkillText(evolved)).toContain('冻结 2 秒');
    expect(beastAttackTotal(state)).toBe(0);
  });

  it('灵兽攻击：基础 + 亲密度，进化后额外加成', () => {
    const state = makeState();
    state.arts.beast = { kind: 'wolf', name: '苍狼', intimacy: 2 };
    expect(beastAttackBonus(state)).toBe(4 + 2 * 2);
    expect(beastAttackTotal(state)).toBe(8);
    state.arts.beast.evolved = true;
    expect(beastAttackTotal(state)).toBe(8 + BEAST_DEFS.wolf.evolution.attackBonus);
    state.arts.beast = { kind: 'tiger', name: '赤瞳灵虎', intimacy: 1 };
    expect(beastAttackBonus(state)).toBe(7 + 2);
    expect(beastAttackTotal(state)).toBe(9);
  });

  it('驯服进入兽栏，可切换出战；旧存档的出战灵兽自动补入兽栏', () => {
    const state = makeState();
    tameUntilSuccess(state, 'wolf');
    expect(state.arts.beast?.kind).toBe('wolf');
    expect(beastStable(state).map((b) => b.kind)).toEqual(['wolf']);

    tameUntilSuccess(state, 'tiger');
    expect(state.arts.beast?.kind).toBe('tiger');
    expect(beastStable(state).map((b) => b.kind)).toEqual(['wolf', 'tiger']);

    const cur = switchBeast(state, 'tiger');
    expect(cur.ok).toBe(false);
    expect(cur.msg).toContain('已在身边');

    const ok = switchBeast(state, 'wolf');
    expect(ok.ok).toBe(true);
    expect(state.arts.beast?.kind).toBe('wolf');

    const missing = switchBeast(state, 'serpent');
    expect(missing.ok).toBe(false);
    expect(missing.msg).toBe('兽栏中并无此灵兽。');

    // 模拟旧存档：有 beast 但没有 stable
    const old = makeState();
    old.arts = {
      weapon: null,
      formation: null,
      beast: { kind: 'serpent', name: '青鳞蟒', intimacy: 3 },
      candidates: [],
      tamed: ['serpent'],
    } as unknown as GameState['arts'];
    const ensured = ensureArts(old);
    expect(ensured.stable.map((b) => b.kind)).toEqual(['serpent']);
    expect(beastStable(old).length).toBe(1);
  });

  it('喂食提升亲密度至上限，进化条件逐项校验', () => {
    const state = makeState();
    state.arts.beast = { kind: 'wolf', name: '苍狼', intimacy: 1 };
    ensureArts(state);
    addItem(state, 'herb_dew', BEAST_MAX_INTIMACY);
    for (let i = 0; i < BEAST_MAX_INTIMACY; i++) {
      const res = feedBeast(state, 'herb_dew');
      if (i < BEAST_MAX_INTIMACY - 1) expect(res.ok).toBe(true);
      else expect(res.ok).toBe(false);
    }
    expect(state.arts.beast.intimacy).toBe(BEAST_MAX_INTIMACY);
    expect(beastEvolutionCheck(state).ok).toBe(false);
    expect(beastEvolutionCheck(state).hint).toContain('缺少');

    state.arts.beast.intimacy = 1;
    expect(beastEvolutionCheck(state).hint).toContain('亲密度需达到');

    state.arts.beast.intimacy = BEAST_MAX_INTIMACY;
    const evo = BEAST_DEFS.wolf.evolution;
    for (const m of evo.materials) addItem(state, m.id, m.count);
    state.character.spiritStones = evo.stones - 1;
    expect(beastEvolutionCheck(state).hint).toContain('灵石不足');
    state.character.spiritStones = evo.stones;
    expect(beastEvolutionCheck(state).ok).toBe(true);
    expect(beastEvolutionCheck(state).hint).toBe(`可进化为「${evo.name}」`);
  });

  it('进化：消耗材料与灵石，提升攻击、更换兽技、清空旧传说并记日志', () => {
    const state = makeState();
    const evo = BEAST_DEFS.wolf.evolution;
    state.arts.beast = { kind: 'wolf', name: '苍狼', intimacy: BEAST_MAX_INTIMACY, legend: '旧传说' };
    ensureArts(state);
    for (const m of evo.materials) addItem(state, m.id, m.count + 1);
    state.character.spiritStones = evo.stones + 100;
    const journalBefore = state.journal.length;

    const res = evolveBeast(state);
    expect(res.ok).toBe(true);
    expect(res.msg).toContain('霜月狼王');
    expect(state.arts.beast?.name).toBe('霜月狼王');
    expect(state.arts.beast?.evolved).toBe(true);
    expect(state.arts.beast?.legend).toBeUndefined();
    expect(state.character.spiritStones).toBe(100);
    for (const m of evo.materials) expect(itemCount(state, m.id)).toBe(1);
    expect(state.arts.stable.find((b) => b.kind === 'wolf')?.name).toBe('霜月狼王');
    expect(state.journal.length).toBe(journalBefore + 1);
    expect(state.journal[state.journal.length - 1].title).toBe('灵兽进化');
    expect(beastSkillOf(state.arts.beast)?.id).toBe('skill_wolf_frost');

    const again = evolveBeast(state);
    expect(again.ok).toBe(false);
    expect(again.msg).toBe('已进化至最终形态');
  });

  it('进化失败不消耗材料与灵石', () => {
    const state = makeState();
    state.arts.beast = { kind: 'tiger', name: '赤瞳灵虎', intimacy: 1 };
    ensureArts(state);
    const stones = state.character.spiritStones;
    const res = evolveBeast(state);
    expect(res.ok).toBe(false);
    expect(state.character.spiritStones).toBe(stones);
    expect(state.arts.beast.evolved).toBeUndefined();
  });

  it('applyBeastSkillEffect 设置眩晕 / 冻结 / 破甲 / 灼烧且只增不减', () => {
    const target: BeastSkillTarget = {
      status: null,
      statusTimer: 0,
      armorBreak: 0,
      stun: 0,
      freeze: 0,
      burnDps: 0,
    };
    applyBeastSkillEffect(target, BEAST_DEFS.wolf.skill);
    expect(target.stun).toBe(0.6);
    expect(target.statusTimer).toBe(0.6);
    applyBeastSkillEffect(target, {
      ...BEAST_DEFS.serpent.skill,
      effectSeconds: 0.3,
    });
    expect(target.stun).toBe(0.6);

    applyBeastSkillEffect(target, BEAST_DEFS.wolf.evolution.skill);
    expect(target.freeze).toBe(2);

    applyBeastSkillEffect(target, BEAST_DEFS.tiger.skill);
    expect(target.armorBreak).toBe(4);

    applyBeastSkillEffect(target, { ...BEAST_DEFS.tiger.evolution.skill });
    expect(target.status).toBe('burn');
    expect(target.burnDps).toBe(8);
    expect(target.statusTimer).toBeGreaterThanOrEqual(4);
  });

  it('AI 层：灵兽传说校验、脚本化应答确定且 generateBeastLegend 可用', async () => {
    const parsed = JSON.parse(scriptedReply({ kind: 'beast', messages: [{ role: 'user', content: '赐名' }] }));
    const legend = validateBeastLegend(parsed);
    expect(legend.name.length).toBeGreaterThan(0);
    expect(legend.legend.length).toBeGreaterThan(0);
    expect(scriptedReply({ kind: 'beast', messages: [{ role: 'user', content: '赐名' }] })).toBe(
      scriptedReply({ kind: 'beast', messages: [{ role: 'user', content: '赐名' }] }),
    );

    expect(() => validateBeastLegend({ name: '', legend: 'x' })).toThrow();
    expect(() => validateBeastLegend({ name: '甲', legend: '' })).toThrow();
    expect(() => validateBeastLegend({ name: '甲'.repeat(13), legend: 'x' })).toThrow();

    const provider = new ScriptedAiProvider();
    const runtime = new AiRuntime({
      config: { ...DEFAULT_AI_CONFIG, provider: 'mock' },
      provider,
      cacheTtlMs: 0,
      retryDelayMs: 0,
    });
    const state = makeState();
    const res = await generateBeastLegend(
      runtime,
      state,
      { locationName: '青云宗', biomeName: '平原', poiKind: 'sect', x: 10, y: 10, timeOfDay: '清晨' },
      { kindName: '苍狼', name: '苍狼', evolved: false, intimacy: 1, skillName: '裂风扑袭' },
    );
    expect(res.name.length).toBeGreaterThan(0);
    expect(res.legend.length).toBeGreaterThan(0);
    expect(provider.calls).toBe(1);
    const last = provider.records[provider.records.length - 1];
    expect(last.kind).toBe('beast');
    expect(last.promptHash.length).toBeGreaterThan(0);
  });

  it('模拟器：兽技施展次数计入每世与汇总，同种子可复现', async () => {
    const run = await simulate({ games: 3, seed: 20261231, maxSteps: 500 });
    const sum = run.summary.lives.reduce((acc, l) => acc + l.beastSkills, 0);
    expect(sum).toBe(run.summary.totals.beastSkills);
    expect(sum).toBeGreaterThan(0);
    expect(run.summary.lives.some((l) => l.beastSkills > 0)).toBe(true);
    const again = await simulate({ games: 3, seed: 20261231, maxSteps: 500 });
    expect(again.summary.hash).toBe(run.summary.hash);
    expect(again.summary.totals.beastSkills).toBe(run.summary.totals.beastSkills);
  });
});
