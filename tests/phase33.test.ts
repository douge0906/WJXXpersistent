import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createCharacterModel, createEnemyModel, createCreatureModel, ENEMY_DEFS } from '../src/render/models';
import { defaultAppearance } from '../src/core/appearance';
import type { EnemyKind } from '../src/core/combat';

function countDeco(group: THREE.Object3D): number {
  let n = 0;
  group.traverse((o) => {
    if (o.name === 'deco') n += 1;
  });
  return n;
}

describe('阶段33 · 敌人造型差异化与鬼修漂浮', () => {
  const humanoids: EnemyKind[] = ['bandit', 'demonCultivator', 'rogue', 'ghost', 'puppet', 'demonLord'];

  it('所有人形敌人都能构建、动画与销毁', () => {
    for (const kind of humanoids) {
      const rig = createEnemyModel(kind);
      expect(rig.height).toBeGreaterThan(1);
      expect(rig.group.children.length).toBeGreaterThan(0);
      expect(() => rig.animate(1.2, true)).not.toThrow();
      expect(() => rig.animate(2.4, false)).not.toThrow();
      expect(() => rig.dispose()).not.toThrow();
    }
  });

  it('每种人形敌人都有专属装饰网格', () => {
    for (const kind of humanoids) {
      const rig = createEnemyModel(kind);
      expect(countDeco(rig.group), kind).toBeGreaterThanOrEqual(2);
    }
  });

  it('玩家模型不带敌人装饰', () => {
    const rig = createCharacterModel(defaultAppearance());
    expect(countDeco(rig.group)).toBe(0);
  });

  it('兽形敌人仍走妖兽模型，不带人形装饰', () => {
    for (const kind of ['wolf', 'tiger', 'serpent'] as const) {
      const rig = createEnemyModel(kind);
      expect(countDeco(rig.group)).toBe(0);
    }
    expect(createCreatureModel('fox').height).toBeGreaterThan(0);
  });

  it('鬼修半透明、带幽光核心，并离地漂浮', () => {
    const rig = createEnemyModel('ghost');
    let translucent = 0;
    let glow = 0;
    rig.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const mat = m as THREE.MeshStandardMaterial;
        if (mat.transparent && mat.opacity < 0.9) translucent += 1;
        if (mat.emissive && mat.emissive.getHex() !== 0) glow += 1;
      }
    });
    expect(translucent).toBeGreaterThan(3);
    expect(glow).toBeGreaterThan(1);
    rig.animate(0, false);
    const y0 = rig.root.position.y;
    rig.animate(0.5, false);
    expect(y0).toBeGreaterThan(0.2);
    expect(rig.root.position.y).toBeGreaterThan(0.2);
  });

  it('魔将披风为双面材质并有角与肩甲', () => {
    const rig = createEnemyModel('demonLord');
    let doubleSided = 0;
    rig.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if ((m as THREE.MeshStandardMaterial).side === THREE.DoubleSide) doubleSided += 1;
      }
    });
    expect(doubleSided).toBeGreaterThan(0);
    expect(countDeco(rig.group)).toBeGreaterThanOrEqual(7);
  });

  it('敌人定义表仍覆盖 9 种敌人', () => {
    expect(Object.keys(ENEMY_DEFS).length).toBe(9);
  });
});
