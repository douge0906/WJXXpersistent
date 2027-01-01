// 万劫问仙 · 阶段 16：开局随机金手指（六条路线）规则层测试
import { describe, expect, it } from 'vitest';
import { GOLDEN_FINGERS, goldenFingerDef } from '../src/core/constants';
import { createCharacter, rollCharacter } from '../src/core/character';
import { applyEffects, createNewGame } from '../src/core/game';
import { addItem, itemCount } from '../src/core/arts';
import {
  SPACE_GROW_MS,
  bottleRipen,
  claimSystemTask,
  elderConsult,
  fingerCultivationMult,
  fingerGatherBonus,
  fingerStoneMult,
  isPigHidden,
  pigDamageMult,
  pigToggle,
  recordSystemGather,
  recordSystemStones,
  recordSystemVisit,
  signIn,
  spaceHarvest,
  spacePlant,
  spacePlots,
  systemTasks,
} from '../src/core/golden';
import { simulate } from '../src/sim/simulate';
import type { GameState } from '../src/core/types';

function makeState(finger: string, seed = 7): GameState {
  const { state } = createNewGame(rollCharacter(seed), seed);
  state.character.goldenFinger = finger;
  return state;
}

describe('阶段 16 · 金手指目录', () => {
  it('六条路线齐备且各有被动说明', () => {
    expect(GOLDEN_FINGERS.map((f) => f.id)).toEqual(['elder', 'signin', 'bottle', 'space', 'system', 'pig']);
    for (const f of GOLDEN_FINGERS) {
      expect(f.name.length).toBeGreaterThan(0);
      expect(f.desc.length).toBeGreaterThan(0);
      expect(f.passive.length).toBeGreaterThan(0);
    }
    expect(goldenFingerDef('nope')).toBeUndefined();
    expect(goldenFingerDef('elder')?.name).toContain('老爷爷');
  });

  it('创角：rollCharacter 随机抽金手指，createCharacter 缺失时按名号确定性补发', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) {
      const d = rollCharacter(seed);
      expect(GOLDEN_FINGERS.some((f) => f.id === d.goldenFinger)).toBe(true);
      seen.add(d.goldenFinger as string);
    }
    expect(seen.size).toBeGreaterThanOrEqual(4);
    const base = rollCharacter(5);
    const a = createCharacter({ ...base, goldenFinger: undefined });
    const b = createCharacter({ ...base, goldenFinger: undefined });
    expect(GOLDEN_FINGERS.some((f) => f.id === a.goldenFinger)).toBe(true);
    expect(a.goldenFinger).toBe(b.goldenFinger);
  });

  it('创角：小绿瓶路线开局自带阳炎草一株', () => {
    const d = rollCharacter(3);
    d.goldenFinger = 'bottle';
    const { state } = createNewGame(d, 3);
    expect(itemCount(state, 'herb_sun')).toBe(1);
    const d2 = rollCharacter(3);
    d2.goldenFinger = 'elder';
    expect(itemCount(createNewGame(d2, 3).state, 'herb_sun')).toBe(0);
  });
});

describe('阶段 16 · 被动加成', () => {
  it('老爷爷修为×1.15、系统面板灵石×1.15（仅正向）', () => {
    const elder = makeState('elder');
    expect(fingerCultivationMult(elder)).toBeCloseTo(1.15);
    const before = elder.character.cultivation;
    applyEffects(elder, [{ type: 'cultivation', amount: 100 }]);
    expect(elder.character.cultivation - before).toBe(115);
    const sys = makeState('system');
    expect(fingerStoneMult(sys)).toBeCloseTo(1.15);
    const stones = sys.character.spiritStones;
    applyEffects(sys, [{ type: 'spiritStones', amount: 100 }]);
    expect(sys.character.spiritStones - stones).toBe(115);
    const pig = makeState('pig');
    expect(fingerCultivationMult(pig)).toBe(1);
    expect(fingerStoneMult(pig)).toBe(1);
  });

  it('小绿瓶与随身空间采集+1，其余路线无采集加成', () => {
    expect(fingerGatherBonus(makeState('bottle'))).toBe(1);
    expect(fingerGatherBonus(makeState('space'))).toBe(1);
    expect(fingerGatherBonus(makeState('elder'))).toBe(0);
  });

  it('扮猪吃虎：藏锋时伤害×1.3，切换有反馈且非本路线不可用', () => {
    const pig = makeState('pig');
    expect(isPigHidden(pig)).toBe(false);
    expect(pigDamageMult(pig)).toBe(1);
    const on = pigToggle(pig);
    expect(on.ok).toBe(true);
    expect(on.msg).toContain('藏锋');
    expect(isPigHidden(pig)).toBe(true);
    expect(pigDamageMult(pig)).toBeCloseTo(1.3);
    expect(pigToggle(pig).ok).toBe(true);
    expect(pigDamageMult(pig)).toBe(1);
    expect(pigToggle(makeState('elder')).ok).toBe(false);
  });
});

describe('阶段 16 · 主动技能', () => {
  it('老爷爷请教：得修为且有冷却（45 秒内不可再请教）', () => {
    const s = makeState('elder');
    s.playTimeMs = 100000;
    const cult = s.character.cultivation;
    const r1 = elderConsult(s);
    expect(r1.ok).toBe(true);
    expect(s.character.cultivation).toBeGreaterThan(cult);
    expect(elderConsult(s).ok).toBe(false);
    s.playTimeMs += 46000;
    expect(elderConsult(s).ok).toBe(true);
    expect(elderConsult(makeState('pig')).ok).toBe(false);
  });

  it('签到：每日一次，连签奖励递增，第七日额外聚气丹', () => {
    const s = makeState('signin');
    s.playTimeMs = 600000; // 第 2 个游戏日
    const stones = s.character.spiritStones;
    expect(signIn(s).ok).toBe(true);
    expect(s.character.spiritStones).toBeGreaterThan(stones);
    expect(signIn(s).ok).toBe(false); // 同日不可重复
    for (let day = 2; day <= 7; day++) {
      s.playTimeMs = 600000 * day;
      expect(signIn(s).ok).toBe(true);
    }
    expect(itemCount(s, 'pill_qi')).toBeGreaterThanOrEqual(1);
    expect(signIn(makeState('bottle')).ok).toBe(false);
  });

  it('小绿瓶催熟：确定性得灵草，偶尔额外灵晶，且有冷却', () => {
    const s = makeState('bottle');
    s.playTimeMs = 500000;
    const total = () => ['herb_dew', 'herb_fire', 'herb_ice', 'herb_sun'].reduce((n, k) => n + itemCount(s, k), 0);
    const before = total();
    expect(bottleRipen(s).ok).toBe(true);
    expect(total()).toBe(before + 1);
    expect(bottleRipen(s).ok).toBe(false);
    expect(bottleRipen(makeState('space')).ok).toBe(false);
  });

  it('随身空间：播种后需成熟，收获三倍且清空畦田', () => {
    const s = makeState('space');
    s.playTimeMs = 1000000;
    addItem(s, 'herb_dew', 1); // 播种消耗一株灵草
    expect(spacePlant(s, 0, 'herb_dew').ok).toBe(true);
    expect(spaceHarvest(s, 0).ok).toBe(false); // 未成熟
    s.playTimeMs += SPACE_GROW_MS + 1;
    const before = itemCount(s, 'herb_dew');
    const harvest = spaceHarvest(s, 0);
    expect(harvest.ok).toBe(true);
    expect(itemCount(s, 'herb_dew')).toBe(before + 3);
    expect(spacePlots(s)[0].crop).toBeNull();
    expect(spacePlant(makeState('elder'), 0, 'herb_dew').ok).toBe(false);
  });
});

describe('阶段 16 · 系统面板任务', () => {
  it('采集/探索/赚灵石三线任务：达标可领、领后重置', () => {
    const s = makeState('system');
    expect(systemTasks(s)).toHaveLength(3);
    expect(systemTasks(s).every((t) => !t.claimable)).toBe(true);
    recordSystemGather(s, 3);
    recordSystemVisit(s);
    recordSystemVisit(s);
    recordSystemStones(s, 50);
    const tasks = systemTasks(s);
    expect(tasks.every((t) => t.claimable)).toBe(true);
    const stones = s.character.spiritStones;
    const gatherTask = tasks.find((t) => t.id === 'gather');
    expect(gatherTask).toBeTruthy();
    expect(claimSystemTask(s, 'gather').ok).toBe(true);
    expect(s.character.spiritStones).toBe(stones + 30);
    expect(systemTasks(s).find((t) => t.id === 'gather')?.claimable).toBe(false);
    expect(claimSystemTask(s, 'visit').ok).toBe(true);
    expect(itemCount(s, 'pill_heal')).toBeGreaterThanOrEqual(1);
    const cult = s.character.cultivation;
    expect(claimSystemTask(s, 'stones').ok).toBe(true);
    expect(s.character.cultivation).toBeGreaterThan(cult);
  });

  it('applyEffects 正灵石会自动推进系统任务的赚灵石进度', () => {
    const s = makeState('system');
    applyEffects(s, [{ type: 'spiritStones', amount: 100 }]);
    const stonesTask = systemTasks(s).find((t) => t.id === 'stones');
    expect(stonesTask?.claimable).toBe(true);
  });

  it('非系统面板路线：任务不可见但记录不报错', () => {
    const s = makeState('elder');
    expect(() => {
      recordSystemGather(s, 5);
      recordSystemVisit(s);
      recordSystemStones(s, 100);
    }).not.toThrow();
    // applyEffects 推进仅在 system 路线生效（进度在非 system 时恒 0）
    expect(systemTasks(s).find((t) => t.id === 'stones')?.progress ?? 0).toBeLessThan(50);
  });
});

describe('阶段 16 · 模拟器集成', () => {
  it('批量模拟统计金手指使用次数且同参数哈希可复现', async () => {
    const a = await simulate({ games: 20, seed: 20261231 });
    const b = await simulate({ games: 20, seed: 20261231 });
    expect(a.summary.totals.goldenUses).toBeGreaterThan(0);
    expect(a.summary.hash).toBe(b.summary.hash);
    expect(a.summary.totals.goldenUses).toBe(b.summary.totals.goldenUses);
  }, 60000);

  it('背包：催熟/收获/领奖都会写入 inventory 可见变化', () => {
    const s = makeState('space');
    addItem(s, 'herb_fire', 1);
    s.playTimeMs = 2000000;
    expect(spacePlant(s, 1, 'herb_fire').ok).toBe(true);
    s.playTimeMs += SPACE_GROW_MS + 1000;
    expect(spaceHarvest(s, 1).ok).toBe(true);
    expect(itemCount(s, 'herb_fire')).toBe(3);
  });
});
