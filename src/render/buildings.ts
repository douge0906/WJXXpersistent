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

/** 双坡屋顶（用四棱锥表现） */
function addRoof(parent: THREE.Object3D, w: number, d: number, h: number, color: THREE.ColorRepresentation, x: number, y: number, z: number): void {
  const mesh = addCone(parent, Math.max(w, d) * 0.78, h, 4, color, x, y, z);
  mesh.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
}

function house(parent: THREE.Object3D, x: number, z: number, w: number, h: number, d: number, wall: number, roof: number): void {
  addBox(parent, w, h, d, wall, x, h / 2, z);
  addRoof(parent, w * 1.25, d * 1.25, h * 0.75, roof, x, h + h * 0.375, z);
  // 门与窗
  addBox(parent, w * 0.28, h * 0.55, 0.08, 0x3a2a1e, x, h * 0.275, z + d / 2 + 0.02);
  addBox(parent, w * 0.2, h * 0.22, 0.06, 0xe8c86a, x - w * 0.28, h * 0.58, z + d / 2 + 0.02);
  addBox(parent, w * 0.2, h * 0.22, 0.06, 0xe8c86a, x + w * 0.28, h * 0.58, z + d / 2 + 0.02);
}

/** 独立民居（建筑群环路用）：双坡屋顶 + 门窗 */
export function createHouse(w: number, h: number, d: number, wall: number, roof: number): THREE.Group {
  const g = new THREE.Group();
  house(g, 0, 0, w, h, d, wall, roof);
  return g;
}

/** 石灯笼（聚落照明与氛围） */
export function createLanternPost(glow: THREE.ColorRepresentation = 0xe8c86a): THREE.Group {
  const g = new THREE.Group();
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
      // 水井
      addCyl(g, 0.24, 0.26, 0.32, 8, 0x8a8a8a, -0.55, 0.16, 0.85);
      addCyl(g, 0.18, 0.18, 0.04, 8, 0x2e5a7a, -0.55, 0.33, 0.85);
      // 栅栏
      for (let i = 0; i < 4; i++) addBox(g, 0.08, 0.36, 0.08, 0x6a4a32, 0.15 + i * 0.28, 0.18, -0.95);
      break;
    }
    case 'town': {
      house(g, -0.3, 0, 1.7, 1.3, 1.5, color, 0x4a3a4a);
      addBox(g, 0.8, 2.4, 0.8, 0xb0a090, 1.0, 1.2, -0.5);
      addRoof(g, 1.15, 1.15, 0.7, 0x4a3a4a, 1.0, 2.75, -0.5);
      addBox(g, 2.9, 0.25, 0.2, 0x8a7a6a, 0.4, 0.125, 0.95);
      break;
    }
    case 'market': {
      for (const sx of [-0.65, 0.65]) {
        addCyl(g, 0.05, 0.05, 1.1, 6, 0x6a4a32, sx, 0.55, -0.35);
        addCyl(g, 0.05, 0.05, 1.1, 6, 0x6a4a32, sx, 0.55, 0.35);
        addBox(g, 1.0, 0.08, 0.95, sx < 0 ? 0xb0442a : 0x2a6a8a, sx, 1.14, 0);
        addBox(g, 0.85, 0.35, 0.7, 0xa8865a, sx, 0.2, 0);
      }
      addBox(g, 0.08, 1.8, 0.08, 0x4a3a2a, 0, 0.9, -0.7);
      addBox(g, 0.55, 0.4, 0.03, 0xd9b64a, 0.3, 1.55, -0.7);
      break;
    }
    case 'sect': {
      // 山门
      for (const sx of [-0.95, 0.95]) {
        addBox(g, 0.32, 2.6, 0.32, 0xa8a0a0, sx, 1.3, 0);
        addCyl(g, 0.22, 0.24, 0.2, 8, 0x8a7a6a, sx, 0.1, 0);
      }
      addBox(g, 2.6, 0.28, 0.36, color, 0, 2.72, 0);
      addRoof(g, 3.1, 0.9, 0.55, 0x3a4a6a, 0, 3.12, 0);
      addBox(g, 1.05, 0.5, 0.1, 0x2a3a5a, 0, 2.3, 0.2);
      addBox(g, 1.9, 0.12, 0.8, 0xa8a0a0, 0, 0.06, 0.45);
      addBox(g, 1.5, 0.12, 0.8, 0xa8a0a0, 0, 0.18, 0.75);
      break;
    }
    case 'ruin': {
      addBox(g, 2.2, 0.25, 2.2, 0x6a6a6e, 0, 0.125, 0);
      addCyl(g, 0.22, 0.26, 1.7, 8, color, -0.7, 1.0, -0.5);
      addCyl(g, 0.2, 0.24, 1.0, 8, color, 0.55, 0.65, -0.65);
      addCyl(g, 0.24, 0.28, 1.3, 8, color, -0.2, 1.28, 0.65);
      addBox(g, 0.5, 0.3, 0.4, 0x5a5a60, 0.85, 0.15, 0.6);
      addBox(g, 0.35, 0.2, 0.35, 0x5a5a60, 0.1, 0.1, 0.0, { rotY: 0.5 });
      addBox(g, 0.16, 0.1, 0.16, 0x7a7a80, -0.5, 0.05, 0.4, { rotY: 0.9 });
      break;
    }
    case 'secret': {
      addTorus(g, 1.0, 0.12, color, 0, 1.35, 0, 0, color);
      addTorus(g, 0.7, 0.06, 0xd8b4ff, 0, 1.35, 0, 0, 0xb48aff);
      addCyl(g, 1.15, 1.15, 0.08, 24, 0x3a2a5a, 0, 0.04, 0);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        addBox(g, 0.22, 0.3, 0.22, color, Math.cos(a) * 1.6, 0.5 + (i % 2) * 0.4, Math.sin(a) * 1.6, { rotY: a, emissive: color });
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
      break;
    }
    case 'den': {
      addSphere(g, 1.2, 0x4a3a34, 0, 0.55, 0, { scale: [1.25, 0.85, 1.1] });
      addSphere(g, 0.5, 0x120e0c, 0.1, 0.45, 0.9, { scale: [1.1, 1.1, 0.4] });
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
      break;
    }
    case 'shrine': {
      addBox(g, 1.3, 0.2, 1.3, 0x8a8a8a, 0, 0.1, 0);
      addBox(g, 0.95, 0.2, 0.95, 0x9a9a9a, 0, 0.3, 0);
      addBox(g, 0.62, 1.9, 0.26, color, 0, 1.35, 0);
      addBox(g, 0.5, 0.14, 0.2, 0xd9b64a, 0, 1.9, 0.2);
      addBox(g, 0.5, 0.14, 0.2, 0xd9b64a, 0, 1.5, 0.2);
      addCone(g, 0.5, 0.35, 4, 0x5a5a6a, 0, 2.45, 0);
      for (const sx of [-0.65, 0.65]) {
        addBox(g, 0.2, 0.5, 0.2, 0x7a7a7a, sx, 0.45, 0.55);
        addSphere(g, 0.12, 0xe8c86a, sx, 0.75, 0.55, { emissive: 0xe8c86a });
      }
      break;
    }
    case 'teleport': {
      addCyl(g, 1.0, 1.0, 0.1, 24, 0x2a3a6a, 0, 0.05, 0);
      addTorus(g, 0.85, 0.07, 0x6ab4ff, 0, 0.14, 0, Math.PI / 2, 0x4a8ae0);
      addTorus(g, 0.5, 0.05, 0x9ad4ff, 0, 0.4, 0, Math.PI / 2, 0x6ab4ff);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        addBox(g, 0.18, 1.1, 0.18, color, Math.cos(a) * 0.95, 0.55, Math.sin(a) * 0.95);
        addSphere(g, 0.09, 0x9ad4ff, Math.cos(a) * 0.95, 1.18, Math.sin(a) * 0.95, { emissive: 0x6ab4ff });
      }
      addCone(g, 0.22, 0.5, 4, 0x8ad0ff, 0, 0.95, 0, { emissive: 0x5aa8ff });
      break;
    }
    default:
      addBox(g, 1, 1, 1, color, 0, 0.5, 0);
  }
  return g;
}
