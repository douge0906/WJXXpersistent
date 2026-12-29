import { describe, it, expect } from 'vitest';
import { makeDraft, startGame } from '../src/core/engine';
import { filterChronicle, filterRumors, sortPeopleNpcs } from '../src/core/codex';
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
