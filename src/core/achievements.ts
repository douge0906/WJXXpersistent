// 万劫问仙 · 成就与结局线索（P13）
// 全部结算发生在死亡结算时（checkDeath），幂等解锁并奖励传承点；
// 条件只读 GameState/meta，不改游戏状态。
import type { GameState, MetaProgress } from './types';
import { getRealm } from './constants';
import { CHAINS, isChainDone } from './chains';

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  /** 解锁时奖励的传承点 */
  legacyReward: number;
  /** 条件（只读 state/meta） */
  condition: (state: GameState, meta: MetaProgress) => boolean;
}

/** 结局未解锁时的达成线索（提示玩家下一世怎么走） */
export const ENDING_HINTS: Record<string, string> = {
  ascended: '传闻渡劫成功、踏入更高境界者，方能推开天门。',
  demon: '心魔若在生前吞噬道心，死后便难入轮回。',
  slayer: '杀孽太重、心魔缠身至深者，终被怨念索命。',
  karma: '若你欠下太多未了因果、又不曾还清，那些债会找上门来。',
  immortal: '寿元绵长、境界高至一方老祖，可换得长生久视。',
  grandmaster: '开宗立派、境界高至宗师之列，一门香火便是你的名字。',
  nascent: '元婴一成，便是一方大陆的陆地神仙。',
  core: '一粒金丹吞入腹，始知我命不由天。',
  foundation: '道基已立，仙途初启。',
  qi: '引气入体，便已踏入仙途。',
  mortal: '一生未曾引气入体，最终也只是凡尘一梦。',
  partner_soul: '修至筑基以上，若有一人愿与你结为道侣、执手同归。',
  mentor_legacy: '修至筑基以上，若曾拜入一人门下，师恩可铭于后世。',
  sword_immortal: '修至高境，且曾将星陨遗迹的星核炼成星剑，方可以剑问鼎。',
  sect_patriarch: '在宗门中步步晋升至掌门之位，并修至元婴以上。',
};

/** 数值类成就的目标值（用于进度展示） */
export const ACHIEVEMENT_TARGETS: Record<string, number> = {
  event_explorer: 30,
  battle_veteran: 10,
  ending_collector: 5,
};

/** 成就当前进度（数值类返回当前值，其余返回已解锁 0/1） */
export function achievementProgressValue(id: string, state: GameState, meta: MetaProgress): number {
  switch (id) {
    case 'event_explorer':
      return Math.max(state.stats.eventsResolved, meta.achievementProgress[id] ?? 0);
    case 'battle_veteran':
      return Math.max(state.stats.combats, meta.achievementProgress[id] ?? 0);
    case 'ending_collector':
      return Math.max(meta.endings.length, meta.achievementProgress[id] ?? 0);
    default:
      return meta.achievements.includes(id) ? 1 : 0;
  }
}

/** 全部成就定义（按展示顺序） */
export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_life',
    title: '初入红尘',
    description: '走完第一世，无论长短。',
    legacyReward: 2,
    condition: (_s, m) => m.lives >= 1,
  },
  {
    id: 'reach_foundation',
    title: '筑基有成',
    description: '此生修至筑基境。',
    legacyReward: 3,
    condition: (s) => s.character.realmId >= 2,
  },
  {
    id: 'reach_core',
    title: '金丹在腹',
    description: '此生修至结丹境。',
    legacyReward: 5,
    condition: (s) => s.character.realmId >= 3,
  },
  {
    id: 'reach_nascent',
    title: '元婴老祖',
    description: '此生修至元婴境。',
    legacyReward: 8,
    condition: (s) => s.character.realmId >= 4,
  },
  {
    id: 'reach_deity',
    title: '化神登阶',
    description: '此生修至化神境。',
    legacyReward: 12,
    condition: (s) => s.character.realmId >= 5,
  },
  {
    id: 'event_explorer',
    title: '历事百态',
    description: '一世之中累计经历 30 件事件。',
    legacyReward: 3,
    condition: (s) => s.stats.eventsResolved >= 30,
  },
  {
    id: 'battle_veteran',
    title: '身经百战',
    description: '一世之中赢下 10 场战斗。',
    legacyReward: 3,
    condition: (s) => s.stats.combats >= 10,
  },
  {
    id: 'sect_disciple',
    title: '宗门弟子',
    description: '曾拜入一处宗门。',
    legacyReward: 3,
    condition: (s) => s.character.sectId !== null,
  },
  {
    id: 'bond_tied',
    title: '情缘牵绊',
    description: '曾与一人结下师徒或道侣之缘。',
    legacyReward: 4,
    condition: (s) => {
      const bonds = String(s.character.flags['bonds'] ?? '');
      return bonds.includes('"mentor"') || bonds.includes('"partner"') || bonds.includes('"sworn"');
    },
  },
  {
    id: 'ending_collector',
    title: '轮回见证',
    description: '在轮回图鉴中解锁 5 个以上的结局。',
    legacyReward: 10,
    condition: (_s, m) => m.endings.length >= 5,
  },
  {
    id: 'chain_walker',
    title: '因果行者',
    description: '在一世之中走完任一条三章事件链。',
    legacyReward: 6,
    condition: (s) => CHAINS.some((c) => isChainDone(c.id, s.character.flags)),
  },
];

/** 单世结算应解锁的成就（纯函数，返回新数组） */
export function evaluateAchievements(state: GameState, meta: MetaProgress): string[] {
  const out: string[] = [];
  for (const a of ACHIEVEMENTS) {
    try {
      if (a.condition(state, meta)) out.push(a.id);
    } catch {
      /* 条件异常视为未达成 */
    }
  }
  return out;
}

/** 幂等解锁成就并返回新增成就列表与奖励传承点；不直接改动 meta.legacyPoints（由死亡结算统一入账） */
export function unlockAchievements(
  meta: MetaProgress,
  ids: string[],
  state?: GameState,
): { meta: MetaProgress; unlocked: string[]; reward: number } {
  const unlocked = Array.isArray(meta.achievements) ? [...meta.achievements] : [];
  const fresh: string[] = [];
  let reward = 0;
  for (const id of ids) {
    if (unlocked.includes(id)) continue;
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (!def) continue;
    unlocked.push(id);
    fresh.push(id);
    reward += def.legacyReward;
  }
  const progress = { ...(meta.achievementProgress ?? {}) };
  for (const id of fresh) progress[id] = Math.max(1, progress[id] ?? 1);
  if (state) {
    for (const def of ACHIEVEMENTS) {
      if (ACHIEVEMENT_TARGETS[def.id]) {
        progress[def.id] = Math.max(progress[def.id] ?? 0, Math.floor(achievementProgressValue(def.id, state, meta)));
      }
    }
  }
  return {
    meta: {
      ...meta,
      achievements: unlocked,
      achievementProgress: progress,
    },
    unlocked: fresh,
    reward,
  };
}

/** 把当前世的成就进度写入 meta（死亡结算时调用；数值类成就进度取历史最大值） */
export function recordAchievementProgress(meta: MetaProgress, state: GameState): MetaProgress {
  const m = normalizeMetaLite(meta);
  const progress = { ...m.achievementProgress };
  for (const def of ACHIEVEMENTS) {
    if (ACHIEVEMENT_TARGETS[def.id]) {
      const v = achievementProgressValue(def.id, state, m);
      progress[def.id] = Math.max(progress[def.id] ?? 0, Math.floor(v));
    }
  }
  return { ...m, achievementProgress: progress };
}

function normalizeMetaLite(meta: MetaProgress): MetaProgress {
  return {
    ...meta,
    achievements: Array.isArray(meta.achievements) ? [...meta.achievements] : [],
    achievementProgress: { ...(meta.achievementProgress ?? {}) },
  };
}

export function getAchievement(id: string): AchievementDef | undefined {
  return ACHIEVEMENTS.find((a) => a.id === id);
}

/** 成就进度文本（已解锁 / 总数） */
export function achievementSummary(meta: MetaProgress): string {
  const list = Array.isArray(meta.achievements) ? meta.achievements : [];
  const done = ACHIEVEMENTS.filter((a) => list.includes(a.id)).length;
  return `${done}/${ACHIEVEMENTS.length}`;
}

/** 结局线索文本：已解锁返回描述，未解锁返回 hint */
export function endingHintText(endingId: string, unlocked: boolean): string {
  return unlocked ? '' : (ENDING_HINTS[endingId] ?? '尚未窥见其门径。');
}

/** 用于图鉴提示的境界名 */
export function realmNameOf(realmId: number): string {
  return getRealm(realmId).name;
}

/** 本世结束时预计会新解锁的成就 id（供死亡结算预览） */
export function pendingAchievements(state: GameState, meta: MetaProgress): string[] {
  const owned = Array.isArray(meta.achievements) ? meta.achievements : [];
  return evaluateAchievements(state, meta).filter((id) => !owned.includes(id));
}
