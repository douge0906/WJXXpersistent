// 万劫问仙 · 战斗与天气特效（Three.js 粒子/刀光/符阵/天气）
// 所有特效均为瞬时对象，播完自动销毁；统一由 WorldRender 的帧循环更新。
import * as THREE from 'three';

export type FxKind =
  | 'slash'
  | 'hit'
  | 'fire'
  | 'water'
  | 'wood'
  | 'metal'
  | 'earth'
  | 'sword'
  | 'swordTrail'
  | 'swordFly'
  | 'talisman'
  | 'heal'
  | 'combo'
  | 'levelup'
  | 'dodge';

export interface FxItem {
  /** 距离销毁还剩的秒数 */
  life: number;
  maxLife: number;
  /** 每帧更新，返回 false 表示需要移除 */
  update(dt: number, time: number): boolean;
  dispose(): void;
  object: THREE.Object3D;
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/** 刀光：一段弧形的半透明环面，迅速旋转并淡出 */
function makeSlash(color: number): FxItem {
  const group = new THREE.Group();
  const span = Math.PI * 0.85;
  const geo = new THREE.TorusGeometry(1.05, 0.075, 6, 26, span);
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.95,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const arc = new THREE.Mesh(geo, mat);
  arc.rotation.x = -Math.PI / 2;
  arc.rotation.z = -span / 2;
  group.add(arc);
  // 拖尾：第二层更细更淡
  const geo2 = new THREE.TorusGeometry(1.18, 0.04, 5, 22, span * 0.8);
  const mat2 = mat.clone();
  mat2.opacity = 0.55;
  const arc2 = new THREE.Mesh(geo2, mat2);
  arc2.rotation.x = -Math.PI / 2;
  arc2.rotation.z = -span / 2 - 0.1;
  group.add(arc2);
  const life = 0.28;
  return {
    object: group,
    life,
    maxLife: life,
    update(dt, _time) {
      this.life -= dt;
      const k = Math.max(0, this.life / this.maxLife);
      mat.opacity = 0.95 * k;
      mat2.opacity = 0.55 * k;
      group.rotation.y += dt * 7;
      arc.rotation.y += dt * 3;
      arc2.rotation.y -= dt * 2;
      return this.life > 0;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      geo2.dispose();
      mat2.dispose();
    },
  };
}

/** 命中爆散粒子：若干小四面体向外飞散并受重力下落 */
function makeBurst(color: number, count = 12, speed = 5): FxItem {
  const group = new THREE.Group();
  const positions: Array<{ p: THREE.Vector3; v: THREE.Vector3 }> = [];
  const geo = new THREE.TetrahedronGeometry(0.09, 0);
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, depthWrite: false });
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(geo, mat);
    const ang = rand(0, Math.PI * 2);
    const up = rand(0.6, 2.2);
    const sp = rand(speed * 0.4, speed);
    mesh.position.set(0, 0.9, 0);
    group.add(mesh);
    positions.push({
      p: mesh.position,
      v: new THREE.Vector3(Math.cos(ang) * sp, up, Math.sin(ang) * sp),
    });
  }
  const life = 0.6;
  return {
    object: group,
    life,
    maxLife: life,
    update(dt) {
      this.life -= dt;
      const k = Math.max(0, this.life / this.maxLife);
      mat.opacity = k;
      for (const it of positions) {
        it.v.y -= 12 * dt;
        it.p.x += it.v.x * dt;
        it.p.y += it.v.y * dt;
        it.p.z += it.v.z * dt;
        if (it.p.y < 0) it.p.y = 0;
      }
      return this.life > 0;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

/** 上升粒子（治疗/升级）：向上飘散的光点 */
function makeRise(color: number, count = 14, spread = 0.7): FxItem {
  const group = new THREE.Group();
  const geo = new THREE.OctahedronGeometry(0.07, 0);
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const items: Array<{ mesh: THREE.Mesh; vy: number; phase: number }> = [];
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(rand(-spread, spread), rand(0, 0.4), rand(-spread, spread));
    group.add(mesh);
    items.push({ mesh, vy: rand(1.4, 2.6), phase: rand(0, 6) });
  }
  const life = 0.9;
  return {
    object: group,
    life,
    maxLife: life,
    update(dt, time) {
      this.life -= dt;
      const k = Math.max(0, this.life / this.maxLife);
      mat.opacity = k;
      for (const it of items) {
        it.mesh.position.y += it.vy * dt;
        it.mesh.position.x += Math.sin(time * 3 + it.phase) * dt * 0.3;
        it.mesh.rotation.y += dt * 3;
      }
      return this.life > 0;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

/** 地面符阵：旋转的阵法圆环（符箓 / 组合技 / 阵法释放） */
function makeRuneRing(color: number, radius = 2.2): FxItem {
  const group = new THREE.Group();
  const ringGeo = new THREE.RingGeometry(radius * 0.78, radius, 40);
  const ringMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  group.add(ring);

  const innerGeo = new THREE.RingGeometry(radius * 0.35, radius * 0.42, 24);
  const innerMat = ringMat.clone();
  innerMat.opacity = 0.6;
  const inner = new THREE.Mesh(innerGeo, innerMat);
  inner.rotation.x = -Math.PI / 2;
  inner.position.y = 0.06;
  group.add(inner);

  // 八根符柱
  const pillarGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.5, 4);
  const pillarMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8 });
  const pillars: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const p = new THREE.Mesh(pillarGeo, pillarMat);
    p.position.set(Math.cos(a) * radius * 0.9, 0.25, Math.sin(a) * radius * 0.9);
    group.add(p);
    pillars.push(p);
  }
  const life = 0.75;
  return {
    object: group,
    life,
    maxLife: life,
    update(dt) {
      this.life -= dt;
      const k = Math.max(0, this.life / this.maxLife);
      ringMat.opacity = 0.85 * k;
      innerMat.opacity = 0.6 * k;
      pillarMat.opacity = 0.8 * k;
      ring.rotation.z += dt * 2.2;
      inner.rotation.z -= dt * 3.4;
      for (const p of pillars) p.scale.y = 0.5 + k * 1.2;
      group.scale.setScalar(0.85 + (1 - k) * 0.35);
      return this.life > 0;
    },
    dispose() {
      ringGeo.dispose();
      ringMat.dispose();
      innerGeo.dispose();
      innerMat.dispose();
      pillarGeo.dispose();
      pillarMat.dispose();
    },
  };
}

/** 冲击波：快速扩散的地面光环 */
function makeShockwave(color: number, maxRadius = 3): FxItem {
  const geo = new THREE.RingGeometry(0.2, 0.35, 32);
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.08;
  const life = 0.45;
  return {
    object: mesh,
    life,
    maxLife: life,
    update(dt) {
      this.life -= dt;
      const k = Math.max(0, this.life / this.maxLife);
      const s = 1 + (1 - k) * maxRadius;
      mesh.scale.setScalar(s);
      mat.opacity = 0.85 * k;
      return this.life > 0;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

/** 火球/水柱等竖直光柱（术法施放） */
function makeBeam(color: number, height = 2.4): FxItem {
  const geo = new THREE.CylinderGeometry(0.16, 0.34, height, 10, 1, true);
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.7,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = height / 2;
  const life = 0.4;
  return {
    object: mesh,
    life,
    maxLife: life,
    update(dt) {
      this.life -= dt;
      const k = Math.max(0, this.life / this.maxLife);
      mat.opacity = 0.7 * k;
      mesh.scale.y = 0.6 + k * 0.7;
      mesh.scale.x = 0.8 + (1 - k) * 0.9;
      mesh.scale.z = 0.8 + (1 - k) * 0.9;
      return this.life > 0;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

export interface FxPoint {
  x: number;
  y: number;
}

/**
 * 剑光拖尾：从出剑点沿目标方向拉出锥形光带，并伴剑气碎光向前滑行。
 * 坐标为世界平面坐标（WorldRender 会把特效对象挂在原点，不对其再做定位）。
 */
export function createSwordTrail(from: FxPoint, to: FxPoint, color = FX_COLORS.sword): FxItem {
  const dx = to.x - from.x;
  const dz = to.y - from.y;
  const dist = Math.max(0.6, Math.hypot(dx, dz));
  const dirX = dx / dist;
  const dirZ = dz / dist;
  const group = new THREE.Group();
  const y = 1.05;
  const segs = 10;

  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const c = new THREE.Color(color);
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const halfW = (1 - t) * 0.3 + 0.03;
    const cx = from.x + dx * t;
    const cz = from.y + dz * t;
    const ox = -dirZ * halfW;
    const oz = dirX * halfW;
    positions.push(cx - ox, y, cz - oz, cx + ox, y, cz + oz);
    const fade = 1 - t * 0.7;
    colors.push(c.r * fade, c.g * fade, c.b * fade, c.r * fade, c.g * fade, c.b * fade);
    if (i < segs) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const ribbon = new THREE.Mesh(geo, mat);
  group.add(ribbon);
  // 外层柔光：同一光带放大一圈，降低透明度形成剑光晕边
  const haloMat = mat.clone();
  haloMat.opacity = 0.35;
  const halo = new THREE.Mesh(geo, haloMat);
  halo.position.y = 0.02;
  halo.scale.set(1, 1, 1.6);
  group.add(halo);

  // 剑气碎光：沿剑路向前滑行的光点
  const dotGeo = new THREE.OctahedronGeometry(0.08, 0);
  const dotMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const dots: Array<{ mesh: THREE.Mesh; t: number; speed: number }> = [];
  for (let i = 0; i < 7; i++) {
    const mesh = new THREE.Mesh(dotGeo, dotMat);
    const t = i / 7;
    mesh.position.set(from.x + dx * t, y + Math.sin(i * 1.7) * 0.14, from.y + dz * t);
    mesh.scale.setScalar(0.75 + (i % 3) * 0.35);
    group.add(mesh);
    dots.push({ mesh, t, speed: 1.5 + (i % 4) * 0.35 });
  }

  const life = 0.36;
  return {
    object: group,
    life,
    maxLife: life,
    update(dt, _time) {
      this.life -= dt;
      const k = Math.max(0, this.life / this.maxLife);
      mat.opacity = 0.95 * k;
      haloMat.opacity = 0.35 * k;
      dotMat.opacity = 0.95 * k;
      for (const d of dots) {
        d.t = Math.min(1, d.t + dt * d.speed);
        d.mesh.position.x = from.x + dx * d.t;
        d.mesh.position.z = from.y + dz * d.t;
        d.mesh.position.y = y + Math.sin(d.t * 6 + d.t * 3) * 0.16;
      }
      return this.life > 0;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      haloMat.dispose();
      dotGeo.dispose();
      dotMat.dispose();
    },
  };
}

/**
 * 飞剑实体：一柄实体灵剑从施法者飞向目标，旋斩前冲并拖出剑光，
 * 命中瞬间爆发剑芒与碎光。坐标为世界平面坐标。
 */
export function createFlyingSword(
  from: FxPoint,
  to: FxPoint,
  opts?: { scale?: number; color?: number },
): FxItem {
  const color = opts?.color ?? FX_COLORS.swordFly;
  const scale = opts?.scale ?? 1;
  const dx = to.x - from.x;
  const dz = to.y - from.y;
  const dist = Math.max(0.5, Math.hypot(dx, dz));
  const flyTime = Math.min(0.5, Math.max(0.16, dist / 22));
  const burstLife = 0.5;
  const life = flyTime + burstLife;

  const group = new THREE.Group();

  // 实体灵剑（剑尖朝 +Z，随飞行方向旋转）
  const sword = new THREE.Group();
  const bladeGeo = new THREE.ConeGeometry(0.13, 1.25, 4);
  const bladeMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.98,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const blade = new THREE.Mesh(bladeGeo, bladeMat);
  blade.rotation.x = Math.PI / 2;
  blade.position.z = 0.3;
  sword.add(blade);

  const glowGeo = new THREE.ConeGeometry(0.24, 1.55, 4);
  const glowMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const glow = new THREE.Mesh(glowGeo, glowMat);
  glow.rotation.x = Math.PI / 2;
  glow.position.z = 0.3;
  sword.add(glow);

  const guardGeo = new THREE.BoxGeometry(0.55, 0.09, 0.12);
  const guardMat = new THREE.MeshBasicMaterial({ color: 0xf5d27a, transparent: true, opacity: 0.95 });
  const guard = new THREE.Mesh(guardGeo, guardMat);
  guard.position.z = -0.36;
  sword.add(guard);

  const hiltGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.42, 6);
  const hiltMat = new THREE.MeshBasicMaterial({ color: 0x7a4a1e, transparent: true, opacity: 0.95 });
  const hilt = new THREE.Mesh(hiltGeo, hiltMat);
  hilt.rotation.x = Math.PI / 2;
  hilt.position.z = -0.62;
  sword.add(hilt);

  const y = 1.1;
  sword.position.set(from.x, y, from.y);
  sword.rotation.y = Math.atan2(dx, dz);
  sword.scale.setScalar(scale);
  group.add(sword);

  // 飞行拖尾光带（每帧按当前剑位重画）
  const trailSegs = 8;
  const trailGeo = new THREE.BufferGeometry();
  const trailPositions = new Float32Array((trailSegs + 1) * 2 * 3);
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
  const trailIndices: number[] = [];
  for (let i = 0; i < trailSegs; i++) {
    const a = i * 2;
    trailIndices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  trailGeo.setIndex(trailIndices);
  const trailMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.7,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const trail = new THREE.Mesh(trailGeo, trailMat);
  group.add(trail);

  let burst: FxItem | null = null;
  let elapsed = 0;
  let arrived = false;

  const updateTrail = (sx: number, sz: number): void => {
    const ex = sx - from.x;
    const ez = sz - from.y;
    const len = Math.hypot(ex, ez) || 1;
    const nx = -ez / len;
    const nz = ex / len;
    for (let i = 0; i <= trailSegs; i++) {
      const t = i / trailSegs;
      const cx = from.x + ex * t;
      const cz = from.y + ez * t;
      const halfW = t * 0.16 + 0.01;
      const idx = i * 6;
      trailPositions[idx] = cx - nx * halfW;
      trailPositions[idx + 1] = y;
      trailPositions[idx + 2] = cz - nz * halfW;
      trailPositions[idx + 3] = cx + nx * halfW;
      trailPositions[idx + 4] = y;
      trailPositions[idx + 5] = cz + nz * halfW;
    }
    trailGeo.attributes.position.needsUpdate = true;
  };
  updateTrail(from.x, from.y);

  return {
    object: group,
    life,
    maxLife: life,
    update(dt, time) {
      this.life -= dt;
      if (!arrived) {
        elapsed += dt;
        const p = Math.min(1, elapsed / flyTime);
        const eased = 1 - (1 - p) * (1 - p);
        const sx = from.x + dx * eased;
        const sz = from.y + dz * eased;
        sword.position.set(sx, y + Math.sin(p * Math.PI) * 0.18, sz);
        sword.rotation.z = time * 22;
        updateTrail(sx, sz);
        if (p >= 1) {
          arrived = true;
          sword.visible = false;
          trail.visible = false;
          burst = makeBurst(color, 14, 5.2);
          burst.object.position.set(to.x, 0, to.y);
          group.add(burst.object);
        }
      } else if (burst) {
        burst.update(dt, time);
      }
      return this.life > 0;
    },
    dispose() {
      bladeGeo.dispose();
      bladeMat.dispose();
      glowGeo.dispose();
      glowMat.dispose();
      guardGeo.dispose();
      guardMat.dispose();
      hiltGeo.dispose();
      hiltMat.dispose();
      trailGeo.dispose();
      trailMat.dispose();
      burst?.dispose();
    },
  };
}

export const FX_COLORS: Record<FxKind, number> = {
  slash: 0xf5e6b0,
  hit: 0xffd27a,
  fire: 0xff6a3a,
  water: 0x5ab4e8,
  wood: 0x6fcf6a,
  metal: 0xf0e08a,
  earth: 0xc49a5a,
  sword: 0xbfe6ff,
  swordTrail: 0x9fd8ff,
  swordFly: 0xdff2ff,
  talisman: 0xffd65a,
  heal: 0x7be08a,
  combo: 0xffb64a,
  levelup: 0xfff2a8,
  dodge: 0x9fd8ff,
};

/** 生成一个特效（调用方负责加入场景并置位坐标） */
export function createFx(kind: FxKind): FxItem {
  switch (kind) {
    case 'slash':
    case 'sword':
      return makeSlash(FX_COLORS[kind]);
    case 'swordTrail':
      return createSwordTrail({ x: 0, y: 0 }, { x: 0, y: 3 }, FX_COLORS.swordTrail);
    case 'swordFly':
      return createFlyingSword({ x: 0, y: 0 }, { x: 0, y: 3 }, { color: FX_COLORS.swordFly });
    case 'talisman':
    case 'combo':
      return makeRuneRing(FX_COLORS[kind], kind === 'combo' ? 2.8 : 2.2);
    case 'heal':
    case 'levelup':
      return makeRise(FX_COLORS[kind], kind === 'levelup' ? 24 : 14);
    case 'dodge':
      return makeBurst(FX_COLORS[kind], 6, 2.2);
    case 'hit':
      return makeBurst(FX_COLORS.hit, 8, 3.4);
    case 'fire':
    case 'water':
    case 'wood':
    case 'metal':
    case 'earth':
      return makeBeam(FX_COLORS[kind]);
    default:
      return makeBurst(FX_COLORS.hit);
  }
}

/** 组合技特效：符阵 + 冲击波 + 粒子 */
export function createComboFx(point: { x: number; y: number }, elementColor?: number): THREE.Group {
  const group = new THREE.Group();
  const ring = makeRuneRing(elementColor ?? FX_COLORS.combo, 2.6);
  const wave = makeShockwave(elementColor ?? FX_COLORS.combo, 3.2);
  const burst = makeBurst(elementColor ?? FX_COLORS.combo, 18, 6);
  group.add(ring.object, wave.object, burst.object);
  group.position.set(point.x, 0, point.y);
  // 用 userData 存更新函数，交给 WorldRender 统一维护
  group.userData.fxItems = [ring, wave, burst];
  return group;
}
