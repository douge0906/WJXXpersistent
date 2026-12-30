// 万劫问仙 · 世界志筛选（P20）
// 纯函数：只读 GameState，不修改任何状态、不入状态指纹。供 CodexModal 与单测共用。
import type { GameState } from './types';
import {
  CHAINS,
  CHAIN_BY_ID,
  chainDoneKey,
  chainProgress,
  chainRequiresMet,
  chapterActiveTemplateId,
  isChainDone,
} from './chains';
import { getTemplate } from '../content/events';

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


// ── P26 · 因缘（事件链与链间因果）展示数据 ──────────────────────────

export interface ChainCodexRequirement {
  id: string;
  title: string;
  done: boolean;
}

export interface ChainCodexBranch {
  chapterIndex: number;
  templateId: string;
  title: string;
  requirements: ChainCodexRequirement[];
  active: boolean;
}

export interface ChainCodexRow {
  id: string;
  title: string;
  progress: number;
  total: number;
  done: boolean;
  started: boolean;
  /** 未起步且前置链未全部完结 */
  locked: boolean;
  activeTemplateId: string | null;
  activeTitle: string | null;
  requirements: ChainCodexRequirement[];
  /** 本链完结后会解锁哪些链的标题 */
  unlocks: string[];
  branches: ChainCodexBranch[];
}

/**
 * 生成「因缘」页签的只读数据：每条链的进度、锁定状态、前置链、当前章节、旁支条件与解锁关系。
 * 纯函数：只读 flags，不修改 GameState、不消耗 RNG。
 */
export function chainCodexRows(state: GameState): ChainCodexRow[] {
  const flags = state.character.flags;
  return CHAINS.map((chain) => {
    const done = isChainDone(chain.id, flags);
    const progress = chainProgress(chain.id, flags);
    const requirements: ChainCodexRequirement[] = (chain.requiresChains ?? []).map((id) => ({
      id,
      title: CHAIN_BY_ID[id]?.title ?? id,
      done: Boolean(flags[chainDoneKey(id)]),
    }));
    // 未起步且前置链未全部完结时整条链保持锁定；已起步的链不受前置回退影响（与规则层一致）
    const locked = !done && progress === 0 && !chainRequiresMet(chain.id, flags);
    const activeChapter = done ? undefined : chain.chapters.find((ch) => ch.index === progress + 1);
    const activeTemplateId = activeChapter && !locked ? chapterActiveTemplateId(activeChapter, flags) : null;
    const activeTitle = activeTemplateId ? (getTemplate(activeTemplateId)?.title ?? activeTemplateId) : null;
    const branches: ChainCodexBranch[] = [];
    for (const ch of chain.chapters) {
      if (!ch.branch) continue;
      const reqs: ChainCodexRequirement[] = ch.branch.requiresChains.map((id) => ({
        id,
        title: CHAIN_BY_ID[id]?.title ?? id,
        done: Boolean(flags[chainDoneKey(id)]),
      }));
      branches.push({
        chapterIndex: ch.index,
        templateId: ch.branch.templateId,
        title: getTemplate(ch.branch.templateId)?.title ?? ch.branch.templateId,
        requirements: reqs,
        active: reqs.every((r) => r.done),
      });
    }
    const unlocks = CHAINS.filter((c) => (c.requiresChains ?? []).includes(chain.id)).map((c) => c.title);
    return {
      id: chain.id,
      title: chain.title,
      progress,
      total: chain.chapters.length,
      done,
      started: progress > 0 || done,
      locked,
      activeTemplateId,
      activeTitle,
      requirements,
      unlocks,
      branches,
    };
  });
}
