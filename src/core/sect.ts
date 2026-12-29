// 万劫问仙 · 宗门核心逻辑（P6，纯函数；由 engine.ts 暴露状态级接口）
import {
  GRAND_EXAM,
  SECT_BY_ID,
  SECT_TASK_BY_ID,
  type SectDef,
  type SectExchangeEntry,
  type SectTaskDef,
} from '../content/sects';
import { getRealm, MONTHS_PER_YEAR } from './constants';
import { PILL_BY_ID, TECHNIQUE_BY_ID, TREASURE_BY_ID } from '../content/items';
import { factionOf } from './npc';
import { grantTechnique, grantTreasure } from './items';
import type { Character, GameState, SectState } from './types';

/** 每月结束时宗门相关冷却：任务冷却计数、大比年份判定 */
export function defaultSectState(year: number): SectState {
  return {
    tasks: [],
    taskCooldownUntil: 0,
    lastTaskTurn: -999,
    examYear: year + GRAND_EXAM.intervalYears * MONTHS_PER_YEAR,
    examPending: false,
    lastExamResult: '',
    lastExamYear: -1,
    lastPromoteTurn: -1,
  };
}

export function sectOf(sectId: string | null | undefined): SectDef | undefined {
  if (!sectId) return undefined;
  return SECT_BY_ID[sectId];
}

export function sectRankName(sect: SectDef | undefined, rank: number): string {
  if (!sect) return '无';
  return sect.ranks[Math.max(0, Math.min(sect.ranks.length - 1, rank))] ?? sect.ranks[0];
}

/** 当前职位名称 */
export function currentSectRankName(state: GameState): string {
  return sectRankName(sectOf(state.character.sectId), state.character.sectRank);
}

/** 下一级晋升所需贡献（已满级返回 null） */
export function nextRankRequirement(sect: SectDef, rank: number): number | null {
  if (rank >= sect.ranks.length - 1) return null;
  return sect.rankRequirements[rank] ?? 0;
}

/** 入门校验 */
export function canJoinSect(state: GameState, sectId: string): { ok: boolean; reason: string } {
  const sect = sectOf(sectId);
  if (!sect) return { ok: false, reason: '无此宗门' };
  if (state.dead || state.phase === 'dead') return { ok: false, reason: '已身死道消' };
  if (state.character.sectId) return { ok: false, reason: '已有宗门' };
  const c = state.character;
  const req = sect.joinRequirement;
  if (req.minRealm !== undefined && c.realmId < req.minRealm) {
    return { ok: false, reason: `需${getRealm(req.minRealm).name}境` };
  }
  if (req.minAttr) {
    for (const [k, v] of Object.entries(req.minAttr)) {
      if (c.attributes[k as keyof Character['attributes']] < (v as number)) {
        return { ok: false, reason: `属性不足` };
      }
    }
  }
  if (req.minStones !== undefined && c.spiritStones < req.minStones) {
    return { ok: false, reason: '灵石不足' };
  }
  return { ok: true, reason: '' };
}

/** 当前地格是否可申请该宗门（山门 / 城镇等 hallTiles） */
export function canJoinSectHere(state: GameState, sectId: string): boolean {
  const sect = sectOf(sectId);
  if (!sect) return false;
  const tile = state.world?.find((t) => t.id === state.pos);
  if (!tile) return false;
  return sect.hallTiles.includes(tile.type);
}

/** 加入宗门（原地修改 state，不扣精力；返回日志行） */
export function joinSectInPlace(state: GameState, sectId: string): { ok: boolean; reason: string; lines: string[] } {
  const check = canJoinSect(state, sectId);
  if (!check.ok) return { ok: false, reason: check.reason, lines: [] };
  const sect = sectOf(sectId)!;
  const c = state.character;
  c.sectId = sectId;
  c.sectContribution = 0;
  c.sectRank = 0;
  const lines: string[] = [`拜入${sect.name}，成为${sect.ranks[0]}。`];
  if (sect.starterReward?.technique) {
    if (grantTechnique(c, sect.starterReward.technique)) {
      lines.push(`领得入门法诀【${TECHNIQUE_BY_ID[sect.starterReward.technique]?.name ?? sect.starterReward.technique}】。`);
    }
  }
  if (sect.starterReward?.stones) {
    c.spiritStones += sect.starterReward.stones;
    lines.push(`领得入门灵石 ${sect.starterReward.stones}。`);
  }
  const f = factionOf(state.factions, sectId);
  if (f) f.relation = Math.min(100, f.relation + 10);
  state.stats.sectJoined = (state.stats.sectJoined ?? 0) + 1;
  return { ok: true, reason: '', lines };
}

/** 退出宗门（原地修改） */
export function leaveSectInPlace(state: GameState): { ok: boolean; reason: string; lines: string[] } {
  const c = state.character;
  if (!c.sectId) return { ok: false, reason: '尚未入宗', lines: [] };
  const sect = sectOf(c.sectId);
  const f = factionOf(state.factions, c.sectId);
  if (f) f.relation = Math.max(-100, f.relation - 15);
  c.sectId = null;
  c.sectRank = 0;
  c.sectContribution = 0;
  state.stats.sectLeft = (state.stats.sectLeft ?? 0) + 1;
  return { ok: true, reason: '', lines: [`退出${sect?.name ?? '宗门'}，贡献清零。`] };
}

/** 晋升（原地修改）：贡献达到门槛时提升一级；每回合只可晋升一次 */
export function promoteSectInPlace(state: GameState): { ok: boolean; reason: string; lines: string[] } {
  const c = state.character;
  const sect = sectOf(c.sectId);
  if (!sect) return { ok: false, reason: '尚未入宗', lines: [] };
  if (c.sectRank >= sect.ranks.length - 1) return { ok: false, reason: '已是掌门', lines: [] };
  if (state.sectState.lastPromoteTurn === state.turn) return { ok: false, reason: '本月已晋升', lines: [] };
  const need = nextRankRequirement(sect, c.sectRank);
  if (need === null || c.sectContribution < need) {
    return { ok: false, reason: `贡献不足（需 ${need ?? 0}）`, lines: [] };
  }
  c.sectRank += 1;
  state.sectState.lastPromoteTurn = state.turn;
  state.stats.sectPromoted = (state.stats.sectPromoted ?? 0) + 1;
  const rankName = sect.ranks[c.sectRank];
  const lines = [`晋升为${sect.name}${rankName}。`];
  if (c.sectRank === sect.ranks.length - 1) {
    c.attributes.comprehension = Math.min(100, c.attributes.comprehension + 2);
    c.attributes.mood = Math.min(100, c.attributes.mood + 2);
    c.flags['sect_patriarch'] = true; // P21：掌门印记（供「坐镇宗门」结局判定）
    lines.push('执掌宗门，悟性 +2，心境 +2。');
  }
  return { ok: true, reason: '', lines };
}

/** 捐献灵石换贡献（原地修改）：每 10 灵石 = 5 贡献；每次最多 50 灵石 */
export function contributeInPlace(state: GameState, stones: number): { ok: boolean; reason: string; lines: string[] } {
  const c = state.character;
  const sect = sectOf(c.sectId);
  if (!sect) return { ok: false, reason: '尚未入宗', lines: [] };
  if (!Number.isFinite(stones) || stones <= 0) return { ok: false, reason: '数量不合法', lines: [] };
  const actual = Math.min(Math.floor(stones), 50, c.spiritStones);
  if (actual < 10) return { ok: false, reason: '至少捐献 10 灵石', lines: [] };
  const gain = Math.floor(actual / 10) * 5;
  c.spiritStones -= actual;
  c.sectContribution += gain;
  const f = factionOf(state.factions, c.sectId ?? '');
  if (f) f.relation = Math.min(100, f.relation + Math.floor(actual / 20));
  return { ok: true, reason: '', lines: [`捐献 ${actual} 灵石，贡献 +${gain}。`] };
}

/** 贡献兑换：返回可兑换的条目（含职位门槛校验） */
export function canExchange(state: GameState, entry: SectExchangeEntry): { ok: boolean; reason: string; cost: number } {
  const c = state.character;
  const sect = sectOf(c.sectId);
  if (!sect) return { ok: false, reason: '尚未入宗', cost: 0 };
  if ((entry.minRank ?? 0) > c.sectRank) return { ok: false, reason: `需${sect.ranks[entry.minRank ?? 0]}`, cost: entry.cost };
  if (c.sectContribution < entry.cost) return { ok: false, reason: '贡献不足', cost: entry.cost };
  if (entry.kind === 'technique' && entry.itemId && c.techniques.includes(entry.itemId)) return { ok: false, reason: '已拥有', cost: entry.cost };
  if (entry.kind === 'treasure' && entry.itemId && c.treasures.includes(entry.itemId)) return { ok: false, reason: '已拥有', cost: entry.cost };
  return { ok: true, reason: '', cost: entry.cost };
}

export function exchangeInPlace(state: GameState, entryId: string): { ok: boolean; reason: string; lines: string[] } {
  const c = state.character;
  const sect = sectOf(c.sectId);
  if (!sect) return { ok: false, reason: '尚未入宗', lines: [] };
  const entry = sect.exchange.find((e) => e.id === entryId);
  if (!entry) return { ok: false, reason: '无此兑换', lines: [] };
  const check = canExchange(state, entry);
  if (!check.ok) return { ok: false, reason: check.reason, lines: [] };
  c.sectContribution -= check.cost;
  const lines: string[] = [];
  if (entry.kind === 'stones') {
    const n = entry.stones ?? 20;
    c.spiritStones += n;
    lines.push(`以 ${check.cost} 贡献兑换灵石 ${n}。`);
  } else if (entry.kind === 'technique' && entry.itemId) {
    if (grantTechnique(c, entry.itemId)) {
      lines.push(`以 ${check.cost} 贡献兑换法诀【${TECHNIQUE_BY_ID[entry.itemId]?.name ?? entry.itemId}】。`);
    } else {
      c.sectContribution += check.cost;
      return { ok: false, reason: '已拥有', lines: [] };
    }
  } else if (entry.kind === 'treasure' && entry.itemId) {
    if (grantTreasure(c, entry.itemId)) {
      lines.push(`以 ${check.cost} 贡献兑换灵宝【${TREASURE_BY_ID[entry.itemId]?.name ?? entry.itemId}】。`);
    } else {
      c.sectContribution += check.cost;
      return { ok: false, reason: '已拥有', lines: [] };
    }
  } else if (entry.kind === 'pill' && entry.itemId) {
    c.pills[entry.itemId] = (c.pills[entry.itemId] ?? 0) + 1;
    lines.push(`以 ${check.cost} 贡献兑换丹药【${PILL_BY_ID[entry.itemId]?.name ?? entry.itemId}】。`);
  }
  return { ok: true, reason: '', lines };
}

/** 可接取的宗门任务列表（按职位过滤，进行中任务只能 1 个，冷却期内不可接） */
export function availableSectTasks(state: GameState): SectTaskDef[] {
  const c = state.character;
  if (!c.sectId) return [];
  if (state.sectState.tasks.some((t) => t.status === 'active')) return [];
  if (state.sectState.taskCooldownUntil > state.turn) return [];
  return Object.values(SECT_TASK_BY_ID).filter((t) => t.minRank <= c.sectRank);
}

/** 接取任务（原地修改）：耗 1 精力由 engine 处理，这里只改状态 */
export function acceptSectTaskInPlace(state: GameState, templateId: string): { ok: boolean; reason: string; lines: string[] } {
  const c = state.character;
  if (!c.sectId) return { ok: false, reason: '尚未入宗', lines: [] };
  const def = SECT_TASK_BY_ID[templateId];
  if (!def) return { ok: false, reason: '无此任务', lines: [] };
  if (def.minRank > c.sectRank) return { ok: false, reason: '职位不足', lines: [] };
  if (state.sectState.tasks.some((t) => t.status === 'active')) return { ok: false, reason: '已有进行中任务', lines: [] };
  if (state.sectState.taskCooldownUntil > state.turn) return { ok: false, reason: '任务冷却中', lines: [] };
  state.sectState.tasks.push({ id: `${def.id}_${state.turn}`, templateId: def.id, status: 'active', acceptedTurn: state.turn });
  return { ok: true, reason: '', lines: [`接下宗门任务【${def.name}】。`] };
}

/** 当前进行中的任务定义 */
export function activeSectTask(state: GameState): { task: SectState['tasks'][number]; def: SectTaskDef } | null {
  const task = state.sectState.tasks.find((t) => t.status === 'active');
  if (!task) return null;
  const def = SECT_TASK_BY_ID[task.templateId];
  if (!def) return null;
  return { task, def };
}

/** 任务结算的通用应用（贡献/灵石/修为/属性/气血） */
export function applyTaskOutcome(state: GameState, def: SectTaskDef, success: boolean, lines: string[]): void {
  const c = state.character;
  const sect = sectOf(c.sectId);
  const bonus = 1 + c.sectRank * 0.1;
  const out: {
    contribution: number;
    stones?: number;
    cultivation?: number;
    attrs?: Partial<Character['attributes']>;
    mood?: number;
    hp?: number;
  } = success ? def.success : def.failure;
  const contrib = Math.round(out.contribution * (success ? bonus : 1));
  c.sectContribution += contrib;
  lines.push(`贡献 +${contrib}。`);
  if (out.stones) {
    c.spiritStones += out.stones;
    lines.push(`灵石 +${out.stones}。`);
  }
  if (out.cultivation) {
    const need = getRealm(c.realmId).cultivationNeeded;
    c.cultivation = Math.min(need, c.cultivation + out.cultivation);
    lines.push(`修为 +${out.cultivation}。`);
  }
  if (out.attrs) {
    for (const [k, v] of Object.entries(out.attrs)) {
      const key = k as keyof Character['attributes'];
      c.attributes[key] = Math.max(1, Math.min(100, c.attributes[key] + (v as number)));
    }
  }
  if (out.mood) c.attributes.mood = Math.max(1, Math.min(100, c.attributes.mood + out.mood));
  if (out.hp) c.hp = Math.max(1, Math.min(c.maxHp, c.hp + out.hp));
  const active = state.sectState.tasks.find((t) => t.status === 'active');
  if (active) active.status = success ? 'done' : 'failed';
  state.sectState.lastTaskTurn = state.turn;
  state.sectState.taskCooldownUntil = state.turn + 2;
  state.stats.sectTasks = (state.stats.sectTasks ?? 0) + 1;
  if (sect) {
    const f = factionOf(state.factions, sect.id);
    if (f) f.relation = Math.min(100, f.relation + (success ? 2 : -1));
  }
}

/** 大比年判定：返回当前是否可报名大比 */
export function canEnterGrandExam(state: GameState): { ok: boolean; reason: string } {
  const c = state.character;
  if (!c.sectId) return { ok: false, reason: '尚未入宗' };
  if (!state.sectState.examPending) return { ok: false, reason: '非大比之年' };
  if (state.sectState.lastExamYear === state.year) return { ok: false, reason: '本届已参加' };
  if (state.energy < GRAND_EXAM.energyCost) return { ok: false, reason: '精力不足' };
  return { ok: true, reason: '' };
}

/** 大比结算（战斗结束后调用） */
export function applyExamOutcome(state: GameState, won: boolean, lines: string[]): void {
  const c = state.character;
  const sect = sectOf(c.sectId);
  if (!sect) return;
  state.sectState.lastExamYear = state.year;
  state.sectState.examPending = false;
  state.stats.sectExams = (state.stats.sectExams ?? 0) + 1;
  const bonus = 1 + c.sectRank * 0.1;
  if (won) {
    const contrib = Math.round(GRAND_EXAM.winContribution * bonus);
    c.sectContribution += contrib;
    c.spiritStones += GRAND_EXAM.winStones;
    c.attributes.mood = Math.min(100, c.attributes.mood + 3);
    state.stats.examsWon = (state.stats.examsWon ?? 0) + 1;
    state.sectState.lastExamResult = '胜';
    lines.push(`大比夺魁：贡献 +${contrib}，灵石 +${GRAND_EXAM.winStones}，心境 +3。`);
    const f = factionOf(state.factions, sect.id);
    if (f) f.relation = Math.min(100, f.relation + 6);
  } else {
    c.sectContribution += GRAND_EXAM.loseContribution;
    c.hp = Math.max(1, Math.min(c.maxHp, c.hp));
    state.sectState.lastExamResult = '败';
    lines.push(`大比落败：贡献 +${GRAND_EXAM.loseContribution}，气血仅余 1。`);
  }
}

/** 月度宗门更新（在 advanceMonth 中调用，原地修改，确定性） */
export function updateSectMonthly(state: GameState): void {
  const c = state.character;
  const sect = sectOf(c.sectId);
  if (sect) {
    if (sect.monthlyStipend && c.sectRank >= 1) {
      c.sectContribution += sect.monthlyStipend;
    }
    if (c.sectRank >= sect.ranks.length - 1) {
      c.sectContribution += 1;
    }
  }
  // 大比周期：每 10 年一次，在对应年份的 1 月标记 pending
  const ss = state.sectState;
  if (!ss.examPending && state.month === 1 && state.year === ss.examYear) {
    ss.examPending = true;
    if (c.sectId) {
      state.logs.push({
        year: state.year,
        month: state.month,
        age: c.age,
        text: `${sect?.name ?? '宗门'}十年一度大比开启，可前往宗门面板报名。`,
        kind: 'event',
      });
    }
    ss.examYear += GRAND_EXAM.intervalYears;
  }
  if (state.month === 2 && ss.examPending) {
    // 大比只在该年有效：过完 1 月未报名则关闭
    ss.examPending = false;
  }
}

/** 用于展示：宗门对玩家的关系/势力名 */
export function sectSummary(state: GameState): { name: string; rank: string; contribution: number; next: number | null } | null {
  const c = state.character;
  const sect = sectOf(c.sectId);
  if (!sect) return null;
  return {
    name: sect.name,
    rank: sectRankName(sect, c.sectRank),
    contribution: c.sectContribution,
    next: nextRankRequirement(sect, c.sectRank),
  };
}
