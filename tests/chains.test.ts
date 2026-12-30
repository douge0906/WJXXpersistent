import { describe, it, expect } from 'vitest';
import {
  CHAINS,
  CHAIN_TEMPLATE_IDS,
  chainProgressKey,
  chainDoneKey,
  chainOfTemplate,
  activeChainTemplateIds,
  templateChainAllowed,
  advanceChainOnResolved,
  chainProgress,
  isChainDone,
  chainRequiresMet,
  chapterActiveTemplateId,
  resolveActiveChainTemplate,
} from '../src/core/chains';
import { openForeshadow } from '../src/core/director';
import { EVENT_TEMPLATES, getTemplate } from '../src/content/events';
import { filterCandidates, weightedCandidates } from '../src/core/storyteller';
import { makeDraft, startGame, resolveEventOption, autoCombat } from '../src/core/engine';
import { serializeSave, parseSave } from '../src/core/save';

function freshGame(seed = 2026) {
  const { draft, counter } = makeDraft(seed, 0);
  return startGame(seed, counter, draft);
}

function enterEvent(s: ReturnType<typeof freshGame>, templateId: string) {
  s.phase = 'event';
  s.pendingEvent = { templateId, year: s.year, month: s.month };
  return s;
}

describe('chains · 定义与内容', () => {
  it('三条事件链各三章，模板均存在于事件表且 id 唯一', () => {
    expect(CHAINS.length).toBeGreaterThanOrEqual(3);
    for (const c of CHAINS) {
      expect(c.chapters.length).toBeGreaterThanOrEqual(3);
      expect(new Set(c.chapters.map((ch) => ch.templateId)).size).toBe(c.chapters.length);
    }
    for (const tplId of CHAIN_TEMPLATE_IDS) {
      const tpl = EVENT_TEMPLATES.find((t) => t.id === tplId);
      expect(Boolean(tpl), tplId).toBe(true);
      expect(tpl!.tags, tplId).toContain('chain');
    }
    expect(chainOfTemplate('chain_tomb_1')?.chain.id).toBe('ancient_tomb');
    expect(chainOfTemplate('daily_herbs')).toBeNull();
  });

  it('链模板具备合法选项与效果（沿用内容约束）', () => {
    for (const tplId of CHAIN_TEMPLATE_IDS) {
      const tpl = getTemplate(tplId)!;
      expect(tpl.options.length).toBeGreaterThanOrEqual(2);
      for (const o of tpl.options) {
        expect(
          Boolean(o.cost || o.check || o.success || o.failure || o.combat),
          `${tpl.id}.${o.id}`,
        ).toBe(true);
      }
    }
  });
});

describe('chains · 进度与过滤', () => {
  it('初始只激活无前置链的第一章，带前置的链保持锁定', () => {
    const active = activeChainTemplateIds({});
    for (const c of CHAINS) {
      if (c.requiresChains?.length) {
        expect(active.has(c.chapters[0].templateId), c.id).toBe(false);
      } else {
        expect(active.has(c.chapters[0].templateId), c.id).toBe(true);
      }
      expect(active.has(c.chapters[1].templateId), c.id).toBe(false);
    }
    expect(active.size).toBe(CHAINS.filter((c) => !c.requiresChains?.length).length);
  });

  it('未激活章节的链模板被导演过滤掉', () => {
    const s = freshGame();
    s.character.realmId = 3;
    const cands = filterCandidates(s).map((t) => t.id);
    expect(cands).toContain('chain_tomb_1');
    expect(cands).not.toContain('chain_tomb_2');
    expect(cands).not.toContain('chain_tomb_3');
  });

  it('advanceChainOnResolved 只按章节顺序推进并可完结', () => {
    const flags: Record<string, boolean | number | string> = {};
    // 未到顺序时直接结算后续章节不会推进
    expect(advanceChainOnResolved('chain_tomb_2', flags)).toBeNull();
    expect(flags[chainProgressKey('ancient_tomb')]).toBeUndefined();
    expect(advanceChainOnResolved('chain_tomb_1', flags)).toContain('第 1 章');
    expect(flags[chainProgressKey('ancient_tomb')]).toBe(1);
    expect(advanceChainOnResolved('chain_tomb_1', flags)).toBeNull();
    expect(advanceChainOnResolved('chain_tomb_2', flags)).toContain('第 2 章');
    expect(advanceChainOnResolved('chain_tomb_3', flags)).toContain('圆满');
    expect(isChainDone('ancient_tomb', flags)).toBe(true);
    expect(chainProgress('ancient_tomb', flags)).toBe(3);
    // 完结后整条链的模板都不再激活
    expect(templateChainAllowed('chain_tomb_1', flags)).toBe(false);
    expect(templateChainAllowed('chain_tomb_2', flags)).toBe(false);
    expect(templateChainAllowed('chain_tomb_3', flags)).toBe(false);
  });

  it('推进到下一章后新章节模板被激活且权重更高', () => {
    const s = freshGame();
    s.character.realmId = 3;
    s.character.flags[chainProgressKey('ancient_tomb')] = 1;
    const active = activeChainTemplateIds(s.character.flags);
    expect(active.has('chain_tomb_2')).toBe(true);
    expect(active.has('chain_tomb_1')).toBe(false);
    const w = weightedCandidates(s).find((x) => x.t.id === 'chain_tomb_2');
    expect(Boolean(w)).toBe(true);
    expect(w!.weight).toBeGreaterThan(0);
    // 链模板被过滤后不会出现在候选中
    expect(filterCandidates(s).some((t) => t.id === 'chain_tomb_1')).toBe(false);
  });
});

describe('chains · 结算接入', () => {
  it('resolveEventOption 结算第一章后写入链进度', () => {
    const s = freshGame();
    s.character.realmId = 1;
    s.character.attributes.comprehension = 100;
    s.character.flags[chainDoneKey('ancient_tomb')] = false;
    enterEvent(s, 'chain_tomb_1');
    const after = resolveEventOption(s, 'study');
    expect(after.phase).toBe('playing');
    expect(after.character.flags[chainProgressKey('ancient_tomb')]).toBe(1);
    expect(after.stats.eventsResolved).toBe(s.stats.eventsResolved + 1);
    // 第二章可抽，第一章不再激活
    expect(templateChainAllowed('chain_tomb_2', after.character.flags)).toBe(true);
    expect(templateChainAllowed('chain_tomb_1', after.character.flags)).toBe(false);
  });

  it('第三章结算后链完结并标记 done', () => {
    const s = freshGame();
    s.character.realmId = 3;
    s.character.attributes.comprehension = 100;
    s.character.flags[chainProgressKey('ancient_tomb')] = 2;
    enterEvent(s, 'chain_tomb_3');
    const after = resolveEventOption(s, 'seal');
    expect(after.character.flags[chainProgressKey('ancient_tomb')]).toBe(3);
    expect(after.character.flags[chainDoneKey('ancient_tomb')]).toBe(true);
    expect(isChainDone('ancient_tomb', after.character.flags)).toBe(true);
    expect(activeChainTemplateIds(after.character.flags).has('chain_tomb_3')).toBe(false);
  });

  it('事件战斗链章经自动战斗后同样推进链进度', () => {
    const s = freshGame();
    s.character.realmId = 3;
    s.character.flags[chainProgressKey('merchant_caravan')] = 2;
    enterEvent(s, 'chain_caravan_3');
    const inCombat = resolveEventOption(s, 'fight');
    expect(inCombat.phase).toBe('combat');
    const after = autoCombat(inCombat);
    expect(after.phase).not.toBe('combat');
    if (!after.dead) {
      expect(after.character.flags[chainProgressKey('merchant_caravan')]).toBeGreaterThanOrEqual(3);
    }
  });

  it('同种子事件链结算结果可回放（序列化前后一致）', () => {
    const s = freshGame(4242);
    s.character.realmId = 1;
    s.character.attributes.comprehension = 100;
    enterEvent(s, 'chain_tomb_1');
    const a = resolveEventOption(s, 'study');
    const b = resolveEventOption(s, 'study');
    const strip = (raw: string) => {
      const env = JSON.parse(raw);
      delete env.savedAt;
      return JSON.stringify(env);
    };
    expect(strip(serializeSave(a))).toBe(strip(serializeSave(b)));
    const restored = parseSave(serializeSave(a));
    expect(restored).not.toBeNull();
    expect(restored!.character.flags[chainProgressKey('ancient_tomb')]).toBe(1);
    expect(restored!.character.flags).toEqual(a.character.flags);
  });
});

describe('chains · P21 新增链宗门暗流与星陨遗迹', () => {
  it('宗门暗流链按顺序推进并记入掌门线索', () => {
    const s = freshGame();
    s.character.realmId = 3;
    s.character.attributes.comprehension = 100;
    enterEvent(s, 'chain_sect_1');
    const after1 = resolveEventOption(s, 'eavesdrop');
    expect(after1.character.flags[chainProgressKey('sect_intrigue')]).toBe(1);
    enterEvent(after1, 'chain_sect_2');
    after1.character.attributes.physique = 100;
    const after2 = resolveEventOption(after1, 'lead');
    expect(after2.character.flags[chainProgressKey('sect_intrigue')]).toBe(2);
    enterEvent(after2, 'chain_sect_3');
    after2.character.attributes.mood = 100;
    const after3 = resolveEventOption(after2, 'expose');
    expect(after3.character.flags[chainDoneKey('sect_intrigue')]).toBe(true);
  });

  it('星陨链完成第三章获得星陨剑与 star_sword 印记', () => {
    let after = freshGame(2026);
    for (let seed = 0; seed < 60; seed++) {
      const s = freshGame(seed + 1);
      s.character.realmId = 4;
      s.character.attributes.mood = 100;
      s.character.flags[chainProgressKey('star_ruin')] = 2;
      enterEvent(s, 'chain_star_3');
      const res = resolveEventOption(s, 'absorb');
      if (res.character.treasures.includes('tre_star_sword')) {
        after = res;
        break;
      }
    }
    expect(after.character.flags[chainDoneKey('star_ruin')]).toBe(true);
    expect(after.character.flags['star_sword']).toBe(true);
    expect(after.character.treasures).toContain('tre_star_sword');
  });

  it('星陨第二章成功可习得太虚剑典', () => {
    let after = freshGame(2026);
    let learned = false;
    for (let seed = 0; seed < 60; seed++) {
      const s = freshGame(seed + 1);
      s.character.realmId = 3;
      s.character.attributes.comprehension = 100;
      s.character.flags[chainProgressKey('star_ruin')] = 1;
      enterEvent(s, 'chain_star_2');
      const res = resolveEventOption(s, 'enter');
      if (res.character.techniques.includes('tech_void_sword')) {
        after = res;
        learned = true;
        break;
      }
    }
    expect(after.character.flags[chainDoneKey('star_ruin')]).toBeFalsy();
    expect(learned).toBe(true);
    expect(after.character.techniques).toContain('tech_void_sword');
  });
});

describe('chains · P24 新增链忘川夜渡', () => {
  it('忘川夜渡链定义与三章模板齐备，初始章节可抽', () => {
    const chain = CHAINS.find((c) => c.id === 'forgotten_ferry');
    expect(chain).toBeTruthy();
    expect(chain!.chapters.map((c) => c.templateId)).toEqual(['chain_ferry_1', 'chain_ferry_2', 'chain_ferry_3']);
    for (const tplId of ['chain_ferry_1', 'chain_ferry_2', 'chain_ferry_3']) {
      expect(CHAIN_TEMPLATE_IDS.has(tplId)).toBe(true);
      expect(getTemplate(tplId)).toBeTruthy();
    }
    const active = activeChainTemplateIds({});
    expect(active.has('chain_ferry_1')).toBe(true);
    expect(active.has('chain_ferry_2')).toBe(false);
  });

  it('忘川夜渡三章顺序推进并收尾', () => {
    const s = freshGame();
    s.character.realmId = 4;
    enterEvent(s, 'chain_ferry_1');
    const after1 = resolveEventOption(s, 'follow');
    expect(after1.character.flags[chainProgressKey('forgotten_ferry')]).toBe(1);
    expect(after1.character.flags[chainDoneKey('forgotten_ferry')]).toBeFalsy();
    enterEvent(after1, 'chain_ferry_2');
    const after2 = resolveEventOption(after1, 'listen');
    expect(after2.character.flags[chainProgressKey('forgotten_ferry')]).toBe(2);
    enterEvent(after2, 'chain_ferry_3');
    const after3 = resolveEventOption(after2, 'ashore');
    expect(after3.character.flags[chainDoneKey('forgotten_ferry')]).toBe(true);
    expect(templateChainAllowed('chain_ferry_1', after3.character.flags)).toBe(false);
  });

  it('忘川夜渡终章饮汤至少有一个种子成功取舍', () => {
    let ok = false;
    for (let seed = 1; seed <= 60 && !ok; seed++) {
      const s = freshGame(seed);
      s.character.realmId = 4;
      s.character.attributes.comprehension = 100;
      s.character.flags[chainProgressKey('forgotten_ferry')] = 2;
      enterEvent(s, 'chain_ferry_3');
      const before = { cultivation: s.character.cultivation, stones: s.character.spiritStones, mood: s.character.attributes.mood };
      const res = resolveEventOption(s, 'drink');
      expect(res.character.flags[chainDoneKey('forgotten_ferry')]).toBe(true);
      if (res.character.spiritStones >= before.stones + 30) ok = true;
    }
    expect(ok).toBe(true);
  });
});


describe('chains · P25 链间因果与星门问天', () => {
  it('星门链定义：前置为星陨遗迹与忘川夜渡，三章模板齐备', () => {
    const chain = CHAINS.find((c) => c.id === 'celestial_gate');
    expect(chain).toBeTruthy();
    expect(chain!.requiresChains).toEqual(['star_ruin', 'forgotten_ferry']);
    expect(chain!.chapters.map((c) => c.templateId)).toEqual(['chain_gate_1', 'chain_gate_2', 'chain_gate_3']);
    for (const id of ['chain_gate_1', 'chain_gate_2', 'chain_gate_3']) {
      expect(CHAIN_TEMPLATE_IDS.has(id)).toBe(true);
      expect(getTemplate(id)).toBeTruthy();
    }
  });

  it('前置链未全部完结时星门第一章保持锁定，全部完结后解锁', () => {
    const flags: Record<string, boolean | number | string> = {};
    expect(chainRequiresMet('celestial_gate', flags)).toBe(false);
    expect(activeChainTemplateIds(flags).has('chain_gate_1')).toBe(false);
    expect(templateChainAllowed('chain_gate_1', flags)).toBe(false);

    flags[chainDoneKey('star_ruin')] = true;
    expect(chainRequiresMet('celestial_gate', flags)).toBe(false);
    expect(activeChainTemplateIds(flags).has('chain_gate_1')).toBe(false);
    expect(templateChainAllowed('chain_gate_1', flags)).toBe(false);

    flags[chainDoneKey('forgotten_ferry')] = true;
    expect(chainRequiresMet('celestial_gate', flags)).toBe(true);
    expect(activeChainTemplateIds(flags).has('chain_gate_1')).toBe(true);
    expect(templateChainAllowed('chain_gate_1', flags)).toBe(true);
    // 无前置链恒可满足
    expect(chainRequiresMet('ancient_tomb', {})).toBe(true);
    expect(chainRequiresMet('unknown_chain', {})).toBe(true);
  });

  it('导演候选：锁定链模板被过滤，解锁后境界达标可进入候选', () => {
    const s = freshGame();
    s.character.realmId = 7;
    expect(filterCandidates(s).map((t) => t.id)).not.toContain('chain_gate_1');
    s.character.flags[chainDoneKey('star_ruin')] = true;
    s.character.flags[chainDoneKey('forgotten_ferry')] = true;
    expect(filterCandidates(s).map((t) => t.id)).toContain('chain_gate_1');
  });

  it('星门三章按序推进并在第三章收尾；已起步的链不受前置状态回退影响', () => {
    const flags: Record<string, boolean | number | string> = {
      [chainDoneKey('star_ruin')]: true,
      [chainDoneKey('forgotten_ferry')]: true,
    };
    expect(advanceChainOnResolved('chain_gate_1', flags)).toContain('第 1 章');
    expect(flags[chainProgressKey('celestial_gate')]).toBe(1);
    expect(templateChainAllowed('chain_gate_2', flags)).toBe(true);
    expect(templateChainAllowed('chain_gate_1', flags)).toBe(false);
    // 即便前置标记意外被清空，已起步的链仍可继续
    delete flags[chainDoneKey('star_ruin')];
    expect(templateChainAllowed('chain_gate_2', flags)).toBe(true);
    expect(advanceChainOnResolved('chain_gate_2', flags)).toContain('第 2 章');
    expect(advanceChainOnResolved('chain_gate_3', flags)).toContain('圆满');
    expect(isChainDone('celestial_gate', flags)).toBe(true);
    expect(templateChainAllowed('chain_gate_3', flags)).toBe(false);
  });
});


describe('chains · P26 链间因果可选旁支', () => {
  it('旁支定义：古墓疑云→商队第三章、心魔三问→宗门第三章，旁支模板均已注册', () => {
    const caravan = CHAINS.find((c) => c.id === 'merchant_caravan')!;
    const caravanCh3 = caravan.chapters.find((ch) => ch.index === 3)!;
    expect(caravanCh3.templateId).toBe('chain_caravan_3');
    expect(caravanCh3.branch).toEqual({ requiresChains: ['ancient_tomb'], templateId: 'chain_caravan_3_alt' });

    const sect = CHAINS.find((c) => c.id === 'sect_intrigue')!;
    const sectCh3 = sect.chapters.find((ch) => ch.index === 3)!;
    expect(sectCh3.templateId).toBe('chain_sect_3');
    expect(sectCh3.branch).toEqual({ requiresChains: ['heart_demon'], templateId: 'chain_sect_3_alt' });

    for (const id of ['chain_caravan_3_alt', 'chain_sect_3_alt']) {
      expect(CHAIN_TEMPLATE_IDS.has(id)).toBe(true);
      expect(getTemplate(id)).toBeTruthy();
      expect(chainOfTemplate(id)).toBeTruthy();
    }
  });

  it('旁支前置未满足时按默认章节模板激活；满足后只激活旁支模板', () => {
    const flags: Record<string, boolean | number | string> = {
      [chainProgressKey('merchant_caravan')]: 2,
    };
    expect(chapterActiveTemplateId(chainOfTemplate('chain_caravan_3')!.chapter, flags)).toBe('chain_caravan_3');
    expect(activeChainTemplateIds(flags).has('chain_caravan_3')).toBe(true);
    expect(activeChainTemplateIds(flags).has('chain_caravan_3_alt')).toBe(false);
    expect(templateChainAllowed('chain_caravan_3', flags)).toBe(true);
    expect(templateChainAllowed('chain_caravan_3_alt', flags)).toBe(false);

    flags[chainDoneKey('ancient_tomb')] = true;
    expect(chapterActiveTemplateId(chainOfTemplate('chain_caravan_3')!.chapter, flags)).toBe('chain_caravan_3_alt');
    expect(activeChainTemplateIds(flags).has('chain_caravan_3')).toBe(false);
    expect(activeChainTemplateIds(flags).has('chain_caravan_3_alt')).toBe(true);
    expect(templateChainAllowed('chain_caravan_3', flags)).toBe(false);
    expect(templateChainAllowed('chain_caravan_3_alt', flags)).toBe(true);
  });

  it('旁支模板结算同样推进链进度并收尾；resolveActiveChainTemplate 按当前激活模板解析', () => {
    const flags: Record<string, boolean | number | string> = {
      [chainProgressKey('sect_intrigue')]: 2,
    };
    expect(resolveActiveChainTemplate('chain_sect_3', flags)).toBe('chain_sect_3');
    flags[chainDoneKey('heart_demon')] = true;
    expect(resolveActiveChainTemplate('chain_sect_3', flags)).toBe('chain_sect_3_alt');
    // 非链模板原样返回
    expect(resolveActiveChainTemplate('daily_herbs', flags)).toBe('daily_herbs');

    expect(advanceChainOnResolved('chain_sect_3_alt', flags)).toContain('圆满');
    expect(isChainDone('sect_intrigue', flags)).toBe(true);
    expect(chainProgress('sect_intrigue', flags)).toBe(3);
  });

  it('伏笔目标随旁支解析：古墓完结后，商队第二章的伏笔指向旁支黑水沉棺', () => {
    const s = freshGame(3030);
    s.character.flags[chainProgressKey('merchant_caravan')] = 2;
    const before = openForeshadow(s, 'chain_caravan_2', 10);
    expect(before?.payoffTemplateId).toBe('chain_caravan_3');
    s.foreshadows = [];
    s.character.flags[chainDoneKey('ancient_tomb')] = true;
    const after = openForeshadow(s, 'chain_caravan_2', 11);
    expect(after?.payoffTemplateId).toBe('chain_caravan_3_alt');
  });
});
