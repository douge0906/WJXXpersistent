import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  SAMPLE_PROPOSALS,
  clearProposals,
  findProposal,
  hasProposals,
  isProposalId,
  isRealmEligible,
  listProposals,
  loadSampleProposals,
  proposalCandidates,
  proposalSchema,
  registerProposal,
  registeredProposals,
  validateProposal,
} from '../src/ai';
import { EVENT_TEMPLATES, getTemplate } from '../src/content/events';
import { weightedCandidates } from '../src/core/storyteller';
import { makeDraft, startGame, doAction, endMonth, resolveEventOption, optionAvailable } from '../src/core/engine';
import { saveSettings } from '../src/core/save';
import { DEFAULT_SETTINGS } from '../src/core/save';

function makeStorage(): Storage {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => { map.set(k, String(v)); },
    removeItem: (k: string) => { map.delete(k); },
    clear: () => { map.clear(); },
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    get length() { return map.size; },
  } as Storage;
}

function freshGame(seed = 4242) {
  const { draft, counter } = makeDraft(seed, 0, 0);
  return startGame(seed, counter, draft);
}

const legalProposal = {
  id: 'ai_test_spring',
  category: 'adventure',
  title: '山泉偶遇',
  text: '山路旁有一眼清泉，水面浮着淡淡灵光，似有前人留下的痕迹。',
  weight: 2,
  minRealm: 0,
  tags: ['ai'],
  options: [
    {
      id: 'drink',
      label: '掬水而饮',
      hint: '根骨检定，成功修为+12',
      check: { attr: 'physique', dc: 45 },
      success: { cultivation: 12, log: '泉水入喉，一股暖流游走四肢。' },
      failure: { hp: -3, log: '泉水冰凉刺骨，你打了个寒颤。' },
    },
    {
      id: 'leave',
      label: '取水离去',
      hint: '灵石+3',
      success: { spiritStones: 3, log: '你在泉边拾到一枚散落灵石。' },
    },
  ],
};

/** 跑一段游历循环，收集出现过的模板 id 与最终状态序列化结果 */
function runWander(seed: number, turns: number): { ids: string[]; final: string; states: string[] } {
  let s = freshGame(seed);
  const ids: string[] = [];
  const states: string[] = [];
  for (let i = 0; i < turns && !s.dead; i++) {
    if (s.phase === 'event' && s.pendingEvent) {
      ids.push(s.pendingEvent.templateId);
      const tpl = getTemplate(s.pendingEvent.templateId);
      if (!tpl) break;
      const opt = tpl.options.find((o) => optionAvailable(s, o)) ?? tpl.options[0];
      s = resolveEventOption(s, opt.id);
      // 战斗或其他阶段直接跳过到 playing（简化循环）
      if (s.phase === 'combat') {
        s = { ...s, phase: 'playing', pendingCombat: null };
      }
      states.push(JSON.stringify({ id: s.pendingEvent, turn: s.turn, rng: s.rngCounter, c: s.character }));
      continue;
    }
    if (s.energy <= 0) {
      s = endMonth(s);
      continue;
    }
    s = doAction(s, 'wander');
  }
  states.push(JSON.stringify(s.character));
  return { ids, final: JSON.stringify(s), states };
}

describe('AI 提案校验（P9）', () => {
  beforeEach(() => {
    (globalThis as any).localStorage = makeStorage();
    clearProposals();
  });
  afterEach(() => {
    clearProposals();
    delete (globalThis as any).localStorage;
  });

  it('内置示例提案全部通过校验并可装载入池', () => {
    expect(SAMPLE_PROPOSALS.length).toBeGreaterThanOrEqual(2);
    for (const p of SAMPLE_PROPOSALS) {
      const r = validateProposal(p);
      expect(r.ok, JSON.stringify(r)).toBe(true);
    }
    expect(loadSampleProposals()).toBe(SAMPLE_PROPOSALS.length);
    expect(hasProposals()).toBe(true);
    expect(listProposals()).toEqual(['ai_rain_reading', 'ai_old_bridge']);
    for (const t of registeredProposals()) {
      expect(isProposalId(t.id)).toBe(true);
    }
  });

  it('合法提案入池后可被查找；重复登记覆盖而不产生重复项', () => {
    expect(registerProposal(legalProposal)).toEqual({ accepted: true, templateId: 'ai_test_spring' });
    expect(registerProposal(legalProposal).accepted).toBe(true);
    expect(registeredProposals().filter((t) => t.id === 'ai_test_spring').length).toBe(1);
    expect(findProposal('ai_test_spring')?.title).toBe('山泉偶遇');
    expect(getTemplate('ai_test_spring')?.title).toBe('山泉偶遇');
  });

  it('顶层未授权字段被拒（AI 试图直接改状态）', () => {
    const bad = { ...legalProposal, id: 'ai_bad_state', modifyState: { hp: 999 } };
    const r = validateProposal(bad);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues.some((i) => i.path === 'modifyState')).toBe(true);
  });

  it('效果白名单外字段、越界数值、未授权选项字段全部被拒', () => {
    const cases: Array<{ raw: any; pathPart: string }> = [
      { raw: { ...legalProposal, id: 'ai_bad_eff', options: [{ id: 'a', label: '甲', success: { maxHpBonus: 50, cultivation: 5 } }, { id: 'b', label: '乙', success: { mood: 1 } }] }, pathPart: 'maxHpBonus' },
      { raw: { ...legalProposal, id: 'ai_bad_range', options: [{ id: 'a', label: '甲', success: { cultivation: 9999 } }, { id: 'b', label: '乙', success: { spiritStones: 5 } }] }, pathPart: 'cultivation' },
      { raw: { ...legalProposal, id: 'ai_bad_attr', options: [{ id: 'a', label: '甲', success: { attrs: { wisdom: 5 } } }, { id: 'b', label: '乙', success: { attrs: { mood: 1 } } }] }, pathPart: 'attrs.wisdom' },
      { raw: { ...legalProposal, id: 'ai_bad_req', options: [{ id: 'a', label: '甲', requires: { minStones: 10 }, success: { mood: 1 } }, { id: 'b', label: '乙', success: { mood: 1 } }] }, pathPart: 'requires' },
      { raw: { ...legalProposal, id: 'ai_bad_lifespan', options: [{ id: 'a', label: '甲', success: { lifespan: 900 } }, { id: 'b', label: '乙', success: { mood: 1 } }] }, pathPart: 'lifespan' },
    ];
    for (const c of cases) {
      const r = validateProposal(c.raw);
      expect(r.ok, c.raw.id).toBe(false);
      if (!r.ok) expect(r.issues.some((i) => i.path.includes(c.pathPart)), `${c.raw.id}: ${JSON.stringify(r.issues)}`).toBe(true);
    }
  });

  it('结构规则：id 前缀、选项数量、全致死选项、超长文案、非法地格与类别均被拒', () => {
    const bads: any[] = [
      { ...legalProposal, id: 'not_ai_prefix' },
      { ...legalProposal, id: 'ai', options: legalProposal.options },
      { ...legalProposal, id: 'ai_one_option', options: [legalProposal.options[0], legalProposal.options[0]] },
      { ...legalProposal, id: 'ai_too_many', options: [legalProposal.options[0], legalProposal.options[1], { ...legalProposal.options[1], id: 'c' }, { ...legalProposal.options[1], id: 'd' }, { ...legalProposal.options[1], id: 'e' }] },
      {
        ...legalProposal,
        id: 'ai_all_death',
        options: [
          { id: 'a', label: '甲', success: { death: true, log: '死' } },
          { id: 'b', label: '乙', failure: { death: true, log: '也死' } },
        ],
      },
      { ...legalProposal, id: 'ai_long_title', title: '超'.repeat(17) },
      { ...legalProposal, id: 'ai_long_text', text: '字'.repeat(121) },
      { ...legalProposal, id: 'ai_bad_tile', tileTypes: ['lava'] },
      { ...legalProposal, id: 'ai_bad_cat', category: 'erotic' },
      { ...legalProposal, id: 'ai_bad_weight', weight: 9 },
      { ...legalProposal, id: 'ai_bad_realm', minRealm: 5, maxRealm: 2 },
      { id: 'ai_missing_options', category: 'daily', title: '缺选项', text: '没有选项' },
      'not an object',
      null,
    ];
    for (const raw of bads) {
      const r = validateProposal(raw);
      expect(r.ok, JSON.stringify(raw)?.slice(0, 60)).toBe(false);
      if (!r.ok) expect(r.issues.length).toBeGreaterThan(0);
    }
    // 选项 id 重复
    const dup = validateProposal({
      ...legalProposal,
      id: 'ai_dup_opt',
      options: [legalProposal.options[0], { ...legalProposal.options[1], id: 'drink' }],
    });
    expect(dup.ok).toBe(false);
    // 无任何效果
    const empty = validateProposal({
      ...legalProposal,
      id: 'ai_empty_eff',
      options: [{ id: 'a', label: '甲' }, { id: 'b', label: '乙' }],
    });
    expect(empty.ok).toBe(false);
  });

  it('坏提案全部被拒、不入池、不改任何 GameState', () => {
    loadSampleProposals();
    const stateBefore = JSON.stringify(freshGame(99));
    const poolBefore = registeredProposals();
    const bads = [
      { ...legalProposal, id: 'ai_bad_1', oneShot: { hp: 100 } },
      { ...legalProposal, id: 'ai_bad_2', options: [{ id: 'a', label: '甲', success: { power: 5 } }, { id: 'b', label: '乙', success: { mood: 1 } }] },
      { ...legalProposal, id: 'bad_prefix', options: legalProposal.options },
      { ...legalProposal, id: 'ai_bad_3', options: [{ id: 'a', label: '甲', success: { death: true } }, { id: 'b', label: '乙', failure: { death: true } }] },
    ];
    for (const b of bads) {
      const out = registerProposal(b);
      expect(out.accepted).toBe(false);
      expect(out.issues && out.issues.length > 0).toBe(true);
    }
    expect(registeredProposals()).toEqual(poolBefore);
    expect(listProposals()).toEqual(['ai_rain_reading', 'ai_old_bridge']);
    expect(JSON.stringify(freshGame(99))).toBe(stateBefore);
  });

  it('proposalSchema 与 isRealmEligible 基础查询', () => {
    const schema = proposalSchema();
    expect(schema.effectWhitelist).toContain('cultivation');
    expect(schema.effectWhitelist).not.toContain('maxHpBonus');
    expect(schema.attrs).toEqual(['comprehension', 'physique', 'luck', 'mood']);
    expect(schema.categories).toContain('adventure');
    const tpl = validateProposal(legalProposal);
    expect(tpl.ok).toBe(true);
    if (tpl.ok) {
      expect(isRealmEligible(tpl.template, 0)).toBe(true);
      expect(isRealmEligible({ ...tpl.template, minRealm: 3, maxRealm: 4 }, 2)).toBe(false);
      expect(isRealmEligible({ ...tpl.template, minRealm: 3, maxRealm: 4 }, 4)).toBe(true);
    }
  });
});

describe('AI 提案接入导演与引擎（P9）', () => {
  beforeEach(() => {
    (globalThis as any).localStorage = makeStorage();
    clearProposals();
  });
  afterEach(() => {
    clearProposals();
    delete (globalThis as any).localStorage;
  });

  it('导演候选池：传入提案列表时出现 ai_ 模板；不传时行为与原来一致', () => {
    registerProposal(legalProposal);
    const state = freshGame(11);
    const baseIds = weightedCandidates(state).map((x) => x.t.id);
    expect(baseIds.some((id) => id.startsWith('ai_'))).toBe(false);
    const withAi = weightedCandidates(state, [...EVENT_TEMPLATES, ...proposalCandidates()]).map((x) => x.t.id);
    expect(withAi).toContain('ai_test_spring');
    expect(withAi.length).toBeGreaterThanOrEqual(baseIds.length);
  });

  it('设置开启时提案可被实际抽取；关闭后提案不生效', () => {
    registerProposal(legalProposal);
    saveSettings({ ...DEFAULT_SETTINGS, aiProposalEnabled: true });
    let foundOn = false;
    for (const seed of [2025, 2026, 2027, 2028, 2029]) {
      const on = runWander(seed, 1200);
      if (on.ids.some((id) => id === 'ai_test_spring')) { foundOn = true; break; }
    }
    expect(foundOn).toBe(true);

    saveSettings({ ...DEFAULT_SETTINGS, aiProposalEnabled: false });
    for (const seed of [2025, 2026, 2027]) {
      const off = runWander(seed, 1200);
      expect(off.ids.some((id) => id.startsWith('ai_'))).toBe(false);
    }
  });

  it('提案事件结算只按白名单效果变更，并走确定性 RNG', () => {
    registerProposal(legalProposal);
    let s = freshGame(321);
    s.phase = 'event';
    s.pendingEvent = { templateId: 'ai_test_spring', year: s.year, month: s.month };
    const before = { ...s.character, attributes: { ...s.character.attributes } };
    const rngBefore = s.rngCounter;
    const after = resolveEventOption(s, 'drink');
    expect(after.phase).toBe('playing');
    expect(after.pendingEvent).toBeNull();
    expect(after.rngCounter).toBeGreaterThan(rngBefore);
    expect(after.lastResolution).not.toBeNull();
    // 属性变化只落在白名单允许的字段（修为/气血/属性/日志等），未凭空产生未知字段
    const allowedKeys = new Set(['cultivation', 'hp', 'heartDemon', 'spiritStones', 'karma', 'lifespan', 'maxHp', 'attributes', 'flags', 'pills', 'techniques', 'treasures']);
    const beforeRec = before as unknown as Record<string, unknown>;
    const afterRec = after.character as unknown as Record<string, unknown>;
    for (const key of Object.keys(afterRec)) {
      if (JSON.stringify(afterRec[key]) !== JSON.stringify(beforeRec[key])) {
        expect(allowedKeys.has(key), `非白名单字段发生变化：${key}`).toBe(true);
      }
    }
  });

  it('可回放：同种子同提案池两次运行事件序列与终态完全一致', () => {
    registerProposal(legalProposal);
    loadSampleProposals();
    const a = runWander(777, 300);
    const b = runWander(777, 300);
    expect(a.ids).toEqual(b.ids);
    expect(a.final).toBe(b.final);
    expect(a.states).toEqual(b.states);
  });
});
