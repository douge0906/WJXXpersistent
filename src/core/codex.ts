// 万劫问仙 · 世界志筛选（P20）
// 纯函数：只读 GameState，不修改任何状态、不入状态指纹。供 CodexModal 与单测共用。
import type { GameState } from './types';

export type ChronicleFilter = 'all' | 'important' | 'faction' | 'player' | 'npc' | 'tide';

export const CHRONICLE_FILTER_LABEL: Record<ChronicleFilter, string> = {
  all: '全部',
  important: '要事',
  faction: '宗门',
  player: '己身',
  npc: '人物',
  tide: '灵潮',
};

export function filterChronicle(state: GameState, filter: ChronicleFilter, limit = 16): NonNullable<GameState['chronicle']> {
  const entries = [...(state.chronicle ?? [])];
  let out: NonNullable<GameState['chronicle']>;
  switch (filter) {
    case 'important':
      out = entries.filter((e) => e.importance >= 2);
      break;
    case 'faction':
      out = entries.filter((e) => e.kind === 'faction' || !!e.scope?.factionId);
      break;
    case 'player':
      out = entries.filter((e) => e.kind === 'player');
      break;
    case 'npc':
      out = entries.filter((e) => e.kind === 'npc' || !!e.scope?.npcIds?.length);
      break;
    case 'tide':
      out = entries.filter((e) => e.kind === 'tide' || e.kind === 'resource');
      break;
    default:
      out = entries;
  }
  return out.slice(-limit).reverse();
}

export type PeopleSort = 'realm' | 'name' | 'recent';

export function sortPeopleNpcs(state: GameState, sort: PeopleSort): GameState['npcs'] {
  const list = state.npcs.filter((n) => n.active && n.alive);
  if (sort === 'name') return list.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
  if (sort === 'recent') {
    return list.sort((a, b) => (b.lastMetTurn ?? 0) - (a.lastMetTurn ?? 0));
  }
  return list.sort((a, b) => b.realmId - a.realmId);
}

export type RumorFilter = 'all' | 'faction' | 'npc' | 'market' | 'tide' | 'event';

export function filterRumors(state: GameState, filter: RumorFilter, limit = 14): NonNullable<GameState['rumors']> {
  const list = [...(state.rumors ?? [])];
  const out = filter === 'all' ? list : list.filter((r) => r.topic === filter);
  return out.slice(-limit).reverse();
}
