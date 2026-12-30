import { describe, it, expect } from 'vitest';
import { makeDraft, startGame } from '../src/core/engine';
import { filterChronicle, filterRumors, sortPeopleNpcs, chainCodexRows } from '../src/core/codex';
import { CHAINS, chainDoneKey, chainProgressKey } from '../src/core/chains';
import type { GameState } from '../src/core/types';

function freshGame(seed = 20260901): GameState {
  const { draft, counter } = makeDraft(seed, 0);
  return startGame(seed, counter, draft);
}

function withChronicle(s: GameState) {
  s.chronicle = [
    { id: 1, turn: 1, year: 1, month: 1, scope: { world: true }, kind: 'event', title: 'a', text: '普通事件', importance: 1, seen: true },
    { id: 2, turn: 2, year: 1, month: 2, scope: { factionId: 'qingyun' }, kind: 'faction', title: 'b', text: '宗门要事', importance: 2, seen: true },
    { id: 3, turn: 3, year: 1, month: 3, scope: {}, kind: 'player', title: 'c', text: '己身要事', importance: 3, seen: true },
    { id: 4, turn: 4, year: 1, month: 4, scope: { npcIds: [7] }, kind: 'npc', title: 'd', text: '人物要事', importance: 2, seen: true },
    { id: 5, turn: 5, year: 1, month: 5, scope: {}, kind: 'tide', title: 'e', text: '灵潮要事', importance: 2, seen: true },
  ];
}

describe('P20 · 世界志筛选（codex）', () => {
  it('年鉴筛选：全部/要事/宗门/己身/人物/灵潮各自只返回对应条目，并按时间倒序', () => {
    const s = freshGame();
    withChronicle(s);
    expect(filterChronicle(s, 'all').map((e) => e.id)).toEqual([5, 4, 3, 2, 1]);
    expect(filterChronicle(s, 'important').map((e) => e.id)).toEqual([5, 4, 3, 2]);
    expect(filterChronicle(s, 'faction').map((e) => e.id)).toEqual([2]);
    expect(filterChronicle(s, 'player').map((e) => e.id)).toEqual([3]);
    expect(filterChronicle(s, 'npc').map((e) => e.id)).toEqual([4]);
    expect(filterChronicle(s, 'tide').map((e) => e.id)).toEqual([5]);
    // 不修改原数组
    expect(s.chronicle?.length).toBe(5);
  });

  it('年鉴筛选 limit 生效，且空编年史返回空数组', () => {
    const s = freshGame();
    withChronicle(s);
    expect(filterChronicle(s, 'all', 2).map((e) => e.id)).toEqual([5, 4]);
    s.chronicle = [];
    expect(filterChronicle(s, 'all')).toEqual([]);
  });

  it('市井传闻按主题过滤，只保留活跃项并按时间倒序', () => {
    const s = freshGame();
    s.rumors = [
      { id: 1, createdTurn: 1, expiresTurn: 99, topic: 'faction', text: '宗门传闻', truth: 70 },
      { id: 2, createdTurn: 2, expiresTurn: 99, topic: 'npc', text: '人物传闻', truth: 40 },
      { id: 3, createdTurn: 3, expiresTurn: 99, topic: 'market', text: '坊市传闻', truth: 60 },
    ];
    expect(filterRumors(s, 'all').map((r) => r.id)).toEqual([3, 2, 1]);
    expect(filterRumors(s, 'faction').map((r) => r.id)).toEqual([1]);
    expect(filterRumors(s, 'npc').map((r) => r.id)).toEqual([2]);
    expect(filterRumors(s, 'market').map((r) => r.id)).toEqual([3]);
    expect(filterRumors(s, 'tide')).toEqual([]);
  });

  it('人物排序：按境界降序/姓名/最近接触，且仅包含活跃存活 NPC', () => {
    const s = freshGame();
    const base = s.npcs[0];
    s.npcs = [
      { ...base, id: 1, name: '乙', realmId: 2, active: true, alive: true, lastMetTurn: 5 },
      { ...base, id: 2, name: '甲', realmId: 4, active: true, alive: true, lastMetTurn: 1 },
      { ...base, id: 3, name: '丙', realmId: 6, active: true, alive: true, lastMetTurn: 9 },
      { ...base, id: 4, name: '丁', realmId: 9, active: false, alive: true, lastMetTurn: 9 },
      { ...base, id: 5, name: '戊', realmId: 9, active: true, alive: false, lastMetTurn: 9 },
    ];
    expect(sortPeopleNpcs(s, 'realm').map((n) => n.id)).toEqual([3, 2, 1]);
    expect(sortPeopleNpcs(s, 'recent').map((n) => n.id)).toEqual([3, 1, 2]);
    expect(sortPeopleNpcs(s, 'name').map((n) => n.name)).toEqual(['丙', '甲', '乙']);
  });
});


describe('P26 · 因缘页签数据（chainCodexRows）', () => {
  it('新开局：无前置链待启，星门链因前置未满足而锁定，并列出前置与解锁关系', () => {
    const s = freshGame(20260902);
    const rows = chainCodexRows(s);
    expect(rows.length).toBe(CHAINS.length);
    const gate = rows.find((r) => r.id === 'celestial_gate')!;
    expect(gate.locked).toBe(true);
    expect(gate.started).toBe(false);
    expect(gate.activeTemplateId).toBeNull();
    expect(gate.requirements.map((r) => [r.id, r.done])).toEqual([['star_ruin', false], ['forgotten_ferry', false]]);
    const tomb = rows.find((r) => r.id === 'ancient_tomb')!;
    expect(tomb.locked).toBe(false);
    expect(tomb.activeTemplateId).toBe('chain_tomb_1');
    expect(tomb.activeTitle).toBeTruthy();
    expect(tomb.unlocks).toEqual([]);
    expect(rows.find((r) => r.id === 'star_ruin')!.unlocks).toEqual(['星门·问天']);
    const caravan = rows.find((r) => r.id === 'merchant_caravan')!;
    expect(caravan.branches).toHaveLength(1);
    expect(caravan.branches[0].templateId).toBe('chain_caravan_3_alt');
    expect(caravan.branches[0].active).toBe(false);
  });

  it('进度与旁支生效：古墓完结且商队到第三章时，商队当前模板切到旁支、旁支标记为已生效', () => {
    const s = freshGame(20260903);
    s.character.flags[chainDoneKey('ancient_tomb')] = true;
    s.character.flags[chainProgressKey('merchant_caravan')] = 2;
    const rows = chainCodexRows(s);
    const tomb = rows.find((r) => r.id === 'ancient_tomb')!;
    expect(tomb.done).toBe(true);
    expect(tomb.progress).toBe(tomb.total);
    const caravan = rows.find((r) => r.id === 'merchant_caravan')!;
    expect(caravan.started).toBe(true);
    expect(caravan.activeTemplateId).toBe('chain_caravan_3_alt');
    expect(caravan.activeTitle).toBe('黑水沉棺');
    expect(caravan.branches[0].active).toBe(true);
  });

  it('前置双双完结后星门链解锁并显示首章，且不修改 GameState', () => {
    const s = freshGame(20260904);
    s.character.flags[chainDoneKey('star_ruin')] = true;
    s.character.flags[chainDoneKey('forgotten_ferry')] = true;
    const snap = JSON.stringify({ flags: s.character.flags, turn: s.turn });
    const rows = chainCodexRows(s);
    const gate = rows.find((r) => r.id === 'celestial_gate')!;
    expect(gate.locked).toBe(false);
    expect(gate.activeTemplateId).toBe('chain_gate_1');
    expect(gate.requirements.every((r) => r.done)).toBe(true);
    expect(JSON.stringify({ flags: s.character.flags, turn: s.turn })).toBe(snap);
  });
});
