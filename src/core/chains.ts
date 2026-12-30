// 万劫问仙 · 事件链（Event Chains）
// 多章节连续剧情：模板带 chainId / chainChapter，角色 flags 记录链进度（chain:<id>）。
// 规则层完全确定性：链状态只经 flags 与 cloneState 深拷贝，不触碰全局 RNG。

export interface ChainChapter {
  /** 该章节对应的事件模板 id */
  templateId: string;
  /** 章节序号（从 1 开始，递增） */
  index: number;
  /** 完成本章后进入的下一章模板 id（null 表示链结束） */
  nextTemplateId?: string;
  /** 链在完成本章后收尾（写入 chain:<id>:done） */
  finish?: boolean;
}

export interface ChainDefinition {
  id: string;
  title: string;
  /** 链间因果（P25）：需先完结这些链，本链第一章才会进入抽取池；缺省表示无前置 */
  requiresChains?: string[];
  chapters: ChainChapter[];
}

/** 事件链定义（顺序即章节顺序） */
export const CHAINS: ChainDefinition[] = [
  {
    id: 'ancient_tomb',
    title: '古墓疑云',
    chapters: [
      { templateId: 'chain_tomb_1', index: 1, nextTemplateId: 'chain_tomb_2' },
      { templateId: 'chain_tomb_2', index: 2, nextTemplateId: 'chain_tomb_3' },
      { templateId: 'chain_tomb_3', index: 3, finish: true },
    ],
  },
  {
    id: 'merchant_caravan',
    title: '商队疑云',
    chapters: [
      { templateId: 'chain_caravan_1', index: 1, nextTemplateId: 'chain_caravan_2' },
      { templateId: 'chain_caravan_2', index: 2, nextTemplateId: 'chain_caravan_3' },
      { templateId: 'chain_caravan_3', index: 3, finish: true },
    ],
  },
  {
    id: 'heart_demon',
    title: '心魔三问',
    chapters: [
      { templateId: 'chain_heart_1', index: 1, nextTemplateId: 'chain_heart_2' },
      { templateId: 'chain_heart_2', index: 2, nextTemplateId: 'chain_heart_3' },
      { templateId: 'chain_heart_3', index: 3, finish: true },
    ],
  },
  {
    id: 'sect_intrigue',
    title: '宗门暗流',
    chapters: [
      { templateId: 'chain_sect_1', index: 1, nextTemplateId: 'chain_sect_2' },
      { templateId: 'chain_sect_2', index: 2, nextTemplateId: 'chain_sect_3' },
      { templateId: 'chain_sect_3', index: 3, finish: true },
    ],
  },
  {
    id: 'star_ruin',
    title: '星陨遗迹',
    chapters: [
      { templateId: 'chain_star_1', index: 1, nextTemplateId: 'chain_star_2' },
      { templateId: 'chain_star_2', index: 2, nextTemplateId: 'chain_star_3' },
      { templateId: 'chain_star_3', index: 3, finish: true },
    ],
  },
  {
    id: 'forgotten_ferry',
    title: '忘川夜渡',
    chapters: [
      { templateId: 'chain_ferry_1', index: 1, nextTemplateId: 'chain_ferry_2' },
      { templateId: 'chain_ferry_2', index: 2, nextTemplateId: 'chain_ferry_3' },
      { templateId: 'chain_ferry_3', index: 3, finish: true },
    ],
  },
  {
    id: 'celestial_gate',
    title: '星门·问天',
    requiresChains: ['star_ruin', 'forgotten_ferry'],
    chapters: [
      { templateId: 'chain_gate_1', index: 1, nextTemplateId: 'chain_gate_2' },
      { templateId: 'chain_gate_2', index: 2, nextTemplateId: 'chain_gate_3' },
      { templateId: 'chain_gate_3', index: 3, finish: true },
    ],
  },
];

export const CHAIN_BY_ID: Record<string, ChainDefinition> = Object.fromEntries(
  CHAINS.map((c) => [c.id, c]),
);

/** 全部链模板 id 集合 */
export const CHAIN_TEMPLATE_IDS: Set<string> = new Set(
  CHAINS.flatMap((c) => c.chapters.map((ch) => ch.templateId)),
);

/** 链进度标记键 */
export function chainProgressKey(chainId: string): string {
  return `chain:${chainId}`;
}

/** 链完成标记键 */
export function chainDoneKey(chainId: string): string {
  return `chain:${chainId}:done`;
}

/** 模板所属链与章节（按 templateId 反查，未找到返回 null） */
export function chainOfTemplate(templateId: string): { chain: ChainDefinition; chapter: ChainChapter } | null {
  for (const chain of CHAINS) {
    const chapter = chain.chapters.find((ch) => ch.templateId === templateId);
    if (chapter) return { chain, chapter };
  }
  return null;
}

/**
 * 当前状态应激活的链模板（下一章节）。
 * 规则：起始章节（index 1）只在链尚未开始时自动可抽；
 * 后续章节仅当前一章节已完成（flags[chainProgressKey] === index-1 或更高）时激活。
 */
export function activeChainTemplateIds(flags: Record<string, boolean | number | string>): Set<string> {
  const out = new Set<string>();
  for (const chain of CHAINS) {
    if (flags[chainDoneKey(chain.id)]) continue;
    const raw = flags[chainProgressKey(chain.id)];
    const progress = typeof raw === 'number' ? raw : 0;
    // P25 链间因果：尚未起步且前置链未全部完结时，整条链保持锁定
    if (progress === 0 && !chainRequiresMet(chain.id, flags)) continue;
    for (const ch of chain.chapters) {
      if (ch.index === progress + 1) out.add(ch.templateId);
    }
  }
  return out;
}

/** 链间因果前置：所需链是否全部完结（无前置恒为 true；未知名视为无前置） */
export function chainRequiresMet(chainId: string, flags: Record<string, boolean | number | string>): boolean {
  const chain = CHAIN_BY_ID[chainId];
  if (!chain || !chain.requiresChains || chain.requiresChains.length === 0) return true;
  return chain.requiresChains.every((pre) => Boolean(flags[chainDoneKey(pre)]));
}

/** 某模板当前是否允许被抽取（链模板必须处于激活章节，非链模板恒 true） */
export function templateChainAllowed(
  templateId: string,
  flags: Record<string, boolean | number | string>,
): boolean {
  const info = chainOfTemplate(templateId);
  if (!info) return true;
  if (flags[chainDoneKey(info.chain.id)]) return false;
  const raw = flags[chainProgressKey(info.chain.id)];
  const progress = typeof raw === 'number' ? raw : 0;
  // P25 链间因果：第一章未起步前，前置链未全部完结则不可抽
  if (progress === 0 && !chainRequiresMet(info.chain.id, flags)) return false;
  return info.chapter.index === progress + 1;
}

/**
 * 链模板结算后推进进度（纯函数式修改传入的 flags 对象）。
 * 仅当当前标记尚小于本章序号时推进，避免重复结算或乱序推进。
 * 返回描述文本（可选）。
 */
export function advanceChainOnResolved(
  templateId: string,
  flags: Record<string, boolean | number | string>,
): string | null {
  const info = chainOfTemplate(templateId);
  if (!info) return null;
  const { chain, chapter } = info;
  if (flags[chainDoneKey(chain.id)]) return null;
  const raw = flags[chainProgressKey(chain.id)];
  const progress = typeof raw === 'number' ? raw : 0;
  if (progress >= chapter.index || chapter.index !== progress + 1) return null;
  flags[chainProgressKey(chain.id)] = chapter.index;
  if (chapter.finish) {
    flags[chainDoneKey(chain.id)] = true;
    return `事件链【${chain.title}】圆满结束。`;
  }
  return `事件链【${chain.title}】进入第 ${chapter.index} 章。`;
}

/** 供测试与模拟查看某链是否已完成 */
export function isChainDone(chainId: string, flags: Record<string, boolean | number | string>): boolean {
  return Boolean(flags[chainDoneKey(chainId)]);
}

/** 某链当前已完成的章节数（0..章节总数） */
export function chainProgress(chainId: string, flags: Record<string, boolean | number | string>): number {
  const chain = CHAIN_BY_ID[chainId];
  if (!chain) return 0;
  if (flags[chainDoneKey(chainId)]) return chain.chapters.length;
  const raw = flags[chainProgressKey(chainId)];
  return typeof raw === 'number' ? raw : 0;
}
