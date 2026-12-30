import { describe, expect, it } from 'vitest';
import {
  BIOME_ORDER,
  POI_DEFS,
  biomeAt,
  biomeName,
  findSpawn,
  generateWorld,
  heightAt,
  isWalkable,
  poiAt,
  worldSeedFromString,
} from '../src/world/world';
import { hashString } from '../src/core/rng';

describe('world · 程序化开放世界', () => {
  const world = generateWorld(20261230, 48, 48);

  it('同种子生成完全一致，尺寸与数组长度正确', () => {
    const again = generateWorld(20261230, 48, 48);
    expect(world.width).toBe(48);
    expect(world.height).toBe(48);
    expect(world.biomes.length).toBe(48 * 48);
    expect(world.heights.length).toBe(48 * 48);
    expect(Array.from(again.biomes)).toEqual(Array.from(world.biomes));
    expect(Array.from(again.heights)).toEqual(Array.from(world.heights));
    expect(again.pois.map((p) => `${p.id}:${p.x},${p.y}`)).toEqual(world.pois.map((p) => `${p.id}:${p.x},${p.y}`));
  });

  it('世界边缘是水，出生点位于可行走地面', () => {
    for (let i = 0; i < 48; i++) {
      expect(biomeAt(world, i, 0)).toBe('water');
      expect(biomeAt(world, i, 47)).toBe('water');
      expect(biomeAt(world, 0, i)).toBe('water');
      expect(biomeAt(world, 47, i)).toBe('water');
    }
    const spawn = findSpawn(world);
    expect(isWalkable(world, spawn.x, spawn.y)).toBe(true);
    expect(biomeAt(world, spawn.x, spawn.y)).not.toBe('water');
  });

  it('地标数量合理、种类合法、彼此不重叠且位于可行走格', () => {
    expect(world.pois.length).toBeGreaterThanOrEqual(8);
    const seen = new Set<string>();
    for (const p of world.pois) {
      expect(Object.keys(POI_DEFS)).toContain(p.kind);
      expect(p.name.length).toBeGreaterThan(0);
      expect(isWalkable(world, p.x, p.y)).toBe(true);
      const key = `${p.x},${p.y}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
      expect(poiAt(world, p.x, p.y)?.id).toBe(p.id);
    }
    // 中心区域必有一个非敌对的起始聚落
    expect(world.pois.some((p) => !POI_DEFS[p.kind].hostile)).toBe(true);
  });

  it('高度、生境名、探索标记与字符串种子', () => {
    expect(heightAt(world, 24, 24)).toBeGreaterThan(0);
    for (const b of BIOME_ORDER) expect(biomeName(b).length).toBeGreaterThan(0);
    expect(world.explored.every((v) => v === 0)).toBe(true);
    expect(worldSeedFromString('云台浮岛')).toBe(hashString('云台浮岛'));
    expect(worldSeedFromString('云台浮岛')).toBe(worldSeedFromString('云台浮岛'));
    expect(worldSeedFromString('云台浮岛')).not.toBe(worldSeedFromString('万劫问仙'));
  });

  it('越界访问不抛异常并返回安全值', () => {
    expect(biomeAt(world, -5, -5)).toBe('water');
    expect(isWalkable(world, -5, -5)).toBe(false);
    expect(poiAt(world, 999, 999)).toBeUndefined();
  });
});
