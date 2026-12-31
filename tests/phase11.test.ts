import { describe, expect, it } from 'vitest';
import {
  MAX_ACTIVE_TECHNIQUES,
  TECHNIQUES,
  TECHNIQUE_SECT_LABEL,
  TECHNIQUE_TIER_LABEL,
  availableTechniques,
  canLearnTechnique,
  defaultTechniques,
  ensureTechniques,
  equipTechnique,
  equippedTechniques,
  learnTechnique,
  syncTechniqueStats,
  techniqueAttackBonus,
  techniqueBonuses,
  techniqueCultivationMult,
  techniqueDef,
  techniqueGatherBonus,
  techniqueSectName,
  unequipTechnique,
} from '../src/core/techniques';
import { SECT_RANKS, joinSect } from '../src/core/sect';
import { addItem, gatherAtPoi, itemCount, pillKey, usePill } from '../src/core/arts';
import { deriveMaxHp, deriveMaxMp, rollCharacter } from '../src/core/character';
import { applyEffects, createNewGame } from '../src/core/game';
import { applyLegacyToState } from '../src/core/reincarnation';
import { defaultMeta } from '../src/core/save';
import { createRng } from '../src/core/rng';
import { simulate } from '../src/sim/simulate';
import type { GameState } from '../src/core/types';

function makeState(seed = 99): GameState {
  const d = rollCharacter(20261231);
  d.name = '功法试炼者';
  const { state } = createNewGame(d, seed);
  return state;
}

/** 拜入青云宗并给予大量贡献，便于测试修习与运转 */
function makeSectState(contribution = 1000): GameState {
  const state = makeState();
  joinSect(state, 'qingyun');
  state.sect!.contribution = contribution;
  return state;
}

describe('藏经阁与功法 · 规则层（阶段 11）', () => {
  it('功法目录：15 本、三阶齐全、三宗+通用各有功法', () => {
    expect(TECHNIQUES).toHaveLength(15);
    const ids = TECHNIQUES.map((t) => t.id);
    expect(new Set(ids).size).toBe(15);
    expect(new Set(TECHNIQUES.map((t) => t.tier))).toEqual(new Set(['huang', 'xuan', 'di']));
    for (const t of TECHNIQUES) {
      expect(t.name.length).toBeGreaterThan(0);
      expect(t.desc.length).toBeGreaterThan(0);
      expect(t.effectText.length).toBeGreaterThan(0);
      expect(t.tierLabel).toBe(TECHNIQUE_TIER_LABEL[t.tier]);
      expect(t.sectLabel).toBe(TECHNIQUE_SECT_LABEL[t.sect]);
      expect(t.cost).toBeGreaterThan(0);
      expect(t.minRank).toBeGreaterThanOrEqual(0);
      expect(t.minRank).toBeLessThan(SECT_RANKS.length);
      expect(techniqueDef(t.id)?.name).toBe(t.name);
    }
    expect(TECHNIQUES.filter((t) => t.sect === 'common')).toHaveLength(3);
    expect(TECHNIQUES.filter((t) => t.sect === 'qingyun')).toHaveLength(4);
    expect(TECHNIQUES.filter((t) => t.sect === 'danxia')).toHaveLength(4);
    expect(TECHNIQUES.filter((t) => t.sect === 'xuanming')).toHaveLength(4);
    expect(techniqueDef('nope')).toBeNull();
    expect(techniqueSectName(techniqueDef('tj_breath')!)).toBe('通用');
    expect(techniqueSectName(techniqueDef('tj_qingyun_sword')!)).toBe('青云宗');
  });

  it('可修习列表：未入宗只有通用功法，入宗后本宗秘传在前', () => {
    const state = makeState();
    const before = availableTechniques(state);
    expect(before).toHaveLength(3);
    expect(before.every((t) => t.sect === 'common')).toBe(true);

    joinSect(state, 'qingyun');
    const after = availableTechniques(state);
    expect(after).toHaveLength(7);
    expect(after.slice(0, 4).every((t) => t.sect === 'qingyun')).toBe(true);
    expect(after.slice(4).every((t) => t.sect === 'common')).toBe(true);

    const state2 = makeState();
    joinSect(state2, 'danxia');
    expect(availableTechniques(state2)[0].id).toBe('tj_herb_song');
  });

  it('修习校验：未知 / 宗门不符 / 位阶不足 / 贡献不足', () => {
    const state = makeState();
    expect(canLearnTechnique(state, 'nope')).toEqual({ ok: false, hint: '并无此功法。' });
    // 未入宗贡献为 0
    expect(canLearnTechnique(state, 'tj_breath')).toEqual({
      ok: false,
      hint: '贡献不足：需 30，现有 0。',
    });

    const res = joinSect(state, 'qingyun');
    expect(res.ok).toBe(true);
    // 拜入送 10 贡献，仍不足以修习黄阶
    expect(canLearnTechnique(state, 'tj_breath')).toEqual({
      ok: false,
      hint: '贡献不足：需 30，现有 10。',
    });
    // 丹霞谷 / 玄冥殿秘传不能修习
    expect(canLearnTechnique(state, 'tj_herb_song')).toEqual({
      ok: false,
      hint: '需拜入丹霞谷方可修习。',
    });
    expect(canLearnTechnique(state, 'tj_array_heart')).toEqual({
      ok: false,
      hint: '需拜入玄冥殿方可修习。',
    });
    // 位阶不足（玄阶需内门弟子）
    expect(canLearnTechnique(state, 'tj_sword_shadow')).toEqual({
      ok: false,
      hint: '需宗门位阶「内门弟子」以上（当前「外门弟子」）。',
    });

    // 贡献 150 → 内门弟子：玄阶可修习，地阶仍需真传弟子
    state.sect!.contribution = 150;
    expect(canLearnTechnique(state, 'tj_sword_shadow')).toEqual({ ok: true, hint: '可修习' });
    expect(canLearnTechnique(state, 'tj_star_sword')).toEqual({
      ok: false,
      hint: '需宗门位阶「真传弟子」以上（当前「内门弟子」）。',
    });

    state.sect!.contribution = 5000;
    expect(canLearnTechnique(state, 'tj_breath')).toEqual({ ok: true, hint: '可修习' });
    expect(canLearnTechnique(state, 'tj_star_sword')).toEqual({ ok: true, hint: '可修习' });
  });

  it('修习：扣贡献、自动运转，最多同时运转 3 门，满员后可收功 / 换功', () => {
    const state = makeSectState(1000);
    const baseHp = deriveMaxHp(state.character.attributes, state.character.realmIndex);
    const baseMp = deriveMaxMp(state.character.attributes, state.character.realmIndex);

    // 1) 铁骨功（气血上限 +5%）
    const r1 = learnTechnique(state, 'tj_bone_forge');
    expect(r1.ok).toBe(true);
    expect(r1.msg).toBe('习得「铁骨功」：贡献 -30，已开始运转。');
    expect(state.sect!.contribution).toBe(970);
    expect(state.techniques!.learned).toEqual(['tj_bone_forge']);
    expect(state.techniques!.equipped).toEqual(['tj_bone_forge']);
    expect(state.character.maxHp).toBe(Math.round(baseHp * 1.05));
    expect(state.character.maxMp).toBe(baseMp);

    // 重复修习被拒绝
    expect(learnTechnique(state, 'tj_bone_forge')).toEqual({ ok: false, msg: '已习得此功法。' });
    expect(learnTechnique(state, 'nope')).toEqual({ ok: false, msg: '并无此功法。' });

    // 2) 静心诀（灵力上限 +5%）
    const r2 = learnTechnique(state, 'tj_calm_heart');
    expect(r2.ok).toBe(true);
    expect(r2.msg).toBe('习得「静心诀」：贡献 -30，已开始运转。');
    expect(state.character.maxMp).toBe(Math.round(baseMp * 1.05));

    // 3) 青云剑诀（攻击 +3）
    const r3 = learnTechnique(state, 'tj_qingyun_sword');
    expect(r3.ok).toBe(true);
    expect(state.techniques!.equipped).toHaveLength(MAX_ACTIVE_TECHNIQUES);
    expect(techniqueAttackBonus(state)).toBe(3);
    expect(techniqueBonuses(state).hpMaxPct).toBe(0.05);
    expect(techniqueBonuses(state).mpMaxPct).toBe(0.05);
    expect(equippedTechniques(state).map((t) => t.id)).toEqual([
      'tj_bone_forge',
      'tj_calm_heart',
      'tj_qingyun_sword',
    ]);

    // 4) 第四门只学不运转
    const r4 = learnTechnique(state, 'tj_quench_body');
    expect(r4.ok).toBe(true);
    expect(r4.msg).toBe('习得「淬锋诀」：贡献 -60，运转功法已满，可在藏经阁中择机运转。');
    expect(state.techniques!.learned).toHaveLength(4);
    expect(state.techniques!.equipped).toHaveLength(3);

    // 满员时运转被拒
    expect(equipTechnique(state, 'tj_quench_body')).toEqual({
      ok: false,
      msg: '最多同时运转 3 门功法，请先收功一门。',
    });

    // 收功 → 上限回落
    const u = unequipTechnique(state, 'tj_bone_forge');
    expect(u).toEqual({ ok: true, msg: '收功：「铁骨功」已停止运转。' });
    expect(state.character.maxHp).toBe(baseHp);
    expect(state.character.hp).toBeLessThanOrEqual(state.character.maxHp);

    // 换功：淬锋诀（气血上限 +6%）
    const eq = equipTechnique(state, 'tj_quench_body');
    expect(eq).toEqual({ ok: true, msg: '开始运转「淬锋诀」。' });
    expect(state.character.maxHp).toBe(Math.round(baseHp * 1.06));
    expect(state.techniques!.equipped).toEqual([
      'tj_calm_heart',
      'tj_qingyun_sword',
      'tj_quench_body',
    ]);

    // 边界提示
    expect(unequipTechnique(state, 'tj_bone_forge')).toEqual({
      ok: false,
      msg: '「铁骨功」并未运转。',
    });
    expect(equipTechnique(state, 'tj_star_sword')).toEqual({
      ok: false,
      msg: '尚未习得「星河剑意」。',
    });
    expect(equipTechnique(state, 'nope')).toEqual({ ok: false, msg: '并无此功法。' });
  });

  it('属性同步幂等，且保留前世「不灭真身」的 +15% 上限倍率', () => {
    const state = makeState();
    state.character.maxHp = 10;
    state.character.maxMp = 5;
    syncTechniqueStats(state);
    const hp1 = state.character.maxHp;
    const mp1 = state.character.maxMp;
    syncTechniqueStats(state);
    syncTechniqueStats(state);
    expect(state.character.maxHp).toBe(hp1);
    expect(state.character.maxMp).toBe(mp1);

    // 前世传承：不灭真身 +15%
    const state2 = makeState();
    const meta = defaultMeta();
    meta.talents = ['talent_vitality'];
    const notes = applyLegacyToState(state2, meta);
    expect(notes.some((n) => n.includes('不灭真身'))).toBe(true);
    expect(state2.flags.legacyStatMult).toBe(1.15);
    const baseHp = deriveMaxHp(state2.character.attributes, state2.character.realmIndex);
    expect(state2.character.maxHp).toBe(Math.round(baseHp * 1.15));

    // 再修习铁骨功（+5%）：仍是乘法叠加，不丢失前世 15%
    joinSect(state2, 'qingyun');
    state2.sect!.contribution = 100;
    expect(learnTechnique(state2, 'tj_bone_forge').ok).toBe(true);
    expect(state2.character.maxHp).toBe(Math.round(baseHp * 1.15 * 1.05));
    expect(state2.character.hp).toBe(state2.character.maxHp);
  });

  it('旧存档补全：过滤未知与重复条目，运转功法只保留已学且最多 3 门', () => {
    const state = makeState();
    state.techniques = undefined;
    expect(ensureTechniques(state)).toEqual(defaultTechniques());

    state.techniques = {
      learned: ['tj_breath', 'tj_breath', 'bogus'],
      equipped: ['nope', 'tj_breath', 'tj_calm_heart', 'tj_bone_forge', 'tj_quench_body'],
    };
    const fixed = ensureTechniques(state);
    expect(fixed.learned).toEqual(['tj_breath']);
    expect(fixed.equipped).toEqual(['tj_breath']);
  });

  it('修为获取加成：AI 事件效果与聚灵阵叠加、丹药按倍率结算', () => {
    const state = makeSectState(1000);
    expect(techniqueCultivationMult(state)).toBe(1);

    expect(learnTechnique(state, 'tj_breath').ok).toBe(true); // 修为获取 +5%
    expect(techniqueCultivationMult(state)).toBe(1.05);

    // 直接效果：100 × 1.05 = 105
    state.character.cultivation = 0;
    const lines = applyEffects(state, [{ type: 'cultivation', amount: 100 }]);
    expect(lines).toEqual(['修为 +105']);
    expect(state.character.cultivation).toBe(105);

    // 叠加聚灵阵：100 × 1.25 = 125，再 × 1.05 = 131.25 → 131
    state.arts.formation = 'ju_ling';
    state.character.cultivation = 0;
    const lines2 = applyEffects(state, [{ type: 'cultivation', amount: 100 }]);
    expect(lines2).toEqual(['修为 +131']);
    expect(state.character.cultivation).toBe(131);

    // 丹药：聚气丹中品 18 × 1.05 = 18.9 → 19
    addItem(state, pillKey('pill_qi', 'mid'), 1);
    state.character.cultivation = 0;
    const pill = usePill(state, pillKey('pill_qi', 'mid'));
    expect(pill.ok).toBe(true);
    expect(pill.msg).toContain('修为 +19');
    expect(state.character.cultivation).toBe(19);
  });

  it('采集加成：百草歌诀让采集产出多一份并更新提示', () => {
    // 无功法基线
    const base = makeState(99);
    const baseRes = gatherAtPoi(base, { id: 'herb_a', kind: 'herb' }, createRng(1234));
    expect(baseRes).not.toBeNull();
    expect(baseRes!.items[0].count).toBeGreaterThan(0);

    // 丹霞谷 + 百草歌诀（采集 +1）
    const state = makeState(99);
    joinSect(state, 'danxia');
    state.sect!.contribution = 100;
    expect(learnTechnique(state, 'tj_herb_song').ok).toBe(true);
    expect(techniqueGatherBonus(state)).toBe(1);
    const before = new Map(baseRes!.items.map((it) => [it.id, itemCount(state, it.id)] as const));
    const res = gatherAtPoi(state, { id: 'herb_a', kind: 'herb' }, createRng(1234));
    expect(res).not.toBeNull();
    expect(res!.items).toHaveLength(baseRes!.items.length);
    expect(res!.items[0].id).toBe(baseRes!.items[0].id);
    expect(res!.items[0].count).toBe(baseRes!.items[0].count + 1);
    for (const it of res!.items) {
      expect(itemCount(state, it.id)).toBe((before.get(it.id) ?? 0) + it.count);
    }
    expect(res!.msg).toContain('百草歌诀 +1');
    expect(res!.msg).toContain(`×${res!.items[0].count}`);
  });

  it('模拟器接入：每世都会在藏经阁修习功法，汇总一致且哈希可复现', async () => {
    const first = await simulate({ games: 5, seed: 20261231, maxSteps: 400 });
    const second = await simulate({ games: 5, seed: 20261231, maxSteps: 400 });
    expect(first.summary.hash).toBe(second.summary.hash);
    for (const life of first.summary.lives) {
      expect(life.techniquesLearned).toBeGreaterThan(0);
    }
    const sum = first.summary.lives.reduce((acc, l) => acc + l.techniquesLearned, 0);
    expect(first.summary.totals.techniquesLearned).toBe(sum);
  });
});
