import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FX_COLORS, createComboFx, createFx } from '../src/render/fx';

describe('fx · 战斗与环境特效', () => {
  it('每种特效都能创建并在寿命结束后自行结束', () => {
    const kinds = ['slash', 'hit', 'fire', 'water', 'wood', 'metal', 'earth', 'sword', 'talisman', 'heal', 'combo', 'levelup', 'dodge'] as const;
    for (const kind of kinds) {
      const fx = createFx(kind);
      expect(fx.object).toBeInstanceOf(THREE.Object3D);
      expect(fx.maxLife).toBeGreaterThan(0);
      expect(fx.life).toBe(fx.maxLife);
      expect(Object.prototype.hasOwnProperty.call(FX_COLORS, kind)).toBe(true);
      // 推进时间直至结束
      let alive = true;
      let guard = 0;
      while (alive && guard < 400) {
        alive = fx.update(0.016, guard * 0.016);
        guard += 1;
      }
      expect(alive).toBe(false);
      expect(guard).toBeLessThan(400);
      fx.dispose();
    }
  });

  it('组合技特效由符阵、冲击波与粒子三部分组成', () => {
    const group = createComboFx({ x: 3, y: 5 }, 0xff8844);
    const items = group.userData.fxItems as Array<{ update: (dt: number, t: number) => boolean; dispose: () => void }>;
    expect(group).toBeInstanceOf(THREE.Group);
    expect(items.length).toBe(3);
    expect(group.children.length).toBe(3);
    // 推进到全部结束
    let alive = 0;
    for (let i = 0; i < 300; i++) {
      alive = 0;
      for (const it of items) if (it.update(0.016, i * 0.016)) alive += 1;
      if (alive === 0) break;
    }
    expect(alive).toBe(0);
    for (const it of items) it.dispose();
  });
});
