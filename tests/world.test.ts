import { describe, it, expect } from 'vitest';
import {
  generateWorld,
  TILE_COUNT,
  WORLD_COLS,
  WORLD_ROWS,
  isAdjacent,
  neighborsOf,
  startPos,
  tileAt,
  tileQiMultiplier,
  eventWeightBias,
  tileLabel,
} from '../src/core/world';
import { makeDraft, startGame, cultivationRate, moveTo, doAction, currentTile } from '../src/core/engine';
import { parseSave, serializeSave, migrateV2 } from '../src/core/save';
import { SAVE_VERSION } from '../src/core/constants';

function freshGame(seed = 12345) {
  const { draft, counter } = makeDraft(seed, 0);
  return startGame(seed, counter, draft);
}

describe('world · 生成', () => {
  it('生成 24 格、同 seed 确定性、不同 seed 不同', () => {
    const a = generateWorld(42);
    const b = generateWorld(42);
    expect(a.length).toBe(TILE_COUNT);
    expect(WORLD_COLS * WORLD_ROWS).toBe(TILE_COUNT);
    expect(a).toEqual(b);
    expect(generateWorld(43)).not.toEqual(a);
    for (const t of a) {
      expect(t.x).toBeGreaterThanOrEqual(0);
      expect(t.x).toBeLessThan(WORLD_COLS);
      expect(t.y).toBeGreaterThanOrEqual(0);
      expect(t.y).toBeLessThan(WORLD_ROWS);
      expect(t.qi).toBeGreaterThanOrEqual(0);
      expect(t.qi).toBeLessThanOrEqual(3);
      expect(t.danger).toBeGreaterThanOrEqual(0);
      expect(t.danger).toBeLessThanOrEqual(3);
    }
  });

  it('每张图至少含城镇、村落、宗门、灵脉、药谷、秘境、河泽、荒山', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const w = generateWorld(seed);
      const types = new Set(w.map((t) => t.type));
      for (const ty of ['town', 'village', 'sect', 'spirit', 'herb', 'secret', 'river', 'wild']) {
        expect(types.has(ty as any)).toBe(true);
      }
      const names = new Set(w.map((t) => t.name));
      expect(names.size).toBe(TILE_COUNT);
    }
  });

  it('出生地是城镇', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const w = generateWorld(seed);
      const p = startPos(w);
      expect(tileAt(w, p)!.type).toBe('town');
    }
  });
});

describe('world · 邻接与灵气', () => {
  it('四邻相邻判定正确，越界返回空', () => {
    const w = generateWorld(7);
    expect(isAdjacent(w, 0, 1)).toBe(true);
    expect(isAdjacent(w, 0, WORLD_COLS)).toBe(true);
    expect(isAdjacent(w, 0, 7)).toBe(false);
    expect(isAdjacent(w, 0, 0)).toBe(false);
    expect(isAdjacent(w, -1, 0)).toBe(false);
    expect(neighborsOf(w, 0).sort()).toEqual([1, WORLD_COLS].sort());
    expect(neighborsOf(w, TILE_COUNT - 1).length).toBe(2);
  });

  it('灵气倍率：0 灵气 ×1，3 灵气 ×1.45', () => {
    const w = generateWorld(7);
    expect(tileQiMultiplier(undefined)).toBe(1);
    expect(tileQiMultiplier({ ...w[0], qi: 0 })).toBe(1);
    expect(tileQiMultiplier({ ...w[0], qi: 3 })).toBeCloseTo(1.45);
  });

  it('事件权重偏向：危险格危机更多，秘境奇遇更多', () => {
    const w = generateWorld(7);
    const safe = { ...w[0], danger: 0 };
    const risky = { ...w[0], danger: 3 };
    expect(eventWeightBias('crisis', risky)).toBeGreaterThan(eventWeightBias('crisis', safe));
    const secret = { ...w[0], type: 'secret' as const };
    expect(eventWeightBias('adventure', secret)).toBeGreaterThan(1);
    expect(tileLabel(secret)).toBe('秘境');
  });
});

describe('world · 与引擎联动', () => {
  it('开局带地图与位置，currentTile 有值', () => {
    const s = freshGame();
    expect(s.world.length).toBe(TILE_COUNT);
    expect(currentTile(s)).toBeDefined();
    expect(currentTile(s)!.type).toBe('town');
  });

  it('移动只允许四邻且耗 1 精力；非法移动原样返回', () => {
    const s = freshGame(999);
    const before = s.energy;
    const n = neighborsOf(s.world, s.pos)[0];
    const moved = moveTo(s, n);
    expect(moved.pos).toBe(n);
    expect(moved.energy).toBe(before - 1);
    // 不可原地
    expect(moveTo(s, s.pos)).toBe(s);
    // 不可跨格
    const far = s.world.find((t) => !isAdjacent(s.world, s.pos, t.id) && t.id !== s.pos)!;
    expect(moveTo(s, far.id)).toBe(s);
    // 精力不足不可移动
    const tired = { ...s, energy: 0 };
    expect(moveTo(tired, n)).toBe(tired);
  });

  it('灵气高的格修炼效率更高', () => {
    const s = freshGame(555);
    // 排除灵气潮汐影响，单看地格基础灵气倍率
    const neutral = { ...s, qiTides: (s.qiTides ?? []).map((t) => ({ ...t, phase: 'normal' as const, intensity: 50 })) };
    const low = s.world.find((t) => t.qi === 0)!;
    const high = s.world.find((t) => t.qi === 3)!;
    const a = cultivationRate({ ...neutral, pos: low.id });
    const b = cultivationRate({ ...neutral, pos: high.id });
    expect(b).toBeGreaterThan(a);
    expect(b / a).toBeCloseTo(1.45, 5);
  });

  it('移动后精力耗尽自动进入下月', () => {
    let s = freshGame(321);
    s.energy = 1;
    const n = neighborsOf(s.world, s.pos)[0];
    const moved = moveTo(s, n);
    expect(moved.month).toBe(2);
  });
});

describe('save · v3 地图迁移', () => {
  it('序列化往返保留世界与位置', () => {
    const s = freshGame(2024);
    const back = parseSave(serializeSave(s));
    expect(back).not.toBeNull();
    expect(back!.version).toBe(SAVE_VERSION);
    expect(back!.world.length).toBe(TILE_COUNT);
    expect(back!.pos).toBe(s.pos);
    expect(back!.world).toEqual(s.world);
  });

  it('v2 存档迁移到 v3：按 seed 生成地图', () => {
    const s = freshGame(777);
    const { world: _w, pos: _p, ...old } = s;
    const migrated = migrateV2({ ...old, version: 2 });
    expect(migrated.version).toBe(SAVE_VERSION);
    expect(migrated.world).toEqual(generateWorld(777));
    expect(migrated.pos).toBe(startPos(migrated.world));
  });

  it('缺地图的 v3 存档也能兜底补全', () => {
    const s = freshGame(777);
    const raw = JSON.parse(serializeSave(s));
    delete raw.state.world;
    delete raw.state.pos;
    const back = parseSave(JSON.stringify(raw));
    expect(back).not.toBeNull();
    expect(back!.world.length).toBe(TILE_COUNT);
    expect(typeof back!.pos).toBe('number');
  });
});

describe('world · 事件权重接入', () => {
  it('游历在任意地格都能正常触发事件', () => {
    let s = freshGame(4242);
    let hit = false;
    for (let i = 0; i < 80 && !s.dead; i++) {
      s = doAction(s, 'wander');
      if (s.phase === 'event') {
        hit = true;
        break;
      }
      if (s.energy <= 0) s = doAction(s, 'rest');
    }
    expect(hit).toBe(true);
  });
});
