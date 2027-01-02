import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createBuilding, createHouse, createLanternPost } from '../src/render/buildings';
import type { PoiKind } from '../src/world/world';

const KINDS: PoiKind[] = ['village', 'town', 'market', 'sect', 'ruin', 'secret', 'vein', 'den', 'herb', 'shrine', 'teleport'];

function collect(node: THREE.Object3D, out: THREE.Mesh[] = []): THREE.Mesh[] {
  if ((node as THREE.Mesh).isMesh) out.push(node as THREE.Mesh);
  node.children.forEach((c) => collect(c, out));
  return out;
}

describe('阶段32 · 地标建筑造型深化', () => {
  it('全部 11 类地标建筑都有实体网格', () => {
    for (const kind of KINDS) {
      const g = createBuilding(kind, 0x8a6a4a);
      expect(collect(g).length).toBeGreaterThan(0);
    }
  });

  it('民居新增台基、屋檐压边与宝顶，网格数显著多于旧版', () => {
    const house = createHouse(1.2, 1, 1.1, 0xb0a090, 0x5a3a2a);
    expect(collect(house).length).toBeGreaterThanOrEqual(12);
  });

  it('石灯笼带基座与灯罩', () => {
    const lamp = createLanternPost();
    expect(collect(lamp).length).toBeGreaterThanOrEqual(5);
  });

  it('传送阵带自转符环与悬浮灵晶', () => {
    const g = createBuilding('teleport', 0x4a6ab0);
    const meshes = collect(g);
    const spinners = meshes.filter((m) => Number(m.userData.spin ?? 0) !== 0);
    const bobbers = meshes.filter((m) => Number(m.userData.bob ?? 0) !== 0);
    expect(spinners.length).toBe(2);
    expect(spinners.every((m) => m.userData.spinAxis === 'z')).toBe(true);
    expect(bobbers.length).toBe(1);
  });

  it('秘境带双层自转符环与悬浮灵核；灵脉带悬浮灵晶', () => {
    const secret = createBuilding('secret', 0x8a6ad8);
    const sMeshes = collect(secret);
    expect(sMeshes.filter((m) => Number(m.userData.spin ?? 0) !== 0).length).toBe(2);
    expect(sMeshes.filter((m) => Number(m.userData.bob ?? 0) !== 0).length).toBeGreaterThanOrEqual(1);
    const vein = createBuilding('vein', 0x4a8a8a);
    expect(collect(vein).some((m) => Number(m.userData.bob ?? 0) !== 0)).toBe(true);
  });

  it('宗门山门含重檐屋顶、匾额与火盆，规模大于旧版', () => {
    const g = createBuilding('sect', 0x3a4a7a);
    expect(collect(g).length).toBeGreaterThanOrEqual(25);
  });

  it('城镇楼阁为三层收分造型', () => {
    const g = createBuilding('town', 0x7a6a5a);
    expect(collect(g).length).toBeGreaterThanOrEqual(30);
  });
});
