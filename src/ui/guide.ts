// 万劫问仙 · 新手引导提示（P8）
// 纯函数：根据当前状态给出「下一步该做什么」的一行提示，不阻塞操作、不写入存档。
import type { GameState } from '../core/types';
import { canBreakthrough } from '../core/engine';
import { getRealm } from '../core/constants';

export interface GuideHint {
  text: string;
  /** 高亮级别：gold=重要行动，dim=一般提示 */
  tone: 'gold' | 'dim';
}

export function currentGuideHint(state: GameState): GuideHint | null {
  if (!state || state.dead) return null;
  const c = state.character;

  if (state.phase !== 'playing') return null;

  // 1. 修为已满、有精力 → 引导突破
  if (canBreakthrough(state) && state.energy > 0) {
    const next = getRealm(c.realmId + 1).name;
    return { text: `★ 修为已满：点击右上「冲击${next}」突破境界，突破可增寿元。`, tone: 'gold' };
  }

  // 2. 精力耗尽 → 引导结束本月 / 闭关
  if (state.energy <= 0) {
    return { text: '本月精力已尽：点击「结束本月」进入下月，或「闭关 1 年」快进。', tone: 'gold' };
  }

  // 3. 初次踏上仙途 → 引导打坐
  if (c.age <= 16 && state.month === 1 && state.stats.eventsResolved === 0 && c.realmId === 0 && c.cultivation === 0) {
    return { text: '初入仙途：先点「打坐修炼」积攒修为，每月恢复 3 点精力。', tone: 'gold' };
  }

  // 4. 尚未习得法诀 → 引导坊市
  if ((c.techniques ?? []).length === 0 && c.spiritStones >= 60) {
    return { text: '身有灵石：走到城镇后在左栏打开「坊市」，可购买法诀与灵宝。', tone: 'gold' };
  }

  // 5. 未入宗门且已过初次 → 引导宗门
  if (!c.sectId && c.age >= 17 && state.month >= 3) {
    return { text: '可寻一处宗门地格拜入宗门：领任务、攒贡献、参加大比。', tone: 'dim' };
  }

  // 6. 通用提示
  return { text: '每月 3 点精力：可打坐修炼、外出游历、去城镇坊市或拜访此地人物。', tone: 'dim' };
}
