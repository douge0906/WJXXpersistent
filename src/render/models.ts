// 万劫问仙 · 半立体 3D 角色 / 妖兽 / 敌人模型（低多边形，Three.js）
import * as THREE from 'three';
import type { Appearance } from '../core/appearance';
import { ELEMENTS, type Element } from '../core/constants';

export interface ModelRig {
  group: THREE.Group;
  /** 内部根节点（负责缩放与起伏动画） */
  root: THREE.Group;
  parts: {
    legL?: THREE.Object3D;
    legR?: THREE.Object3D;
    armL?: THREE.Object3D;
    armR?: THREE.Object3D;
    head?: THREE.Object3D;
    tail?: THREE.Object3D;
    wingL?: THREE.Object3D;
    wingR?: THREE.Object3D;
  };
  /** 身高缩放后的模型总高（世界单位），用于相机/标签定位 */
  height: number;
  animate(time: number, moving: boolean): void;
  dispose(): void;
}

export function flatMat(color: THREE.ColorRepresentation, opts: { emissive?: THREE.ColorRepresentation; opacity?: number } = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.85,
    metalness: 0.04,
    flatShading: true,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissive ? 0.6 : 0,
    transparent: opts.opacity !== undefined,
    opacity: opts.opacity ?? 1,
  });
}

export const ELEMENT_COLORS: Record<Element, string> = {
  metal: '#d9b64a',
  wood: '#5a9a4a',
  water: '#4a8ad0',
  fire: '#d85a3a',
  earth: '#a8864a',
};

function collectMaterials(group: THREE.Object3D): THREE.Material[] {
  const mats: THREE.Material[] = [];
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      const m = mesh.material;
      if (Array.isArray(m)) mats.push(...m);
      else mats.push(m);
    }
  });
  return mats;
}

function disposeGroup(group: THREE.Object3D): void {
  const mats = collectMaterials(group);
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) mesh.geometry.dispose();
  });
  mats.forEach((m) => m.dispose());
}

function limbMesh(w: number, h: number, d: number, material: THREE.Material, pivotY: number): THREE.Group {
  const grp = new THREE.Group();
  grp.position.y = pivotY;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.y = -h * 0.5;
  mesh.castShadow = true;
  grp.add(mesh);
  return grp;
}

export interface CharacterModelOptions {
  sword?: boolean;
  /** 额外元素光环 */
  aura?: boolean;
}

/**
 * 创建玩家/NPC 的人形模型：
 * 支持肤色、脸型、发型、发色、眼色、眼大小、眉粗细、嘴大小、袍色、饰色、身高、体型。
 */
export function createCharacterModel(appearance: Appearance, opts: CharacterModelOptions = {}): ModelRig {
  const group = new THREE.Group();
  const root = new THREE.Group();
  group.add(root);

  const a = appearance;
  const skinMat = flatMat(a.skin);
  const robeMat = flatMat(a.robeColor);
  const accentMat = flatMat(a.accentColor);
  const hairMat = flatMat(a.hairColor);
  const eyeMat = flatMat('#14141c');
  const irisMat = flatMat(a.eyeColor);
  const mouthMat = flatMat('#8a4a4a');

  // 腿
  const legL = limbMesh(0.16, 0.52, 0.17, robeMat, 0.52);
  legL.position.x = -0.12;
  const legR = limbMesh(0.16, 0.52, 0.17, robeMat, 0.52);
  legR.position.x = 0.12;
  root.add(legL, legR);

  // 下摆（长袍）
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.38, 0.58, 8), robeMat);
  skirt.position.y = 0.66;
  skirt.castShadow = true;
  root.add(skirt);

  // 上身
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.26, 0.44, 8), robeMat);
  torso.position.y = 1.1;
  torso.castShadow = true;
  root.add(torso);

  // 腰带
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.265, 0.07, 8), accentMat);
  belt.position.y = 0.88;
  root.add(belt);

  // 手臂
  const armL = limbMesh(0.12, 0.44, 0.13, robeMat, 1.26);
  armL.position.x = -0.29;
  const armR = limbMesh(0.12, 0.44, 0.13, robeMat, 1.26);
  armR.position.x = 0.29;
  root.add(armL, armR);
  const handL = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), skinMat);
  handL.position.y = -0.46;
  armL.add(handL);
  const handR = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), skinMat);
  handR.position.y = -0.46;
  armR.add(handR);

  // 衣饰：袖口金边、肩披、领环与下摆滚边，让近景人物层次更丰富
  const trimMat = flatMat('#d9b45a', { emissive: 0x6a4a12 });
  const cuffL = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 6, 12), trimMat);
  cuffL.rotation.x = Math.PI / 2;
  cuffL.position.y = -0.4;
  armL.add(cuffL);
  const cuffR = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 6, 12), trimMat);
  cuffR.rotation.x = Math.PI / 2;
  cuffR.position.y = -0.4;
  armR.add(cuffR);
  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.375, 0.024, 6, 20), trimMat);
  hem.rotation.x = Math.PI / 2;
  hem.position.y = 0.385;
  root.add(hem);
  const mantle = new THREE.Mesh(new THREE.ConeGeometry(0.33, 0.3, 10, 1, true), accentMat);
  mantle.position.y = 1.3;
  mantle.castShadow = true;
  root.add(mantle);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.02, 6, 14), trimMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.36;
  root.add(collar);

  // 脖子
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.1, 8), skinMat);
  neck.position.y = 1.36;
  root.add(neck);

  // 头
  const head = new THREE.Group();
  head.position.y = 1.55;
  root.add(head);
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.18, 18, 14), skinMat);
  headMesh.castShadow = true;
  if (a.faceShape === 'round') headMesh.scale.set(1.03, 0.95, 1);
  else if (a.faceShape === 'sharp') headMesh.scale.set(0.9, 1.02, 0.98);
  else headMesh.scale.set(0.94, 1.04, 0.96);
  head.add(headMesh);

  // 眼睛
  const eyeY = 0.02;
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03 * a.eyeSize, 8, 6), eyeMat);
    eye.position.set(sx * 0.065, eyeY, 0.16);
    eye.scale.set(1, 1.15, 0.6);
    head.add(eye);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.014 * a.eyeSize, 6, 6), irisMat);
    iris.position.set(sx * 0.065, eyeY, 0.178);
    head.add(iris);
    // 眉毛
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.07 * a.brow, 0.016, 0.02), hairMat);
    brow.position.set(sx * 0.065, 0.078, 0.165);
    brow.rotation.z = sx * 0.14;
    head.add(brow);
  }
  // 鼻子
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.06, 6), skinMat);
  nose.position.set(0, -0.02, 0.185);
  nose.rotation.x = Math.PI / 2;
  head.add(nose);
  // 嘴
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.07 * a.mouth, 0.018, 0.02), mouthMat);
  mouth.position.set(0, -0.085, 0.165);
  head.add(mouth);

  // 头发
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.192, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
  hairCap.position.y = 0.02;
  hairCap.rotation.x = -0.12;
  head.add(hairCap);
  if (a.hairStyle === 'bun') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), hairMat);
    bun.position.set(0, 0.19, -0.06);
    head.add(bun);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.015, 6, 12), accentMat);
    band.position.set(0, 0.155, -0.04);
    band.rotation.x = Math.PI / 2;
    head.add(band);
  } else if (a.hairStyle === 'topknot') {
    const knot = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.16, 8), hairMat);
    knot.position.set(0, 0.23, 0);
    head.add(knot);
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.26, 6), accentMat);
    pin.position.set(0, 0.25, 0);
    pin.rotation.z = Math.PI / 2;
    head.add(pin);
  } else if (a.hairStyle === 'long') {
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.56, 0.1), hairMat);
    back.position.set(0, -0.26, -0.13);
    head.add(back);
    for (const sx of [-1, 1]) {
      const strand = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.4, 0.09), hairMat);
      strand.position.set(sx * 0.16, -0.16, 0.0);
      head.add(strand);
    }
  } else {
    // short
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.1), hairMat);
      side.position.set(sx * 0.17, -0.06, 0);
      head.add(side);
    }
  }

  // 背后长剑
  if (opts.sword) {
    const sword = new THREE.Group();
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.85, 0.014), flatMat('#cdd5dd'));
    blade.position.y = 0.3;
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 6), flatMat('#5a3a22'));
    hilt.position.y = -0.2;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.04), flatMat('#c9a227'));
    guard.position.y = -0.09;
    sword.add(blade, hilt, guard);
    sword.position.set(0.08, 1.15, -0.24);
    sword.rotation.z = 0.55;
    root.add(sword);
  }

  // 五行光环
  if (opts.aura !== false) {
    const element = pickElement(a);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.5, 0.025, 6, 28),
      flatMat(ELEMENT_COLORS[element], { emissive: ELEMENT_COLORS[element], opacity: 0.55 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.04;
    root.add(ring);
  }

  root.scale.set(a.build, a.height, a.build);
  const height = 1.95 * a.height;

  function animate(time: number, moving: boolean): void {
    const phase = time * (moving ? 10 : 1.8);
    const amp = moving ? 0.55 : 0.045;
    legL.rotation.x = Math.sin(phase) * amp;
    legR.rotation.x = -Math.sin(phase) * amp;
    armL.rotation.x = -Math.sin(phase) * amp * 0.85;
    armR.rotation.x = Math.sin(phase) * amp * 0.85;
    head.rotation.y = moving ? 0 : Math.sin(time * 0.7) * 0.12;
    root.position.y = moving ? Math.abs(Math.sin(phase)) * 0.055 : Math.sin(phase) * 0.012;
  }

  return { group, root, parts: { legL, legR, armL, armR, head }, height, animate, dispose: () => disposeGroup(group) };
}

function pickElement(a: Appearance): Element {
  const keys = Object.keys(ELEMENTS) as Element[];
  let best: Element = 'water';
  let bestScore = Infinity;
  for (const k of keys) {
    const c = new THREE.Color(ELEMENT_COLORS[k]);
    const t = new THREE.Color(a.robeColor);
    const score = Math.abs(c.r - t.r) + Math.abs(c.g - t.g) + Math.abs(c.b - t.b);
    if (score < bestScore) {
      bestScore = score;
      best = k;
    }
  }
  return best;
}

export type CreatureKind = 'wolf' | 'tiger' | 'fox' | 'serpent' | 'crane' | 'tortoise';

const CREATURE_SPECS: Record<CreatureKind, { name: string; color: string; accent: string; scale: number; quadruped: boolean }> = {
  wolf: { name: '苍狼', color: '#7a8390', accent: '#3a3f48', scale: 1, quadruped: true },
  tiger: { name: '赤瞳灵虎', color: '#d07a3a', accent: '#3a2a1a', scale: 1.35, quadruped: true },
  fox: { name: '白狐', color: '#ece6dc', accent: '#d98a8a', scale: 0.85, quadruped: true },
  serpent: { name: '青鳞蟒', color: '#3f8a5a', accent: '#bfe06a', scale: 1.1, quadruped: false },
  crane: { name: '灵鹤', color: '#f0f0ea', accent: '#d83a3a', scale: 1, quadruped: false },
  tortoise: { name: '玄冥龟', color: '#4a6a5a', accent: '#a8a890', scale: 1.25, quadruped: true },
};

export function creatureName(kind: CreatureKind): string {
  return CREATURE_SPECS[kind].name;
}

function createQuadruped(spec: { color: string; accent: string; scale: number }): {
  group: THREE.Group;
  parts: ModelRig['parts'];
} {
  const group = new THREE.Group();
  const bodyMat = flatMat(spec.color);
  const accentMat = flatMat(spec.accent);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.75), bodyMat);
  body.position.y = 0.55;
  body.castShadow = true;
  group.add(body);
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.3), bodyMat);
  chest.position.set(0, 0.6, 0.38);
  group.add(chest);
  // 头
  const head = new THREE.Group();
  head.position.set(0, 0.78, 0.56);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.28, 0.32), bodyMat);
  skull.castShadow = true;
  head.add(skull);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.15, 0.22), accentMat);
  snout.position.set(0, -0.05, 0.24);
  head.add(snout);
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 4), accentMat);
    ear.position.set(sx * 0.12, 0.2, -0.02);
    head.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), flatMat('#ff5a3a'));
    eye.position.set(sx * 0.11, 0.05, 0.15);
    head.add(eye);
  }
  group.add(head);
  // 四腿
  const legs: THREE.Group[] = [];
  const legPos: Array<[number, number]> = [
    [-0.14, 0.28],
    [0.14, 0.28],
    [-0.14, -0.28],
    [0.14, -0.28],
  ];
  for (const [lx, lz] of legPos) {
    const leg = limbMesh(0.12, 0.42, 0.12, accentMat, 0.42);
    leg.position.set(lx, 0.42, lz);
    group.add(leg);
    legs.push(leg);
  }
  // 尾巴
  const tail = new THREE.Group();
  tail.position.set(0, 0.62, -0.4);
  const tailMesh = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.42), bodyMat);
  tailMesh.position.z = -0.2;
  tail.add(tailMesh);
  group.add(tail);
  group.scale.setScalar(spec.scale);
  return { group, parts: { legL: legs[0], legR: legs[1], armL: legs[2], armR: legs[3], head, tail } };
}

function createSerpent(spec: { color: string; accent: string }): { group: THREE.Group; parts: ModelRig['parts'] } {
  const group = new THREE.Group();
  const bodyMat = flatMat(spec.color);
  const accentMat = flatMat(spec.accent);
  for (let i = 0; i < 7; i++) {
    const r = 0.24 - i * 0.015;
    const seg = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), i % 2 === 0 ? bodyMat : accentMat);
    const t = i / 6;
    seg.position.set(Math.sin(t * Math.PI * 2.2) * 0.34, 0.24 + Math.abs(Math.sin(t * Math.PI)) * 0.18, -0.9 + t * 1.5);
    seg.castShadow = true;
    group.add(seg);
  }
  const head = new THREE.Group();
  head.position.set(0, 0.52, 0.72);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), bodyMat);
  head.add(skull);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), flatMat('#ffe24a'));
    eye.position.set(sx * 0.1, 0.07, 0.16);
    head.add(eye);
  }
  const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.24), flatMat('#d84a4a'));
  tongue.position.set(0, -0.05, 0.3);
  head.add(tongue);
  group.add(head);
  return { group, parts: { head } };
}

function createCrane(spec: { color: string; accent: string }): { group: THREE.Group; parts: ModelRig['parts'] } {
  const group = new THREE.Group();
  const bodyMat = flatMat(spec.color);
  const accentMat = flatMat(spec.accent);
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), bodyMat);
  body.scale.set(1, 0.9, 1.35);
  body.position.y = 0.85;
  body.castShadow = true;
  group.add(body);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.55, 8), bodyMat);
  neck.position.set(0, 1.25, 0.2);
  neck.rotation.x = 0.35;
  group.add(neck);
  const head = new THREE.Group();
  head.position.set(0, 1.55, 0.3);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), bodyMat);
  head.add(skull);
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), accentMat);
  crown.position.set(0, 0.1, 0);
  head.add(crown);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.24, 6), flatMat('#d9a83a'));
  beak.position.set(0, -0.01, 0.16);
  beak.rotation.x = Math.PI / 2;
  head.add(beak);
  group.add(head);
  // 翅膀
  const wingL = new THREE.Group();
  wingL.position.set(-0.2, 0.9, 0);
  const wingLm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.36), bodyMat);
  wingLm.position.x = -0.24;
  wingL.add(wingLm);
  const wingR = new THREE.Group();
  wingR.position.set(0.2, 0.9, 0);
  const wingRm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.36), bodyMat);
  wingRm.position.x = 0.24;
  wingR.add(wingRm);
  group.add(wingL, wingR);
  // 腿
  for (const sx of [-0.08, 0.08]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.7, 6), flatMat('#3a3a3a'));
    leg.position.set(sx, 0.4, 0.05);
    group.add(leg);
  }
  return { group, parts: { head, wingL, wingR } };
}

function createTortoise(spec: { color: string; accent: string }): { group: THREE.Group; parts: ModelRig['parts'] } {
  const group = new THREE.Group();
  const shellMat = flatMat(spec.accent);
  const skinMat = flatMat(spec.color);
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.52, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), shellMat);
  shell.scale.set(1, 0.8, 1.15);
  shell.position.y = 0.45;
  shell.castShadow = true;
  group.add(shell);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.1, 12), flatMat('#5a4a3a'));
  rim.position.y = 0.44;
  group.add(rim);
  const head = new THREE.Group();
  head.position.set(0, 0.42, 0.62);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), skinMat);
  head.add(skull);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), flatMat('#ffe24a'));
    eye.position.set(sx * 0.08, 0.06, 0.14);
    head.add(eye);
  }
  group.add(head);
  for (const [lx, lz] of [
    [-0.42, 0.3],
    [0.42, 0.3],
    [-0.42, -0.3],
    [0.42, -0.3],
  ]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.34, 8), skinMat);
    leg.position.set(lx, 0.2, lz);
    leg.castShadow = true;
    group.add(leg);
  }
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.3, 6), skinMat);
  tail.position.set(0, 0.3, -0.68);
  tail.rotation.x = Math.PI / 2;
  group.add(tail);
  return { group, parts: { head, tail } };
}

/** 妖兽模型（御兽/敌人/野怪通用） */
export function createCreatureModel(kind: CreatureKind): ModelRig {
  const spec = CREATURE_SPECS[kind];
  const built =
    kind === 'serpent'
      ? createSerpent(spec)
      : kind === 'crane'
        ? createCrane(spec)
        : kind === 'tortoise'
          ? createTortoise(spec)
          : createQuadruped(spec);
  const { group, parts } = built;
  const height = 1.2 * spec.scale;
  const baseScale = spec.scale;

  function animate(time: number, moving: boolean): void {
    const phase = time * (moving ? 10 : 2.2);
    if (parts.legL) parts.legL.rotation.x = Math.sin(phase) * (moving ? 0.6 : 0.05);
    if (parts.legR) parts.legR.rotation.x = -Math.sin(phase) * (moving ? 0.6 : 0.05);
    if (parts.armL) parts.armL.rotation.x = -Math.sin(phase) * (moving ? 0.6 : 0.05);
    if (parts.armR) parts.armR.rotation.x = Math.sin(phase) * (moving ? 0.6 : 0.05);
    if (parts.tail) parts.tail.rotation.y = Math.sin(phase * 0.8) * 0.45;
    if (parts.head) parts.head.rotation.y = moving ? 0 : Math.sin(time * 1.1) * 0.25;
    if (parts.wingL && parts.wingR) {
      const flap = moving ? 0.5 + Math.sin(phase * 2) * 0.5 : Math.sin(phase) * 0.08;
      parts.wingL.rotation.z = flap * 0.6;
      parts.wingR.rotation.z = -flap * 0.6;
    }
    group.position.y = Math.abs(Math.sin(phase)) * (moving ? 0.06 : 0.015);
    group.scale.setScalar(baseScale);
  }

  return { group, root: group, parts, height, animate, dispose: () => disposeGroup(group) };
}

export type EnemyKind =
  | 'bandit'
  | 'demonCultivator'
  | 'rogue'
  | 'wolf'
  | 'tiger'
  | 'serpent'
  | 'ghost'
  | 'puppet'
  | 'demonLord';

export interface EnemyDef {
  kind: EnemyKind;
  name: string;
  level: number;
  hp: number;
  attack: number;
  speed: number;
  color: string;
}

export const ENEMY_DEFS: Record<EnemyKind, Omit<EnemyDef, 'level' | 'hp' | 'attack'>> = {
  bandit: { kind: 'bandit', name: '山匪', speed: 2.6, color: '#8a3a2a' },
  demonCultivator: { kind: 'demonCultivator', name: '魔修', speed: 3.0, color: '#6a3a8a' },
  rogue: { kind: 'rogue', name: '散修', speed: 3.0, color: '#4a5a6a' },
  wolf: { kind: 'wolf', name: '苍狼', speed: 3.4, color: '#7a8390' },
  tiger: { kind: 'tiger', name: '赤瞳灵虎', speed: 3.2, color: '#d07a3a' },
  serpent: { kind: 'serpent', name: '青鳞蟒', speed: 2.8, color: '#3f8a5a' },
  ghost: { kind: 'ghost', name: '鬼修', speed: 3.1, color: '#5a7a9a' },
  puppet: { kind: 'puppet', name: '傀儡', speed: 2.0, color: '#7a6a4a' },
  demonLord: { kind: 'demonLord', name: '魔将', speed: 2.4, color: '#a02a2a' },
};

type HumanoidEnemyKind = 'bandit' | 'demonCultivator' | 'rogue' | 'ghost' | 'puppet' | 'demonLord';

const ENEMY_APPEARANCE: Record<HumanoidEnemyKind, Appearance> = {
  bandit: {
    height: 1.05,
    build: 1.12,
    skin: '#d9a877',
    faceShape: 'sharp',
    hairStyle: 'short',
    hairColor: '#1b1b24',
    eyeColor: '#2a2118',
    eyeSize: 1.05,
    brow: 1.4,
    mouth: 1.1,
    robeColor: '#7a2f22',
    accentColor: '#3a2a1a',
  },
  demonCultivator: {
    height: 1.08,
    build: 0.95,
    skin: '#e8d6c8',
    faceShape: 'sharp',
    hairStyle: 'long',
    hairColor: '#1a1624',
    eyeColor: '#8a2a5a',
    eyeSize: 1.1,
    brow: 1.3,
    mouth: 0.9,
    robeColor: '#4a2a6a',
    accentColor: '#c94a8a',
  },
  rogue: {
    height: 1,
    build: 1,
    skin: '#e8bd8f',
    faceShape: 'oval',
    hairStyle: 'topknot',
    hairColor: '#2b303c',
    eyeColor: '#2a2118',
    eyeSize: 1,
    brow: 1,
    mouth: 1,
    robeColor: '#3a5a6a',
    accentColor: '#c9a227',
  },
  ghost: {
    height: 1.04,
    build: 0.88,
    skin: '#c8d6e0',
    faceShape: 'sharp',
    hairStyle: 'long',
    hairColor: '#dfe8f6',
    eyeColor: '#6ac8e8',
    eyeSize: 1.15,
    brow: 1.2,
    mouth: 0.8,
    robeColor: '#2a3a5a',
    accentColor: '#8fe0ff',
  },
  puppet: {
    height: 1.12,
    build: 1.22,
    skin: '#b8a47a',
    faceShape: 'round',
    hairStyle: 'short',
    hairColor: '#3a3226',
    eyeColor: '#e8a04a',
    eyeSize: 0.95,
    brow: 1.5,
    mouth: 1,
    robeColor: '#6a5a3a',
    accentColor: '#d8b56a',
  },
  demonLord: {
    height: 1.22,
    build: 1.18,
    skin: '#e0c8c8',
    faceShape: 'sharp',
    hairStyle: 'long',
    hairColor: '#c9c2d8',
    eyeColor: '#ff4a4a',
    eyeSize: 1.15,
    brow: 1.5,
    mouth: 1.1,
    robeColor: '#4a1616',
    accentColor: '#e8b04a',
  },
};

function metalMat(color: THREE.ColorRepresentation, opts: { emissive?: THREE.ColorRepresentation; metalness?: number; roughness?: number; side?: THREE.Side } = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.45,
    metalness: opts.metalness ?? 0.65,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissive ? 0.7 : 0,
    side: opts.side ?? THREE.FrontSide,
  });
}

function addMesh(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.name = 'deco';
  parent.add(m);
  return m;
}

/** 敌人差异化装饰：每种敌人都有可辨识的剪影（头巾/斗笠/鬼体/傀儡关节/魔将双角披风）。 */
function decorateEnemyModel(kind: HumanoidEnemyKind, rig: ModelRig): void {
  const root = rig.root;
  const head = rig.parts.head;
  if (kind === 'bandit' && head) {
    // 头巾与额带
    const cap = addMesh(head, new THREE.SphereGeometry(0.2, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), flatMat('#2a1a14'), 0, 0.055, -0.005);
    cap.rotation.x = 0.08;
    const band = addMesh(head, new THREE.TorusGeometry(0.185, 0.024, 6, 16), flatMat('#b03a2a'), 0, 0.035, 0);
    band.rotation.x = Math.PI / 2;
    // 肩披兽皮
    const fur = addMesh(root, new THREE.ConeGeometry(0.34, 0.22, 9, 1, true), flatMat('#5a4632'), 0, 1.34, -0.02);
    fur.rotation.y = 0.4;
  } else if (kind === 'rogue' && head) {
    // 斗笠
    const hat = addMesh(head, new THREE.ConeGeometry(0.37, 0.17, 14, 1), flatMat('#c9b06a'), 0, 0.24, 0);
    hat.castShadow = true;
    const strap = addMesh(head, new THREE.TorusGeometry(0.19, 0.014, 5, 16), flatMat('#6a5a34'), 0, 0.1, 0);
    strap.rotation.x = Math.PI / 2;
  } else if (kind === 'demonCultivator' && head) {
    // 修魔双角与血色灵气环
    const hornMat = flatMat('#d94a8a', { emissive: 0x8a2a6a });
    for (const sx of [-1, 1]) {
      const horn = addMesh(head, new THREE.ConeGeometry(0.045, 0.26, 7), hornMat, sx * 0.115, 0.2, 0.02);
      horn.rotation.z = -sx * 0.45;
    }
    const ring = addMesh(root, new THREE.TorusGeometry(0.56, 0.028, 6, 24), flatMat('#c93a8a', { emissive: 0x7a1a5a, opacity: 0.55 }), 0, 0.05, 0);
    ring.rotation.x = Math.PI / 2;
  } else if (kind === 'ghost') {
    // 半透明鬼体：全部材质转透明 + 胸口幽光 + 幽蓝业火环
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const mat = m as THREE.MeshStandardMaterial;
        mat.transparent = true;
        mat.opacity = Math.min(mat.opacity, 0.68);
        mat.depthWrite = false;
        mat.emissive = new THREE.Color('#3a6a8a');
        mat.emissiveIntensity = 0.55;
        if (mesh !== undefined) mesh.castShadow = false;
      }
    });
    addMesh(root, new THREE.SphereGeometry(0.16, 12, 10), flatMat('#8fe0ff', { emissive: 0x4aa8d8 }), 0, 1.12, 0.16).castShadow = false;
    const halo = addMesh(root, new THREE.TorusGeometry(0.3, 0.02, 6, 22), flatMat('#c8f0ff', { emissive: 0x6ac8e8, opacity: 0.7 }), 0, 1.86, 0);
    halo.rotation.x = Math.PI / 2;
    const ring = addMesh(root, new THREE.TorusGeometry(0.52, 0.03, 6, 24), flatMat('#8fe0ff', { emissive: 0x4aa8d8, opacity: 0.5 }), 0, 0.05, 0);
    ring.rotation.x = Math.PI / 2;
  } else if (kind === 'puppet') {
    // 傀儡：金属球形关节 + 胸口符核
    const steel = metalMat('#8a8a92');
    const bronze = metalMat('#b08a4a', { emissive: 0x3a2a10 });
    addMesh(root, new THREE.SphereGeometry(0.075, 10, 8), bronze, 0, 1.14, 0.19);
    addMesh(root, new THREE.SphereGeometry(0.1, 10, 8), steel, -0.3, 1.26, 0);
    addMesh(root, new THREE.SphereGeometry(0.1, 10, 8), steel, 0.3, 1.26, 0);
    for (const leg of [rig.parts.legL, rig.parts.legR]) {
      if (leg) addMesh(leg, new THREE.SphereGeometry(0.08, 8, 6), steel, 0, -0.22, 0);
    }
    const shoulderLine = addMesh(root, new THREE.TorusGeometry(0.3, 0.022, 5, 14, Math.PI), bronze, 0, 1.28, 0.02);
    shoulderLine.rotation.x = Math.PI / 2;
    // 面甲
    const mask = addMesh(root, new THREE.BoxGeometry(0.2, 0.1, 0.04), steel, 0, 1.55, 0.155);
    mask.castShadow = false;
  } else if (kind === 'demonLord') {
    // 魔将：双角 + 肩甲 + 残破披风 + 大灵气环
    const hornMat = flatMat('#e8b04a', { emissive: 0x8a5a10 });
    const headGroup = rig.parts.head;
    if (headGroup) {
      for (const sx of [-1, 1]) {
        const horn = addMesh(headGroup, new THREE.ConeGeometry(0.065, 0.42, 7), hornMat, sx * 0.13, 0.23, 0);
        horn.rotation.z = -sx * 0.55;
        horn.rotation.x = -0.12;
      }
    }
    const armor = metalMat('#3a2222', { emissive: 0x2a0a0a });
    const gold = metalMat('#c9a227', { emissive: 0x4a3410 });
    for (const sx of [-1, 1]) {
      const pauldron = addMesh(root, new THREE.SphereGeometry(0.13, 10, 8), armor, sx * 0.32, 1.3, 0);
      pauldron.scale.set(1.15, 0.8, 1.05);
      const spike = addMesh(root, new THREE.ConeGeometry(0.04, 0.16, 6), gold, sx * 0.38, 1.42, 0);
      spike.rotation.z = -sx * 0.5;
    }
    // 披风
    const capeMat = new THREE.MeshStandardMaterial({ color: '#2e0c0c', roughness: 0.9, metalness: 0.05, side: THREE.DoubleSide });
    const cape = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.15, 12, 1, true, Math.PI * 1.5, Math.PI), capeMat);
    cape.position.set(0, 0.86, -0.14);
    cape.rotation.x = 0.14;
    cape.castShadow = true;
    root.add(cape);
    const aura = addMesh(root, new THREE.TorusGeometry(0.62, 0.04, 6, 26), flatMat('#e86a3a', { emissive: 0xa03a1a, opacity: 0.6 }), 0, 0.05, 0);
    aura.rotation.x = Math.PI / 2;
  }
}

export function createEnemyModel(kind: EnemyKind): ModelRig {
  if (kind === 'wolf' || kind === 'tiger' || kind === 'serpent') return createCreatureModel(kind);
  const rig = createCharacterModel(ENEMY_APPEARANCE[kind], { sword: true, aura: kind === 'demonLord' });
  decorateEnemyModel(kind, rig);
  if (kind === 'ghost') {
    // 鬼修不再踏地行走，而是离地漂浮
    const baseAnimate = rig.animate;
    rig.animate = (time: number, moving: boolean): void => {
      baseAnimate(time, moving);
      rig.root.position.y = 0.34 + Math.sin(time * 2.2) * 0.07;
      rig.root.rotation.z = Math.sin(time * 1.3) * 0.05;
    };
  }
  return rig;
}
