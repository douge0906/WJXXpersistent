// 万劫问仙 · 地标建筑（低多边形半立体 3D）
import * as THREE from 'three';
import { flatMat } from './models';
import type { PoiKind } from '../world/world';

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  color: THREE.ColorRepresentation,
  x: number,
  y: number,
  z: number,
  opts: { emissive?: THREE.ColorRepresentation; rotY?: number } = {},
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), flatMat(color, { emissive: opts.emissive }));
  mesh.position.set(x, y, z);
  if (opts.rotY) mesh.rotation.y = opts.rotY;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addCyl(
  parent: THREE.Object3D,
  rt: number,
  rb: number,
  h: number,
  seg: number,
  color: THREE.ColorRepresentation,
  x: number,
  y: number,
  z: number,
  opts: { emissive?: THREE.ColorRepresentation } = {},
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), flatMat(color, { emissive: opts.emissive }));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addCone(
  parent: THREE.Object3D,
  r: number,
  h: number,
  seg: number,
  color: THREE.ColorRepresentation,
  x: number,
  y: number,
  z: number,
  opts: { rotY?: number; emissive?: THREE.ColorRepresentation } = {},
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), flatMat(color, { emissive: opts.emissive }));
  mesh.position.set(x, y, z);
  mesh.rotation.y = opts.rotY ?? Math.PI / 4;
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function addSphere(
  parent: THREE.Object3D,
  r: number,
  color: THREE.ColorRepresentation,
  x: number,
  y: number,
  z: number,
  opts: { emissive?: THREE.ColorRepresentation; scale?: [number, number, number] } = {},
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), flatMat(color, { emissive: opts.emissive }));
  mesh.position.set(x, y, z);
  if (opts.scale) mesh.scale.set(...opts.scale);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function addTorus(
  parent: THREE.Object3D,
  r: number,
  tube: number,
  color: THREE.ColorRepresentation,
  x: number,
  y: number,
  z: number,
  rotX = Math.PI / 2,
  emissive?: THREE.ColorRepresentation,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 30), flatMat(color, { emissive }));
  mesh.position.set(x, y, z);
  mesh.rotation.x = rotX;
  parent.add(mesh);
  return mesh;
}

function shade(color: THREE.ColorRepresentation, k: number): THREE.Color {
  return new THREE.Color(color).multiplyScalar(k);
}

/** 飞檐屋顶：四棱锥屋面 + 檐口压边 + 可选四角翘檐与金色宝顶 */
function addRoof(
  parent: THREE.Object3D,
  w: number,
  d: number,
  h: number,
  color: THREE.ColorRepresentation,
  x: number,
  y: number,
  z: number,
  opts: { tips?: boolean; finial?: boolean } = {},
): void {
  const mesh = addCone(parent, Math.max(w, d) * 0.78, h, 4, color, x, y, z);
  mesh.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
  // 檐口压边（深色木沿，令屋顶有出檐厚度）
  addBox(parent, w * 1.1, 0.06, d * 1.1, shade(color, 0.72), x, y - h * 0.5, z);
  if (opts.tips) {
    // 四角飞檐翘角
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const tip = addCone(parent, 0.07, 0.32, 4, shade(color, 0.86), x + sx * w * 0.55, y - h * 0.42, z + sz * d * 0.55);
        tip.rotation.z = -sx * 0.55;
        tip.rotation.x = sz * 0.55;
      }
    }
  }
  if (opts.finial) addSphere(parent, 0.07, 0xe8c86a, x, y + h * 0.55 + 0.02, z, { emissive: 0x6a4a12 });
}

function house(parent: THREE.Object3D, x: number, z: number, w: number, h: number, d: number, wall: number, roof: number): void {
  // 石台基
  addBox(parent, w * 1.12, 0.12, d * 1.12, 0x7c7568, x, 0.06, z);
  // 墙体
  addBox(parent, w, h, d, wall, x, h / 2 + 0.12, z);
  // 屋顶（出檐压边 + 金色宝顶）
  addRoof(parent, w * 1.3, d * 1.3, h * 0.82, roof, x, h + h * 0.41 + 0.14, z, { finial: true });
  // 门框 + 门扇 + 台阶
  addBox(parent, w * 0.36, h * 0.66, 0.06, 0x5a4030, x, h * 0.33 + 0.12, z + d / 2 + 0.02);
  addBox(parent, w * 0.26, h * 0.56, 0.08, 0x2e1f15, x, h * 0.28 + 0.12, z + d / 2 + 0.04);
  addBox(parent, w * 0.46, 0.08, 0.24, 0x8f8878, x, 0.04, z + d / 2 + 0.14);
  // 左右窗：木框 + 暖色窗纸 + 十字窗棂
  for (const sx of [-1, 1]) {
    const wx = x + sx * w * 0.3;
    const wy = h * 0.6 + 0.12;
    addBox(parent, w * 0.25, h * 0.3, 0.06, 0x4a3322, wx, wy, z + d / 2 + 0.02);
    addBox(parent, w * 0.19, h * 0.22, 0.07, 0xe8c86a, wx, wy, z + d / 2 + 0.045, { emissive: 0x7a5618 });
    addBox(parent, w * 0.022, h * 0.24, 0.075, 0x4a3322, wx, wy, z + d / 2 + 0.055);
    addBox(parent, w * 0.21, h * 0.024, 0.075, 0x4a3322, wx, wy, z + d / 2 + 0.055);
  }
}

/** 独立民居（建筑群环路用）：台基 + 双坡屋顶 + 门窗窗棂 */
export function createHouse(w: number, h: number, d: number, wall: number, roof: number): THREE.Group {
  const g = new THREE.Group();
  house(g, 0, 0, w, h, d, wall, roof);
  return g;
}

/** 石灯笼（聚落照明与氛围） */
export function createLanternPost(glow: THREE.ColorRepresentation = 0xe8c86a): THREE.Group {
  const g = new THREE.Group();
  addCyl(g, 0.1, 0.13, 0.12, 6, 0x7a7268, 0, 0.06, 0);
  addCyl(g, 0.05, 0.07, 1.15, 6, 0x6a6258, 0, 0.58, 0);
  addBox(g, 0.3, 0.08, 0.3, 0x5a5348, 0, 1.2, 0);
  addBox(g, 0.24, 0.26, 0.24, glow, 0, 1.38, 0, { emissive: glow });
  addRoof(g, 0.44, 0.44, 0.2, 0x4a4238, 0, 1.62, 0);
  return g;
}

export function createBuilding(kind: PoiKind, color: number): THREE.Group {
  const g = new THREE.Group();
  switch (kind) {
    case 'village': {
      house(g, -0.55, -0.35, 1.25, 1.0, 1.1, color, 0x5a3a2a);
      house(g, 0.75, 0.55, 0.95, 0.8, 0.9, 0xcdb48a, 0x6a4230);
      // 水井 + 井亭 + 辘轳
      addCyl(g, 0.3, 0.34, 0.14, 8, 0x8a8a8a, -0.55, 0.07, 0.85);
      addCyl(g, 0.24, 0.26, 0.32, 8, 0x8a8a8a, -0.55, 0.3, 0.85);
      addCyl(g, 0.18, 0.18, 0.04, 8, 0x2e5a7a, -0.55, 0.43, 0.85);
      for (const sx of [-1, 1]) addBox(g, 0.06, 0.78, 0.06, 0x6a4a32, -0.55 + sx * 0.28, 0.42, 0.85);
      addRoof(g, 0.85, 0.85, 0.36, 0x5a3a2a, -0.55, 0.96, 0.85, { finial: true });
      // 栅栏：立柱 + 两道横栏
      for (let i = 0; i < 4; i++) addBox(g, 0.08, 0.36, 0.08, 0x6a4a32, 0.15 + i * 0.28, 0.18, -0.95);
      addBox(g, 1.0, 0.05, 0.05, 0x6a4a32, 0.57, 0.27, -0.95);
      addBox(g, 1.0, 0.05, 0.05, 0x6a4a32, 0.57, 0.13, -0.95);
      break;
    }
    case 'town': {
      house(g, -0.55, 0.1, 1.55, 1.15, 1.35, color, 0x4a3a4a);
      // 三层楼阁：逐层收分，飞檐翘角，金顶
      const tx = 1.0;
      const tz = -0.5;
      addBox(g, 1.05, 0.8, 1.05, 0xb0a090, tx, 0.4, tz);
      addRoof(g, 1.55, 1.55, 0.5, 0x4a3a4a, tx, 1.05, tz, { tips: true });
      addBox(g, 0.8, 0.6, 0.8, 0xa89888, tx, 1.34, tz);
      addRoof(g, 1.2, 1.2, 0.42, 0x4a3a4a, tx, 1.82, tz, { tips: true });
      addBox(g, 0.55, 0.5, 0.55, 0xb0a090, tx, 2.0, tz);
      addRoof(g, 0.9, 0.9, 0.42, 0x4a3a4a, tx, 2.42, tz, { tips: true, finial: true });
      // 楼阁灯窗
      for (const wy of [0.42, 1.36]) addBox(g, 0.2, 0.26, 0.05, 0xe8c86a, tx, wy, tz + 0.55, { emissive: 0x7a5618 });
      // 街沿石栏
      addBox(g, 2.9, 0.25, 0.2, 0x8a7a6a, 0.4, 0.125, 0.95);
      for (let i = 0; i < 5; i++) addBox(g, 0.1, 0.16, 0.14, 0x9a8a78, -0.8 + i * 0.6, 0.33, 0.95);
      break;
    }
    case 'market': {
      for (const sx of [-0.65, 0.65]) {
        const cloth = sx < 0 ? 0xb0442a : 0x2a6a8a;
        for (const px of [-0.44, 0.44]) {
          for (const pz of [-0.36, 0.36]) addCyl(g, 0.04, 0.04, 1.14, 6, 0x6a4a32, sx + px, 0.57, pz);
        }
        // 三色条纹棚布
        for (let k = 0; k < 3; k++) {
          addBox(g, 0.35, 0.06, 0.98, k % 2 === 0 ? cloth : 0xf0e2c4, sx - 0.36 + k * 0.36, 1.16, 0);
        }
        // 摊台 + 货物
        addBox(g, 0.86, 0.34, 0.62, 0xa8865a, sx, 0.2, 0);
        addSphere(g, 0.09, 0xe8c86a, sx - 0.25, 0.43, 0.06, { emissive: 0x6a4a12 });
        addSphere(g, 0.08, 0xb84a3a, sx, 0.42, -0.05);
        addSphere(g, 0.08, 0x5a9a4a, sx + 0.24, 0.42, 0.06);
        // 摊角挂灯
        addSphere(g, 0.08, 0xffd67a, sx - 0.38, 0.98, 0.46, { emissive: 0xffb347 });
        addSphere(g, 0.08, 0xffd67a, sx + 0.38, 0.98, 0.46, { emissive: 0xffb347 });
      }
      // 招牌杆 + 旗幡
      addBox(g, 0.08, 2.0, 0.08, 0x4a3a2a, 0, 1.0, -0.75);
      addBox(g, 0.58, 0.44, 0.03, 0xd9b64a, 0.34, 1.74, -0.75, { emissive: 0x5a441a });
      addBox(g, 0.42, 0.28, 0.035, 0x8a2a1e, 0.34, 1.74, -0.745);
      break;
    }
    case 'sect': {
      // 山门：柱础 + 朱漆门柱 + 匾额 + 重檐飞角
      for (const sx of [-0.95, 0.95]) {
        addCyl(g, 0.26, 0.3, 0.22, 8, 0x8a7a6a, sx, 0.11, 0);
        addBox(g, 0.32, 2.6, 0.32, 0xa8a0a0, sx, 1.4, 0);
        addBox(g, 0.36, 1.5, 0.36, 0x8a2a22, sx, 1.1, 0);
      }
      addBox(g, 2.6, 0.28, 0.36, color, 0, 2.82, 0);
      addRoof(g, 3.3, 1.05, 0.55, 0x3a4a6a, 0, 3.24, 0, { tips: true, finial: true });
      // 匾额：金边框 + 深蓝匾心 + 金文点画
      addBox(g, 1.24, 0.58, 0.08, 0xd9b64a, 0, 2.42, 0.24, { emissive: 0x5a441a });
      addBox(g, 1.08, 0.44, 0.06, 0x22314e, 0, 2.42, 0.29);
      for (const gx2 of [-0.3, 0, 0.3]) addBox(g, 0.16, 0.16, 0.02, 0xe8c86a, gx2, 2.42, 0.33, { emissive: 0x7a5618 });
      // 香炉火盆
      for (const sx of [-1.42, 1.42]) {
        addCyl(g, 0.18, 0.14, 0.36, 8, 0x7a6a4a, sx, 0.18, 0.5);
        addCyl(g, 0.2, 0.2, 0.06, 8, 0x5a4a2a, sx, 0.39, 0.5);
        addSphere(g, 0.09, 0xffb04a, sx, 0.46, 0.5, { emissive: 0xff7a2a });
        addCone(g, 0.07, 0.26, 5, 0xffa040, sx, 0.6, 0.5, { emissive: 0xff6a20 });
      }
      // 石阶
      addBox(g, 2.2, 0.14, 1.0, 0xa8a0a0, 0, 0.07, 0.55);
      addBox(g, 1.9, 0.14, 0.7, 0xa8a0a0, 0, 0.21, 0.45);
      addBox(g, 1.6, 0.14, 0.5, 0xa8a0a0, 0, 0.35, 0.35);
      // 镇门石狮
      for (const sx of [-0.85, 0.85]) {
        addBox(g, 0.26, 0.2, 0.36, 0x9a948a, sx, 0.1, 0.85);
        addBox(g, 0.2, 0.26, 0.26, 0xa8a0a0, sx, 0.33, 0.88);
        addSphere(g, 0.15, 0xa8a0a0, sx, 0.56, 0.92, { scale: [1, 1.1, 1.2] });
      }
      break;
    }
    case 'ruin': {
      addBox(g, 2.3, 0.25, 2.3, 0x6a6a6e, 0, 0.125, 0);
      // 残柱（参差高度）
      const pillars: Array<[number, number, number, number]> = [
        [-0.7, -0.5, 1.7, 0.12],
        [0.55, -0.65, 1.0, -0.15],
        [-0.2, 0.65, 1.3, 0.08],
      ];
      for (const [px, pz, ph, tilt] of pillars) {
        const p = addCyl(g, 0.2, 0.25, ph, 8, color, px, ph / 2 + 0.25, pz);
        p.rotation.z = tilt;
        addBox(g, 0.56, 0.12, 0.56, 0x7a7a80, px, 0.16, pz);
        addSphere(g, 0.12, 0x5a5a60, px + tilt * 0.8, 0.25 + ph, pz, { scale: [1, 0.5, 1] });
      }
      // 断梁与碎石
      addBox(g, 1.15, 0.18, 0.3, 0x6a6a6e, 0.35, 0.92, 0.02, { rotY: 0.45 });
      addBox(g, 0.5, 0.3, 0.4, 0x5a5a60, 0.85, 0.15, 0.6);
      addBox(g, 0.35, 0.2, 0.35, 0x5a5a60, 0.1, 0.1, 0.0, { rotY: 0.5 });
      addBox(g, 0.16, 0.1, 0.16, 0x7a7a80, -0.5, 0.05, 0.4, { rotY: 0.9 });
      // 缓慢旋转的古阵符环
      const rune = addTorus(g, 0.62, 0.035, 0x6ad8d8, 0, 0.3, 0, Math.PI / 2, 0x2a9ab0);
      rune.userData.spin = 0.55;
      rune.userData.spinAxis = 'z';
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.6;
        addBox(g, 0.1, 0.06, 0.1, 0xe8d48a, Math.cos(a) * 0.8, 0.31, Math.sin(a) * 0.8, { emissive: 0x8a7a2a });
      }
      break;
    }
    case 'secret': {
      addCyl(g, 1.15, 1.2, 0.1, 24, 0x3a2a5a, 0, 0.05, 0);
      const ring1 = addTorus(g, 1.0, 0.12, color, 0, 1.35, 0, 0, color);
      ring1.userData.spin = 0.4;
      const ring2 = addTorus(g, 0.7, 0.06, 0xd8b4ff, 0, 1.35, 0, 0, 0xb48aff);
      ring2.userData.spin = -0.75;
      // 中央悬浮灵核
      const core = addSphere(g, 0.22, 0xe2c8ff, 0, 1.35, 0, { emissive: 0x9a6ae8 });
      core.userData.bob = 0.12;
      // 四柱与珠光
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        addBox(g, 0.24, 1.25, 0.24, color, Math.cos(a) * 1.65, 0.62, Math.sin(a) * 1.65, { rotY: a });
        addSphere(g, 0.1, 0xd8b4ff, Math.cos(a) * 1.65, 1.38, Math.sin(a) * 1.65, { emissive: 0xb48aff });
      }
      break;
    }
    case 'vein': {
      addSphere(g, 0.6, 0x6a6a72, 0, 0.25, 0, { scale: [1.2, 0.55, 1.2] });
      const crystalColors = [0x6ad8d8, 0x8ae8f0, 0x4ab8c8];
      const spots: Array<[number, number, number, number]> = [
        [0, 0.8, 0, 0.9],
        [-0.4, 0.55, 0.2, 0.6],
        [0.42, 0.5, -0.15, 0.55],
        [0.1, 0.5, 0.45, 0.5],
        [-0.15, 0.45, -0.45, 0.45],
      ];
      spots.forEach(([x, y, z, h], i) => {
        addCone(g, 0.18 + (i % 2) * 0.05, h, 5, crystalColors[i % 3], x, y, z, { emissive: crystalColors[i % 3] });
      });
      // 悬浮灵晶
      const core = addSphere(g, 0.18, 0x9af4f4, 0, 1.5, 0, { emissive: 0x3ab8c8 });
      core.userData.bob = 0.09;
      break;
    }
    case 'den': {
      addSphere(g, 1.2, 0x4a3a34, 0, 0.55, 0, { scale: [1.25, 0.85, 1.1] });
      addSphere(g, 0.5, 0x120e0c, 0.1, 0.45, 0.9, { scale: [1.1, 1.1, 0.4] });
      // 洞口獠牙状石笋
      for (const sx of [-1, 1]) {
        const fang = addCone(g, 0.1, 0.42, 5, 0xe0d8c8, 0.1 + sx * 0.3, 0.56, 1.02);
        fang.rotation.x = 0.35;
      }
      // 洞中妖瞳
      for (const sx of [-1, 1]) addSphere(g, 0.055, 0xff5a3a, 0.1 + sx * 0.14, 0.52, 1.02, { emissive: 0xff3a1a });
      addCone(g, 0.22, 0.6, 5, 0x6a6a6a, -0.7, 0.3, 0.8);
      addCone(g, 0.18, 0.45, 5, 0x6a6a6a, 0.75, 0.22, 0.7);
      addSphere(g, 0.14, 0xe8e2d4, 0.6, 0.14, 1.15, { scale: [1, 0.7, 1.3] });
      break;
    }
    case 'herb': {
      for (let ix = -1; ix <= 1; ix++) {
        for (let iz = -1; iz <= 1; iz++) {
          addBox(g, 0.5, 0.12, 0.5, ix === 0 && iz === 0 ? 0x6a4a32 : 0x4a3a2a, ix * 0.62, 0.06, iz * 0.62);
          if (!(ix === 0 && iz === 0)) {
            addSphere(g, 0.18, 0x6ab84a, ix * 0.62, 0.24, iz * 0.62, { scale: [1, 0.8, 1] });
            addSphere(g, 0.1, 0xe8d24a, ix * 0.62 + 0.08, 0.36, iz * 0.62 + 0.06);
          }
        }
      }
      // 稻草人
      addBox(g, 0.06, 0.7, 0.06, 0x6a4a32, 0, 0.42, 0);
      addBox(g, 0.56, 0.05, 0.05, 0x6a4a32, 0, 0.6, 0);
      addCone(g, 0.17, 0.22, 6, 0xd9b64a, 0, 0.92, 0);
      addSphere(g, 0.09, 0xe0c8a0, 0, 0.78, 0);
      addBox(g, 0.2, 0.03, 0.03, 0x4a3524, 0, 0.79, 0.09);
      // 木桶
      addCyl(g, 0.16, 0.13, 0.3, 8, 0x7a5a3a, 0.72, 0.15, 0.66);
      break;
    }
    case 'shrine': {
      addBox(g, 1.3, 0.2, 1.3, 0x8a8a8a, 0, 0.1, 0);
      addBox(g, 0.95, 0.2, 0.95, 0x9a9a9a, 0, 0.3, 0);
      addBox(g, 0.62, 1.9, 0.26, color, 0, 1.35, 0);
      addBox(g, 0.5, 0.14, 0.2, 0xd9b64a, 0, 1.9, 0.2);
      addBox(g, 0.5, 0.14, 0.2, 0xd9b64a, 0, 1.5, 0.2);
      addRoof(g, 0.95, 0.62, 0.4, 0x5a5a6a, 0, 2.5, 0, { tips: true, finial: true });
      // 石灯
      for (const sx of [-0.65, 0.65]) {
        addBox(g, 0.2, 0.5, 0.2, 0x7a7a7a, sx, 0.45, 0.55);
        addSphere(g, 0.12, 0xe8c86a, sx, 0.75, 0.55, { emissive: 0xe8c86a });
      }
      // 香炉
      addCyl(g, 0.16, 0.12, 0.22, 8, 0x8a6a2a, 0, 0.53, 0.78);
      addCyl(g, 0.19, 0.19, 0.05, 8, 0x6a4a1a, 0, 0.66, 0.78);
      addSphere(g, 0.05, 0xff8a3a, 0, 0.7, 0.78, { emissive: 0xff6a1a });
      break;
    }
    case 'teleport': {
      addCyl(g, 1.0, 1.0, 0.1, 24, 0x2a3a6a, 0, 0.05, 0);
      const ring1 = addTorus(g, 0.85, 0.07, 0x6ab4ff, 0, 0.14, 0, Math.PI / 2, 0x4a8ae0);
      ring1.userData.spin = 0.5;
      ring1.userData.spinAxis = 'z';
      const ring2 = addTorus(g, 0.5, 0.05, 0x9ad4ff, 0, 0.4, 0, Math.PI / 2, 0x6ab4ff);
      ring2.userData.spin = -0.9;
      ring2.userData.spinAxis = 'z';
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        addBox(g, 0.18, 1.1, 0.18, color, Math.cos(a) * 0.95, 0.55, Math.sin(a) * 0.95);
        addSphere(g, 0.09, 0x9ad4ff, Math.cos(a) * 0.95, 1.18, Math.sin(a) * 0.95, { emissive: 0x6ab4ff });
      }
      const crystal = addCone(g, 0.22, 0.5, 4, 0x8ad0ff, 0, 0.95, 0, { emissive: 0x5aa8ff });
      crystal.userData.bob = 0.1;
      break;
    }
    default:
      addBox(g, 1, 1, 1, color, 0, 0.5, 0);
  }
  return g;
}
