import { describe, it, expect } from 'vitest';
import {
  makeDraft,
  startGame,
  joinSect,
  leaveSect,
  promoteSect,
  contributeStones,
  exchangeSectReward,
  listSectTasks,
  acceptSectTask,
  doSectTask,
  enterGrandExam,
  autoCombat,
  sectExchangeEntries,
} from '../src/core/engine';
import { SECTS, SECT_TASKS, GRAND_EXAM, SECT_BY_ID, SECT_TASK_BY_ID } from '../src/content/sects';
import { canJoinSect, sectSummary, activeSectTask, updateSectMonthly, defaultSectState } from '../src/core/sect';
import { serializeSave, parseSave, migrateV6 } from '../src/core/save';
import { SAVE_VERSION } from '../src/core/constants';
import { weightedCandidates } from '../src/core/storyteller';
import type { GameState } from '../src/core/types';

function freshGame(seed = 12345): GameState {
  const { draft, counter } = makeDraft(seed, 0);
  return startGame(seed, counter, draft);
}

/** 找到一个指定地格类型的格子 id */
function tileIdOfType(state: GameState, type: string): number {
  const t = state.world.find((w) => w.type === type);
  return t ? t.id : state.pos;
}

/** 把玩家放到该宗门山门并满足入宗条件 */
function readyToJoin(seed = 12345, sectId = 'sanxiu'): GameState {
  const base = freshGame(seed);
  const s: GameState = {
    ...base,
    character: {
      ...base.character,
      realmId: 1,
      cultivation: 0,
      spiritStones: 100,
      attributes: { ...base.character.attributes, comprehension: 60, physique: 60, luck: 60, mood: 60 },
    },
  };
  const def = SECT_BY_ID[sectId];
  const hall = def?.hallTiles[0] ?? 'sect';
  return { ...s, pos: tileIdOfType(s, hall) };
}

describe('sect · 数据合法性', () => {
  it('5 个宗门，等级/门槛/兑换齐全', () => {
    expect(SECTS.length).toBe(5);
    for (const s of SECTS) {
      expect(s.ranks.length).toBe(6);
      expect(s.rankRequirements.length).toBe(5);
      for (let i = 1; i < s.rankRequirements.length; i++) {
        expect(s.rankRequirements[i], s.id).toBeGreaterThan(s.rankRequirements[i - 1]);
      }
      expect(s.exchange.length, s.id).toBeGreaterThan(0);
      for (const e of s.exchange) expect(e.cost, `${s.id}.${e.id}`).toBeGreaterThan(0);
    }
  });

  it('宗门任务定义齐全、贡献与条件合法', () => {
    expect(SECT_TASKS.length).toBeGreaterThanOrEqual(5);
    for (const t of SECT_TASKS) {
      expect(t.name).toBeTruthy();
      expect(t.description).toBeTruthy();
      expect(t.success.contribution).toBeGreaterThan(0);
      expect(t.failure.contribution).toBeGreaterThanOrEqual(0);
      if (t.kind === 'combat') expect(t.enemy).toBeTruthy();
      if (t.kind === 'check') {
        expect(t.check).toBeTruthy();
        expect(t.check!.dc).toBeGreaterThan(0);
        expect(t.check!.dc).toBeLessThanOrEqual(100);
      }
    }
  });
});

describe('sect · 入宗与退出', () => {
  it('满足条件可在山门加入宗门，获得入门奖励', () => {
    const s = readyToJoin(12345, 'qingyun');
    expect(canJoinSect(s, 'qingyun').ok).toBe(true);
    const after = joinSect(s, 'qingyun');
    expect(after.character.sectId).toBe('qingyun');
    expect(after.character.sectRank).toBe(0);
    expect(after.character.techniques).toContain('tech_sword_qi');
    expect(after.character.spiritStones).toBe(110);
    expect(after.energy).toBe(s.energy - 1);
    expect(after.stats.sectJoined).toBe(1);
  });

  it('不在山门地格不能加入', () => {
    const s = readyToJoin(12345, 'qingyun');
    const town = tileIdOfType(s, 'town');
    const moved = { ...s, pos: town };
    // 若 town 恰好不在 sect hallTiles，则不可加入
    const after = joinSect(moved, 'qingyun');
    if (town !== s.pos) expect(after.character.sectId).toBeNull();
  });

  it('已有宗门不可重复加入；退出后可再加入', () => {
    const s = joinSect(readyToJoin(), 'sanxiu');
    expect(joinSect(s, 'sanxiu').character.sectId).toBe('sanxiu');
    const left = leaveSect(s);
    expect(left.character.sectId).toBeNull();
    expect(left.character.sectContribution).toBe(0);
    expect(left.stats.sectLeft).toBe(1);
    const rejoined = joinSect(left, 'sanxiu');
    expect(rejoined.character.sectId).toBe('sanxiu');
  });

  it('境界/属性不满足不可加入青云宗', () => {
    const s = freshGame();
    expect(canJoinSect(s, 'qingyun').ok).toBe(false);
    const after = joinSect(s, 'qingyun');
    expect(after.character.sectId).toBeNull();
  });
});

describe('sect · 贡献与晋升', () => {
  it('捐献灵石获得贡献，10 灵石 = 5 贡献', () => {
    const s = joinSect(readyToJoin(), 'sanxiu');
    const before = s.character.spiritStones;
    const after = contributeStones(s, 20);
    expect(after.character.spiritStones).toBe(before - 20);
    expect(after.character.sectContribution).toBe(s.character.sectContribution + 10);
  });

  it('贡献达标可晋升，每月限一次，满级后不可再晋升', () => {
    let s = joinSect(readyToJoin(), 'sanxiu');
    s = { ...s, character: { ...s.character, sectContribution: 1000 } };
    s = promoteSect(s);
    expect(s.character.sectRank).toBe(1);
    // 同回合再次晋升被拒
    const again = promoteSect(s);
    expect(again.character.sectRank).toBe(1);
    // 进入下一回合可继续晋升
    const next = { ...s, turn: s.turn + 1 };
    const p2 = promoteSect(next);
    expect(p2.character.sectRank).toBe(2);
  });

  it('记名→外门门槛为 0 可直接晋升；外门→内门需 15 贡献', () => {
    const s = joinSect(readyToJoin(), 'sanxiu');
    const first = promoteSect(s);
    expect(first.character.sectRank).toBe(1);
    // 下一级需 15 贡献，0 贡献被拒
    const nextTurn = { ...first, turn: first.turn + 1 };
    const blocked = promoteSect(nextTurn);
    expect(blocked.character.sectRank).toBe(1);
  });

  it('贡献可兑换法诀/丹药/灵石', () => {
    let s = joinSect(readyToJoin(), 'sanxiu');
    s = { ...s, character: { ...s.character, sectContribution: 200 } };
    const entries = sectExchangeEntries(s);
    expect(entries.length).toBeGreaterThan(0);
    const stonesEntry = entries.find((e) => e.entry.kind === 'stones')!;
    const beforeStones = s.character.spiritStones;
    const after = exchangeSectReward(s, stonesEntry.entry.id);
    expect(after.character.spiritStones).toBe(beforeStones + (stonesEntry.entry.stones ?? 0));
    expect(after.character.sectContribution).toBe(200 - stonesEntry.entry.cost);
  });
});

describe('sect · 任务', () => {
  it('可接取任务，完成检定任务结算贡献', () => {
    const s = joinSect(readyToJoin(), 'sanxiu');
    const tasks = listSectTasks(s);
    expect(tasks.length).toBeGreaterThan(0);
    const def = SECT_TASK_BY_ID['task_errand'];
    let cur = acceptSectTask(s, def.id);
    expect(cur.character.sectId).toBe('sanxiu');
    expect(activeSectTask(cur)).toBeTruthy();
    // 已接取后不可再接
    expect(acceptSectTask(cur, def.id)).toBe(cur);
    const beforeContrib = cur.character.sectContribution;
    const done = doSectTask(cur);
    expect(done.character.sectContribution).toBeGreaterThanOrEqual(beforeContrib);
    expect(done.stats.sectTasks).toBe(1);
    expect(activeSectTask(done)).toBeNull();
    // 任务冷却中不可立刻再接
    expect(listSectTasks(done).length).toBe(0);
  });

  it('战斗任务进入战斗，结束后结算', () => {
    const s = joinSect(readyToJoin(), 'sanxiu');
    let cur = acceptSectTask(s, 'task_patrol');
    cur = doSectTask(cur);
    expect(cur.phase).toBe('combat');
    let guard = 0;
    while (cur.phase === 'combat' && guard < 50) {
      cur = autoCombat(cur);
      guard++;
    }
    expect(cur.phase).not.toBe('combat');
    expect(cur.stats.sectTasks).toBe(1);
  });

  it('未入宗不能接任务', () => {
    const s = readyToJoin();
    expect(listSectTasks(s).length).toBe(0);
    expect(acceptSectTask(s, 'task_herbs')).toBe(s);
  });
});

describe('sect · 大比与月度演化', () => {
  it('大比年份触发 examPending，可报名进入战斗', () => {
    let s = joinSect(readyToJoin(), 'sanxiu');
    // 直接把年份设到大比年 1 月，再执行月度更新
    s = { ...s, year: s.sectState.examYear, month: 1, energy: 3 };
    updateSectMonthly(s);
    expect(s.sectState.examPending).toBe(true);
    const beforeEnergy = s.energy;
    const fight = enterGrandExam(s);
    expect(fight.phase).toBe('combat');
    expect(fight.energy).toBe(beforeEnergy - 1);
    expect(fight.pendingCombat?.source).toEqual({ type: 'grandExam' });
  });

  it('大比报名后不可重复报名', () => {
    let s = joinSect(readyToJoin(), 'sanxiu');
    s = { ...s, year: s.sectState.examYear, month: 1, energy: 3 };
    updateSectMonthly(s);
    const fight = enterGrandExam(s);
    expect(enterGrandExam(fight)).toBe(fight);
  });

  it('月度宗门更新给月俸并推进大比周期', () => {
    const s = joinSect(readyToJoin(), 'wanbao');
    s.character.sectRank = 1;
    const before = s.character.sectContribution;
    updateSectMonthly(s);
    expect(s.character.sectContribution).toBe(before + 2);
  });

  it('默认宗门状态确定性', () => {
    const a = defaultSectState(0);
    const b = defaultSectState(0);
    expect(a).toEqual(b);
    expect(a.examYear).toBe(GRAND_EXAM.intervalYears * 12);
  });
});

describe('sect · 存档与导演', () => {
  it('存档往返保留宗门状态', () => {
    const s = joinSect(readyToJoin(), 'sanxiu');
    const raw = serializeSave(s);
    const loaded = parseSave(raw);
    expect(loaded).not.toBeNull();
    expect(loaded!.character.sectId).toBe('sanxiu');
    expect(loaded!.sectState).toBeTruthy();
    expect(loaded!.version).toBe(SAVE_VERSION);
  });

  it('v6 存档迁移到 v7 补全 sectState', () => {
    const old: any = { ...freshGame(), version: 6 };
    delete old.sectState;
    const migrated = migrateV6(old);
    expect(migrated.version).toBe(SAVE_VERSION);
    expect(migrated.sectState).toBeTruthy();
    expect(Array.isArray(migrated.sectState.tasks)).toBe(true);
  });

  it('势力事件进入导演候选，入宗后宗门事件加权', () => {
    const base = readyToJoin();
    const cands = weightedCandidates(base).map((x) => x.t.id);
    expect(cands).toContain('faction_feud');
    expect(cands).toContain('faction_rumor');
    // 未入宗不出现需入宗的宗门任务榜
    expect(cands).not.toContain('sect_mission_board');
    const joined = joinSect(base, 'sanxiu');
    const cands2 = weightedCandidates(joined).map((x) => x.t.id);
    expect(cands2).toContain('sect_mission_board');
    // 已入宗时宗门事件权重应高于未入宗
    const wBefore = weightedCandidates(base).find((x) => x.t.id === 'sect_chore')!.weight;
    const wAfter = weightedCandidates(joined).find((x) => x.t.id === 'sect_chore')!.weight;
    expect(wAfter).toBeGreaterThan(wBefore);
  });

  it('sectSummary 展示信息完整', () => {
    const s = joinSect(readyToJoin(), 'sanxiu');
    const sum = sectSummary(s)!;
    expect(sum.name).toBe('散修联盟');
    expect(sum.rank).toBe('记名弟子');
    expect(sum.next).toBe(0);
    const up = promoteSect(s);
    expect(sectSummary(up)!.next).toBe(15);
  });
});
