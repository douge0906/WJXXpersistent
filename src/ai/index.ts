// 万劫问仙 · AI 提案入口（P9）
// 对外只暴露提案校验、入池与候选查询；所有提案均为纯数据模板，
// 结算仍由引擎的 applyEffect 白名单与种子 RNG 负责，保证可回放。
export {
  EFFECT_WHITELIST,
  clearProposals,
  findProposal,
  hasProposals,
  isProposalId,
  isRealmEligible,
  proposalCandidates,
  proposalMetaOf,
  proposalSchema,
  pruneProposals,
  saveProposalsToStorage,
  loadProposalsFromStorage,
  hydrateProposals,
  PROPOSAL_STORAGE_KEY,
  registerProposal,
  registeredProposals,
  validateProposal,
  type ProposalIssue,
  type ProposalResult,
  type RegisterOutcome,
} from './proposal';

import { proposalCandidates, registerProposal } from './proposal';

/**
 * 默认内置的示例提案集合（仅用于演示 AI 提案管线与离线玩法）。
 * 它们同样必须通过 validateProposal 校验才会入池；任何字段越界都会被拒绝。
 */
export const SAMPLE_PROPOSALS: unknown[] = [
  {
    id: 'ai_rain_reading',
    category: 'daily',
    title: '雨夜读书',
    text: '檐下夜雨沥沥，你借着微弱灯火翻检旧书，纸页间落出一行批注。',
    weight: 1,
    minRealm: 0,
    maxRealm: 2,
    tags: ['ai'],
    options: [
      {
        id: 'study',
        label: '静心研读',
        hint: '悟性检定，成功修为+8',
        check: { attr: 'comprehension', dc: 45 },
        success: { cultivation: 8, log: '书中批注暗合功法，你略有所得。' },
        failure: { heartDemon: 2, log: '字句艰涩，你只觉心神不宁。' },
      },
      {
        id: 'rest',
        label: '合卷安睡',
        hint: '心境+1',
        success: { attrs: { mood: 1 }, log: '一夜无梦，天明神清。' },
      },
    ],
  },
  {
    id: 'ai_old_bridge',
    category: 'adventure',
    title: '断桥残碑',
    text: '荒野外一座断桥横在枯河上，桥头的残碑被藤蔓半掩，隐约刻着前朝文字。',
    weight: 1,
    minRealm: 1,
    tileTypes: ['wild', 'river', 'secret'],
    tags: ['ai'],
    options: [
      {
        id: 'read',
        label: '拓下碑文',
        hint: '悟性检定，成功修为+10',
        check: { attr: 'comprehension', dc: 55 },
        success: { cultivation: 10, karma: 2, log: '碑文记述前人遗事，你隐隐感到因果牵动。' },
        failure: { hp: -6, log: '藤蔓下有碎石滚落，擦伤了你。' },
      },
      {
        id: 'leave',
        label: '绕桥而行',
        hint: '心境+1',
        success: { attrs: { mood: 1 }, log: '你未作停留，继续赶路。' },
      },
    ],
  },
];

/** 一键装载示例提案（返回成功登记的数量） */
export function loadSampleProposals(): number {
  let n = 0;
  for (const p of SAMPLE_PROPOSALS) {
    const r = registerProposal(p);
    if (r.accepted) n += 1;
  }
  return n;
}

/** 当前提案池的 id 列表（只读） */
export function listProposals(): string[] {
  return proposalCandidates().map((t) => t.id);
}
