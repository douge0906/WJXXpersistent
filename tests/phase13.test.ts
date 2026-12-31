import { describe, expect, it } from 'vitest';
import { rollCharacter } from '../src/core/character';
import { createNewGame } from '../src/core/game';
import { loadGameFromSlot, saveGameToSlot, setActiveSlot } from '../src/core/save';
import {
  TELEPORT_BASE_COST,
  TELEPORT_COST_PER_TILE,
  isTeleportActivated,
  teleportCheck,
  teleportCost,
  teleportNodes,
  teleportPois,
  teleportTo,
} from '../src/core/teleport';
import type { GameState } from '../src/core/types';
import { POI_DEFS, generateWorld } from '../src/world/world';
import { simulate } from '../src/sim/simulate';

function draft() {
  const d = rollCharacter(20261231);
  d.name = '传送试炼者';
  return d;
}

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => Array.from(data.keys())[i] ?? null,
    removeItem: (k) => {
      data.delete(k);
    },
    setItem: (k, v) => {
      data.set(k, v);
    },
  };
}

function makeFixture(seed = 20261231): {
  state: GameState;
  world: ReturnType<typeof generateWorld>;
  from: { id: string; name: string; x: number; y: number };
  to: { id: string; name: string; x: number; y: number };
} {
  const { state, world } = createNewGame(draft(), seed);
  state.character.spiritStones = 500;
  const pois = teleportPois(world);
  expect(pois.length).toBeGreaterThanOrEqual(2);
  return { state, world, from: pois[0], to: pois[1] };
}

describe('传送阵互联（阶段 13）', () => {
  it('世界传送阵：每界至少两座，且为可交互的非敌对地标', () => {
    expect(POI_DEFS.teleport.label).toBe('传送阵');
    expect(POI_DEFS.teleport.hostile).toBe(false);
    for (const seed of [1, 20261231, 987654321]) {
      const world = generateWorld(seed, 80, 80);
      const pois = teleportPois(world);
      expect(pois.length).toBeGreaterThanOrEqual(2);
      for (const p of pois) expect(p.kind).toBe('teleport');
    }
  });

  it('激活判定：只有亲身到访（visitedPoiIds 含该阵）才激活', () => {
    const { state, from, to } = makeFixture();
    expect(isTeleportActivated(state, from.id)).toBe(false);
    expect(isTeleportActivated(state, to.id)).toBe(false);
    state.visitedPoiIds.push(from.id);
    expect(isTeleportActivated(state, from.id)).toBe(true);
    expect(isTeleportActivated(state, to.id)).toBe(false);
  });

  it('路费按距离计算：基础 10 灵石，每格 +0.5，四舍五入且不低于基础价', () => {
    expect(TELEPORT_BASE_COST).toBe(10);
    expect(TELEPORT_COST_PER_TILE).toBe(0.5);
    expect(teleportCost({ x: 0, y: 0 }, { x: 0, y: 0 })).toBe(10);
    expect(teleportCost({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(13);
    expect(teleportCost({ x: 10, y: 10 }, { x: 0, y: 10 })).toBe(15);
    expect(teleportCost({ x: 0, y: 0 }, { x: 20, y: 0 })).toBe(20);
    // 距离相同时对称
    expect(teleportCost({ x: 5, y: 7 }, { x: 1, y: 2 })).toBe(
      teleportCost({ x: 1, y: 2 }, { x: 5, y: 7 }),
    );
  });

  it('teleportNodes：列出全部传送阵，标注当前阵、激活状态、距离与路费', () => {
    const { state, world, from, to } = makeFixture();
    state.visitedPoiIds.push(to.id);
    const nodes = teleportNodes(world, state, from.id);
    expect(nodes.length).toBe(teleportPois(world).length);
    const cur = nodes.find((n) => n.id === from.id)!;
    const dst = nodes.find((n) => n.id === to.id)!;
    expect(cur.isCurrent).toBe(true);
    expect(cur.activated).toBe(false);
    expect(cur.distance).toBe(0);
    expect(cur.cost).toBe(TELEPORT_BASE_COST);
    expect(dst.isCurrent).toBe(false);
    expect(dst.activated).toBe(true);
    expect(dst.distance).toBe(Math.hypot(to.x - from.x, to.y - from.y));
    expect(dst.cost).toBe(teleportCost(from, to));
  });

  it('teleportCheck：各种失败原因与成功提示', () => {
    const { state, world, from, to } = makeFixture();
    state.visitedPoiIds.push(from.id);
    // 并非传送阵
    expect(teleportCheck(state, world, 'poi_not_exist', to.id).msg).toBe('此处并无传送阵。');
    expect(teleportCheck(state, world, from.id, 'poi_not_exist').msg).toBe('并无此传送阵。');
    // 同一阵
    expect(teleportCheck(state, world, from.id, from.id).msg).toBe('你已在此阵之中。');
    // 目标未激活
    const notActivated = teleportCheck(state, world, from.id, to.id);
    expect(notActivated.ok).toBe(false);
    expect(notActivated.msg).toBe(`「${to.name}」尚未激活，需亲身到访过此阵方可传送。`);
    // 目标已激活但灵石不足
    state.visitedPoiIds.push(to.id);
    const cost = teleportCost(from, to);
    state.character.spiritStones = cost - 1;
    const poor = teleportCheck(state, world, from.id, to.id);
    expect(poor.ok).toBe(false);
    expect(poor.msg).toBe(`灵石不足：需 ${cost}，现有 ${cost - 1}。`);
    // 灵石足够
    state.character.spiritStones = cost + 5;
    const ok = teleportCheck(state, world, from.id, to.id);
    expect(ok.ok).toBe(true);
    expect(ok.cost).toBe(cost);
    expect(ok.msg).toBe(`可耗 ${cost} 灵石传送至「${to.name}」。`);
  });

  it('teleportTo：扣灵石、移动至目标阵旁、写入见闻记录；失败不扣费不移动', () => {
    const { state, world, from, to } = makeFixture();
    state.visitedPoiIds.push(from.id);
    state.position.x = from.x + 0.5;
    state.position.y = from.y + 0.5;
    const beforeStones = state.character.spiritStones;

    // 未激活失败
    const fail = teleportTo(state, world, from.id, to.id);
    expect(fail.ok).toBe(false);
    expect(state.character.spiritStones).toBe(beforeStones);
    expect(state.position.x).toBe(from.x + 0.5);
    expect(state.position.y).toBe(from.y + 0.5);
    expect(state.journal.length).toBe(0);

    // 激活后成功
    state.visitedPoiIds.push(to.id);
    const cost = teleportCost(from, to);
    const ok = teleportTo(state, world, from.id, to.id);
    expect(ok.ok).toBe(true);
    expect(ok.cost).toBe(cost);
    expect(ok.targetId).toBe(to.id);
    expect(ok.targetName).toBe(to.name);
    expect(state.character.spiritStones).toBe(beforeStones - cost);
    expect(state.position.x).toBe(to.x + 0.5);
    expect(state.position.y).toBe(to.y + 0.5);
    expect(ok.msg).toBe(`于「${from.name}」启阵，耗 ${cost} 灵石，瞬息抵达「${to.name}」。`);
    const last = state.journal[state.journal.length - 1];
    expect(last.title).toBe(`传送至 ${to.name}`);
    expect(last.kind).toBe('explore');
  });

  it('传送阵可双向互通，反复传送逐次扣费', () => {
    const { state, world, from, to } = makeFixture();
    state.visitedPoiIds.push(from.id, to.id);
    const cost = teleportCost(from, to);
    const start = state.character.spiritStones;
    expect(teleportTo(state, world, from.id, to.id).ok).toBe(true);
    expect(teleportTo(state, world, to.id, from.id).ok).toBe(true);
    expect(state.character.spiritStones).toBe(start - cost * 2);
    expect(state.position.x).toBe(from.x + 0.5);
    expect(state.position.y).toBe(from.y + 0.5);
  });

  it('模拟器接入：多局模拟会使用传送阵，统计汇总一致且哈希可复现', async () => {
    const run = await simulate({ games: 3, seed: 20261231, maxSteps: 500 });
    const sum = run.summary.lives.reduce((acc, l) => acc + l.teleports, 0);
    expect(sum).toBe(run.summary.totals.teleports);
    expect(sum).toBeGreaterThan(0);
    const again = await simulate({ games: 3, seed: 20261231, maxSteps: 500 });
    expect(again.summary.hash).toBe(run.summary.hash);
    expect(again.summary.totals.teleports).toBe(run.summary.totals.teleports);
  });

  it('存档读写保留传送阵的激活状态（visitedPoiIds）', () => {
    const store = memoryStorage();
    const prev = globalThis.localStorage;
    Object.defineProperty(globalThis, 'localStorage', { value: store, configurable: true });
    try {
      setActiveSlot(1);
      const { state, world, from, to } = makeFixture(4242);
      state.visitedPoiIds.push(from.id, to.id);
      expect(saveGameToSlot(1, state)).toBe(true);
      const loaded = loadGameFromSlot(1);
      expect(loaded).not.toBeNull();
      expect(isTeleportActivated(loaded!, from.id)).toBe(true);
      expect(isTeleportActivated(loaded!, to.id)).toBe(true);
      state.character.spiritStones = 100;
      const res = teleportTo(loaded!, world, from.id, to.id);
      expect(res.ok).toBe(true);
    } finally {
      Object.defineProperty(globalThis, 'localStorage', { value: prev, configurable: true });
    }
  });
});
