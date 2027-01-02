// 万劫问仙 · Three.js 半立体 3D 开放世界渲染器
import * as THREE from 'three';
import type { Appearance } from '../core/appearance';
import { randomAppearance } from '../core/appearance';
import { createRng, hashString } from '../core/rng';
import {
  BIOME_DEFS,
  POI_DEFS,
  biomeAt,
  heightAt,
  isWalkable,
  type Biome,
  type Poi,
  type PoiKind,
  type World,
} from '../world/world';
import { createBuilding, createHouse, createLanternPost } from './buildings';
import { lightDirection, moonBodyDirection, nightFactor, sunBodyDirection, type SkyDir } from './sky-utils';
import { createCharacterModel, type ModelRig } from './models';
import {
  createComboFx,
  createFlyingSword,
  createFx,
  createSwordTrail,
  type FxItem,
  type FxKind,
  type FxPoint,
} from './fx';

export const TILE = 1;
export const HEIGHT_SCALE = 3.2;
const PLAYER_SPEED = 5.2;
const CHUNK = 16;
const CAMERA_PITCH = 0.8;
const CAMERA_MIN_DIST = 8;
const CAMERA_MAX_DIST = 120;
const DODGE_COOLDOWN = 1.1;
const DODGE_DURATION = 0.18;

export interface ActorHandle {
  id: string;
  rig: ModelRig;
  x: number;
  y: number;
  facing: number;
  moving: boolean;
}

interface PoiObject {
  poi: Poi;
  building: THREE.Group;
  npcRig: ModelRig | null;
  npcGroup: THREE.Group | null;
  label: HTMLElement;
}

export interface RenderDebug {
  renderer: 'three';
  camera: { x: number; y: number; z: number; yaw: number; distance: number; shake: number; zoom: number };
  player: { x: number; y: number; ground: number };
  world: { width: number; height: number; pois: number };
  actors: number;
  triangles: number;
}

function hashTile(x: number, y: number, salt = 0): number {
  let h = (Math.imul(x + 374761393, 668265263) + Math.imul(y + 1274126177, 2246822519) + Math.imul(salt + 1, 3266489917)) | 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

function hexColorToNumber(hex: string): number {
  return parseInt(hex.replace('#', ''), 16) || 0x888888;
}

export class WorldRender {
  readonly world: World;
  readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();
  private rafId = 0;
  private disposed = false;
  private time = 0;

  private playerRig: ModelRig;
  private playerVisible = true;

  /** 玩家在瓦片坐标系中的位置（瓦片中心 = 整数 + 0.5） */
  playerX: number;
  playerY: number;
  private facing = 0;
  private moving = false;
  private keys = new Set<string>();
  private inputEnabled = true;

  private yaw = Math.PI * 0.25;
  private distance = 36;
  /** 自由视角俯仰角（弧度）：0.22 平视远景，1.35 垂直俯瞰；右键拖拽调节 */
  private pitch = CAMERA_PITCH;
  private camDragging = false;
  private camLastX = 0;
  private camLastY = 0;
  private clouds: THREE.Sprite[] = [];
  private camTarget = new THREE.Vector3();
  private camInitialized = false;

  private pois: PoiObject[] = [];
  private poiAnims: Array<{ obj: THREE.Object3D; spin: number; bob: number; axis: 'x' | 'y' | 'z'; baseY: number; phase: number }> = [];
  private actors: ActorHandle[] = [];
  private actorSeq = 0;

  private labelLayer: HTMLDivElement;
  private waterMat: THREE.MeshStandardMaterial | null = null;
  private waterNormal: THREE.Texture | null = null;
  private fillLight: THREE.DirectionalLight | null = null;
  private ambientPoints: THREE.Points | null = null;
  private ambientPos: Float32Array = new Float32Array(0);
  private ambientSeed: Float32Array = new Float32Array(0);
  private glowTex: THREE.Texture | null = null;
  private sunHalo: THREE.Sprite | null = null;
  private sunCore: THREE.Sprite | null = null;
  private moonHalo: THREE.Sprite | null = null;
  private moonCore: THREE.Sprite | null = null;
  private starField: THREE.Points | null = null;
  private sunBodyDir: SkyDir = { x: -0.28, y: 0.87, z: 0.38 };
  private moonBodyDir: SkyDir = { x: 0.28, y: -0.87, z: 0.38 };
  private lightDir: SkyDir = { x: -0.28, y: 0.87, z: 0.4 };
  private vistaMats: Array<{ mat: THREE.MeshBasicMaterial; day: THREE.Color; night: THREE.Color }> = [];
  private terrainMats: Partial<Record<Biome, THREE.MeshStandardMaterial>> = {};
  private groundTextures: Partial<Record<Biome, THREE.Texture>> = {};
  private skyTextures: Partial<Record<'dawn' | 'noon' | 'dusk' | 'night', THREE.Texture>> = {};
  private dayT = 0.3;
  private hemiBase = 0.94;
  private sunLight: THREE.DirectionalLight;
  private resizeObserver: ResizeObserver | null = null;

  private dodgeCooldown = 0;
  private dodgeTimer = 0;
  private dodgeDirX = 0;
  private dodgeDirZ = 0;

  /** 战斗动作镜头：命中/重击时的轻微推近 + 震动 */
  private camShakeAmp = 0;
  private camShakeTimer = 0;
  private camShakeDur = 0.2;
  private camZoomPunch = 0;
  private camZoomTimer = 0;
  private camZoomDur = 0.28;

  /** 战斗/环境特效列表（粒子、刀光、符阵、冲击波、天气） */
  private fxList: Array<{ obj: THREE.Object3D; items: FxItem[] }> = [];
  /** 天气粒子系统（可跟随镜头，飘雪/落雨/灵光） */
  private weatherPoints: THREE.Points | null = null;
  private weatherKind: 'clear' | 'snow' | 'rain' | 'petal' = 'clear';
  private hemiLight: THREE.HemisphereLight | null = null;

  private groundHeightAt(x: number, y: number): number {
    const tx = Math.max(0, Math.min(this.world.width - 1, Math.floor(x)));
    const ty = Math.max(0, Math.min(this.world.height - 1, Math.floor(y)));
    return heightAt(this.world, tx, ty) * HEIGHT_SCALE;
  }

  private cornerHeight(cx: number, cy: number): number {
    let sum = 0;
    let count = 0;
    for (const [dx, dy] of [
      [-1, -1],
      [0, -1],
      [-1, 0],
      [0, 0],
    ]) {
      const tx = cx + dx;
      const ty = cy + dy;
      if (tx < 0 || ty < 0 || tx >= this.world.width || ty >= this.world.height) {
        count += 1;
        continue;
      }
      sum += heightAt(this.world, tx, ty);
      count += 1;
    }
    return (count > 0 ? sum / count : 0) * HEIGHT_SCALE;
  }

  constructor(opts: {
    canvas: HTMLCanvasElement;
    world: World;
    appearance: Appearance;
    startX: number;
    startY: number;
    labelParent?: HTMLElement;
  }) {
    this.world = opts.world;
    this.canvas = opts.canvas;
    this.playerX = opts.startX;
    this.playerY = opts.startY;

    this.renderer = new THREE.WebGLRenderer({
      canvas: opts.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.scene.background = this.makeSkyTexture();
    this.scene.fog = new THREE.Fog(0xbdd3e4, 60, 300);
    this.loadBackdropTextures();

    this.camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 800);

    // 光照
    const hemi = new THREE.HemisphereLight(0xdfefff, 0x6a6a4a, 1.15);
    this.scene.add(hemi);
    this.hemiLight = hemi;
    this.sunLight = new THREE.DirectionalLight(0xfff2dc, 2.0);
    this.sunLight.position.set(-18, 34, 16);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    const shadowCam = this.sunLight.shadow.camera as THREE.OrthographicCamera;
    shadowCam.left = -42;
    shadowCam.right = 42;
    shadowCam.top = 42;
    shadowCam.bottom = -42;
    shadowCam.near = 1;
    shadowCam.far = 90;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // 背面补光：让背光面保有冷暖层次，避免死黑
    const fill = new THREE.DirectionalLight(0x9fc0ee, 0.34);
    fill.position.set(26, 18, -22);
    this.scene.add(fill);
    this.fillLight = fill;

    // 地形、水面、植被
    this.scene.add(this.buildTerrain());
    this.buildWater();
    this.scene.add(this.buildVegetation());
    this.scene.add(this.buildVista());
    this.scene.add(this.buildAmbientDust());
    this.buildSkyBodies();

    // 玩家
    this.playerRig = createCharacterModel(opts.appearance, { sword: true });
    this.playerRig.group.position.set(this.playerX, this.groundHeightAt(this.playerX, this.playerY), this.playerY);
    this.scene.add(this.playerRig.group);

    // 地标与 NPC、标签
    this.labelLayer = document.createElement('div');
    this.labelLayer.className = 'poi-label-layer';
    (opts.labelParent ?? this.canvas.parentElement ?? document.body).appendChild(this.labelLayer);
    this.buildPois();

    // 事件
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
    this.canvas.addEventListener('pointerdown', this.onCamPointerDown);
    this.canvas.addEventListener('pointermove', this.onCamPointerMove);
    this.canvas.addEventListener('pointerup', this.onCamPointerUp);
    this.canvas.addEventListener('contextmenu', this.onCtxMenu);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.canvas);
    this.resize();

    this.updateCamera(0, true);
    this.rafId = requestAnimationFrame(this.loop);
  }

  private makeSkyTexture(): THREE.Texture {
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 256;
    const ctx = c.getContext('2d');
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0, '#6ea8dc');
      grad.addColorStop(0.55, '#a9cbe6');
      grad.addColorStop(1, '#e3ecf0');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 4, 256);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /** 异步加载程序化美术贴图：天空 4 时景、六种地表、水面法线 */
  private loadBackdropTextures(): void {
    const loader = new THREE.TextureLoader();
    const skyFiles: Array<['dawn' | 'noon' | 'dusk' | 'night', string]> = [
      ['dawn', 'sky_dawn.png'],
      ['noon', 'sky_noon.png'],
      ['dusk', 'sky_dusk.png'],
      ['night', 'sky_night.png'],
    ];
    for (const [key, file] of skyFiles) {
      loader.load(`/assets/gen/${file}`, (tex) => {
        if (this.disposed) return;
        tex.colorSpace = THREE.SRGBColorSpace;
        this.skyTextures[key] = tex;
        this.applySkyTexture();
      });
    }
    const groundFiles: Array<[Biome, string]> = [
      ['plains', 'ground_plains.png'],
      ['forest', 'ground_forest.png'],
      ['mountain', 'ground_mountain.png'],
      ['snow', 'ground_snow.png'],
      ['desert', 'ground_desert.png'],
      ['swamp', 'ground_swamp.png'],
    ];
    for (const [biome, file] of groundFiles) {
      loader.load(`/assets/gen/${file}`, (tex) => {
        if (this.disposed) return;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        this.groundTextures[biome] = tex;
        const mat = this.terrainMats[biome];
        if (mat) {
          mat.map = tex;
          mat.color.set(0xffffff);
          mat.needsUpdate = true;
        }
      });
    }
    loader.load('/assets/gen/water_normal.png', (tex) => {
      if (this.disposed) return;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(10, 10);
      this.waterNormal = tex;
      if (this.waterMat) {
        this.waterMat.normalMap = tex;
        this.waterMat.normalScale.set(0.35, 0.35);
        this.waterMat.needsUpdate = true;
      }
    });
  }

  /** 按当前时辰（0=清晨 0.25=正午 0.5=黄昏 0.75=深夜）切换天空贴图 */
  private applySkyTexture(): void {
    const t = this.dayT;
    const key: 'dawn' | 'noon' | 'dusk' | 'night' =
      t < 0.12 || t > 0.88 ? 'dawn' : t < 0.42 ? 'noon' : t < 0.62 ? 'dusk' : 'night';
    const tex = this.skyTextures[key];
    if (tex) this.scene.background = tex;
  }

  private buildTerrain(): THREE.Group {
    const group = new THREE.Group();
    const buckets = new Map<Biome, { pos: number[]; col: number[]; uv: number[] }>();
    const uvScale = 0.125;
    for (let cz = 0; cz < this.world.height; cz += CHUNK) {
      for (let cx = 0; cx < this.world.width; cx += CHUNK) {
        const w = Math.min(CHUNK, this.world.width - cx);
        const h = Math.min(CHUNK, this.world.height - cz);
        for (let dy = 0; dy < h; dy++) {
          for (let dx = 0; dx < w; dx++) {
            const tx = cx + dx;
            const ty = cz + dy;
            const biome = biomeAt(this.world, tx, ty);
            let b = buckets.get(biome);
            if (!b) {
              b = { pos: [], col: [], uv: [] };
              buckets.set(biome, b);
            }
            const tone = hashTile(tx, ty, 3);
            const bright = 0.84 + tone * 0.12 + hashTile(tx, ty, 5) * 0.12;

            const h00 = this.cornerHeight(tx, ty);
            const h10 = this.cornerHeight(tx + 1, ty);
            const h01 = this.cornerHeight(tx, ty + 1);
            const h11 = this.cornerHeight(tx + 1, ty + 1);

            const verts: Array<[number, number, number, number, number]> = [
              [tx, h00, ty, 0, 0],
              [tx, h01, ty + 1, 0, 1],
              [tx + 1, h10, ty, 1, 0],
              [tx + 1, h10, ty, 1, 0],
              [tx, h01, ty + 1, 0, 1],
              [tx + 1, h11, ty + 1, 1, 1],
            ];
            for (const [vx, vy, vz, uu, vv] of verts) {
              b.pos.push(vx, vy, vz);
              b.col.push(bright, bright, bright);
              b.uv.push((tx + uu) * uvScale, (ty + vv) * uvScale);
            }
          }
        }
      }
    }
    for (const [biome, b] of buckets) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      geo.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({
        color: BIOME_DEFS[biome].color,
        vertexColors: true,
        roughness: 0.95,
        metalness: 0,
        flatShading: true,
      });
      this.terrainMats[biome] = mat;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      mat.map = this.groundTextures[biome] ?? this.makePixelGroundTexture(biome);
      group.add(mesh);
    }
    return group;
  }

  /** 像素风地表纹理（程序化）：8px 色块 + 斑点，NearestFilter 保持锐利像素感 */
  private makePixelGroundTexture(biome: Biome): THREE.Texture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const def = BIOME_DEFS[biome];
    const base = new THREE.Color(def.color);
    const alt = new THREE.Color(def.colorAlt);
    if (ctx) {
      const cell = 8;
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const r = hashTile(x * 3 + y * 17, y * 5 - x, biome.length * 31 + 7);
          const col = base.clone().lerp(alt, r);
          const mul = 0.86 + hashTile(x, y, biome.length * 13 + 3) * 0.28;
          col.multiplyScalar(mul);
          ctx.fillStyle = `#${col.getHexString()}`;
          ctx.fillRect(x * cell, y * cell, cell, cell);
          if (r > 0.9) {
            ctx.fillStyle = 'rgba(0,0,0,0.16)';
            ctx.fillRect(x * cell + 2, y * cell + 3, 3, 2);
          }
        }
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private makeCloudTexture(): THREE.Texture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (ctx) {
      for (let i = 0; i < 22; i++) {
        const x = 30 + hashTile(i, 3, 131) * 196;
        const y = 44 + hashTile(i, 7, 137) * 44;
        const r = 18 + hashTile(i, 11, 139) * 30;
        const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, 'rgba(255,255,255,0.55)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /** 远景层：世界外雾色裙边 + 双层远山剪影 + 流云，营造大世界纵深 */
  /** 径向柔光贴图（灯笼光晕 / 环境灵尘共用） */
  private makeGlowTexture(): THREE.Texture {
    if (this.glowTex) return this.glowTex;
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const g = c.getContext('2d');
    if (g) {
      const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.35, 'rgba(255,255,255,0.6)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.glowTex = tex;
    return tex;
  }

  private makeGlowSprite(color: number, scale: number): THREE.Sprite {
    const mat = new THREE.SpriteMaterial({
      map: this.makeGlowTexture(),
      color,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sp = new THREE.Sprite(mat);
    sp.scale.setScalar(scale);
    return sp;
  }

  /** 环境灵尘：围绕玩家循环飘动的光点，给静景添一点动静 */
  private buildAmbientDust(): THREE.Points {
    const COUNT = 150;
    const R = 26;
    const H = 7;
    const pos = new Float32Array(COUNT * 3);
    const seed = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) {
      pos[i * 3] = this.playerX + (hashTile(i, 1, 211) * 2 - 1) * R;
      pos[i * 3 + 1] = 0.5 + hashTile(i, 2, 223) * H;
      pos[i * 3 + 2] = this.playerY + (hashTile(i, 3, 227) * 2 - 1) * R;
      seed[i] = hashTile(i, 4, 229) * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.5,
      map: this.makeGlowTexture(),
      color: 0xffe7b0,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    this.ambientPos = pos;
    this.ambientSeed = seed;
    this.ambientPoints = pts;
    return pts;
  }

  private updateAmbientDust(dt: number): void {
    const pts = this.ambientPoints;
    if (!pts) return;
    const pos = this.ambientPos;
    const seed = this.ambientSeed;
    const R = 26;
    const H = 7;
    const t = this.time;
    for (let i = 0; i < seed.length; i++) {
      const k = i * 3;
      pos[k] += Math.sin(t * 0.4 + seed[i]) * dt * 0.4;
      pos[k + 1] += dt * (0.16 + (seed[i] % 1) * 0.2);
      pos[k + 2] += Math.cos(t * 0.33 + seed[i] * 1.3) * dt * 0.4;
      if (pos[k] < this.playerX - R) pos[k] += R * 2;
      else if (pos[k] > this.playerX + R) pos[k] -= R * 2;
      if (pos[k + 2] < this.playerY - R) pos[k + 2] += R * 2;
      else if (pos[k + 2] > this.playerY + R) pos[k + 2] -= R * 2;
      if (pos[k + 1] > H) pos[k + 1] -= H;
    }
    (pts.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }

  /** 天象：太阳光核与光晕、月亮、繁星（随相机平移，位于天穹） */
  private buildSkyBodies(): void {
    const mk = (color: number, scale: number, opacity: number): THREE.Sprite => {
      const sp = this.makeGlowSprite(color, scale);
      const mat = sp.material as THREE.SpriteMaterial;
      mat.opacity = opacity;
      mat.depthWrite = false;
      mat.fog = false;
      sp.renderOrder = 2;
      this.scene.add(sp);
      return sp;
    };
    this.sunHalo = mk(0xffb35c, 130, 0.4);
    this.sunCore = mk(0xfff4d2, 28, 0.96);
    this.moonHalo = mk(0x9fc4ff, 58, 0.32);
    this.moonCore = mk(0xeef4ff, 16, 0.96);

    const COUNT = 340;
    const R = 320;
    const pos = new Float32Array(COUNT * 3);
    for (let i = 0; i < COUNT; i++) {
      const az = hashTile(i, 1, 401) * Math.PI * 2;
      const el = 0.06 + Math.pow(hashTile(i, 2, 409), 0.7) * 1.3;
      const r = R * (0.92 + hashTile(i, 3, 419) * 0.12);
      pos[i * 3] = Math.cos(az) * Math.cos(el) * r;
      pos[i * 3 + 1] = Math.sin(el) * r;
      pos[i * 3 + 2] = Math.sin(az) * Math.cos(el) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xeaf2ff,
      size: 2.1,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    this.starField = new THREE.Points(geo, mat);
    this.starField.frustumCulled = false;
    this.starField.renderOrder = 1;
    this.scene.add(this.starField);
  }

  /** 每帧把天象摆到天穹对应方向（相对相机） */
  private updateSkyBodies(dt: number): void {
    const cam = this.camera.position;
    const R = 330;
    const place = (sp: THREE.Sprite | null, dir: SkyDir, scale = 1): void => {
      if (!sp) return;
      sp.position.set(cam.x + dir.x * R * scale, cam.y + dir.y * R * scale, cam.z + dir.z * R * scale);
    };
    place(this.sunHalo, this.sunBodyDir);
    place(this.sunCore, this.sunBodyDir, 0.997);
    place(this.moonHalo, this.moonBodyDir);
    place(this.moonCore, this.moonBodyDir, 0.997);
    const sunUp = this.sunBodyDir.y > -0.04;
    const moonUp = this.moonBodyDir.y > -0.04;
    if (this.sunHalo) this.sunHalo.visible = sunUp;
    if (this.sunCore) this.sunCore.visible = sunUp;
    if (this.moonHalo) this.moonHalo.visible = moonUp;
    if (this.moonCore) this.moonCore.visible = moonUp;
    if (this.starField) {
      this.starField.position.copy(cam);
      this.starField.rotation.y += dt * 0.005;
    }
  }

  private buildVista(): THREE.Group {
    const group = new THREE.Group();
    const cx = this.world.width / 2;
    const cz = this.world.height / 2;
    const span = Math.max(this.world.width, this.world.height);
    const skirtMat = new THREE.MeshBasicMaterial({ color: 0x93ac9d, fog: true });
    this.vistaMats.push({ mat: skirtMat, day: new THREE.Color(0x93ac9d), night: new THREE.Color(0x202a38) });
    const skirt = new THREE.Mesh(new THREE.CircleGeometry(span * 2.1, 40), skirtMat);
    skirt.rotation.x = -Math.PI / 2;
    skirt.position.set(cx, -0.5, cz);
    group.add(skirt);

    const rings = [
      { r: 1.02, h: 20, v: 16, c: 0x84a2c2, rad: 0.15 },
      { r: 1.5, h: 34, v: 24, c: 0x6483ab, rad: 0.22 },
    ];
    rings.forEach((ring, ri) => {
      const mat = new THREE.MeshBasicMaterial({ color: ring.c, fog: true, transparent: true, opacity: 0.96 });
      this.vistaMats.push({
        mat,
        day: new THREE.Color(ring.c),
        night: new THREE.Color(ri === 0 ? 0x1c2640 : 0x141c2e),
      });
      const n = 30;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + hashTile(i * 7, ri * 13, 91) * 0.12;
        const rr = span * ring.r * (0.92 + hashTile(i, ri, 93) * 0.18);
        const hgt = ring.h + hashTile(i, ri, 97) * ring.v;
        const rad = span * ring.rad * (0.7 + hashTile(i, ri, 99) * 0.6);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(rad, hgt, 5), mat);
        cone.position.set(cx + Math.cos(a) * rr, hgt / 2 - 2, cz + Math.sin(a) * rr);
        cone.rotation.y = hashTile(i, ri, 101) * Math.PI;
        group.add(cone);
      }
    });

    const ctex = this.makeCloudTexture();
    for (let i = 0; i < 26; i++) {
      const sm = new THREE.SpriteMaterial({
        map: ctex,
        transparent: true,
        opacity: 0.45 + hashTile(i, 7, 103) * 0.3,
        depthWrite: false,
        fog: true,
      });
      const sp = new THREE.Sprite(sm);
      sp.userData.baseOpacity = sm.opacity;
      sp.position.set(
        hashTile(i, 11, 109) * this.world.width * 1.5 - this.world.width * 0.25,
        42 + hashTile(i, 3, 107) * 18,
        hashTile(i, 13, 113) * this.world.height * 1.5 - this.world.height * 0.25,
      );
      const sc = 26 + hashTile(i, 17, 127) * 32;
      sp.scale.set(sc, sc * 0.36, 1);
      this.clouds.push(sp);
      group.add(sp);
    }
    return group;
  }

  private buildWater(): void {
    const geo = new THREE.PlaneGeometry(this.world.width, this.world.height);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x2e7fa8,
      transparent: true,
      opacity: 0.78,
      roughness: 0.18,
      metalness: 0.25,
    });
    const water = new THREE.Mesh(geo, mat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(this.world.width / 2, 0.06, this.world.height / 2);
    water.receiveShadow = true;
    this.scene.add(water);
    this.waterMat = mat;
  }

  private buildVegetation(): THREE.Group {
    const group = new THREE.Group();
    const treeSpots: Array<{ x: number; y: number; z: number; scale: number; color: THREE.Color; broad?: boolean }> = [];
    const rockSpots: Array<{ x: number; y: number; z: number; scale: number; color: THREE.Color }> = [];
    const flowerSpots: Array<{ x: number; y: number; z: number; color: THREE.Color }> = [];
    const grassSpots: Array<{ x: number; y: number; z: number; scale: number; color: THREE.Color }> = [];

    for (let ty = 0; ty < this.world.height; ty++) {
      for (let tx = 0; tx < this.world.width; tx++) {
        const biome = biomeAt(this.world, tx, ty);
        const r1 = hashTile(tx, ty, 11);
        const r2 = hashTile(tx, ty, 23);
        const r3 = hashTile(tx, ty, 37);
        const gx = tx + 0.15 + r2 * 0.7;
        const gz = ty + 0.15 + r3 * 0.7;
        const gy = heightAt(this.world, tx, ty) * HEIGHT_SCALE;
        const treeColor = new THREE.Color(0x2f6a2f).lerp(new THREE.Color(0x6aa84a), r2);

        if (biome === 'forest' && r1 < 0.2) {
          treeSpots.push({ x: gx, y: gy, z: gz, scale: 0.75 + r3 * 0.55, color: treeColor, broad: r2 > 0.5 });
        } else if (biome === 'plains' && r1 < 0.035) {
          treeSpots.push({ x: gx, y: gy, z: gz, scale: 0.7 + r3 * 0.4, color: r2 > 0.6 ? new THREE.Color(0xe8a8b8).lerp(treeColor, 0.4) : treeColor, broad: true });
        } else if (biome === 'swamp' && r1 < 0.07) {
          treeSpots.push({ x: gx, y: gy, z: gz, scale: 0.6 + r3 * 0.4, color: new THREE.Color(0x3f6a3a) });
        } else if (biome === 'mountain' && r1 < 0.05) {
          treeSpots.push({ x: gx, y: gy, z: gz, scale: 0.55 + r3 * 0.35, color: new THREE.Color(0x4a6a4a) });
        } else if (biome === 'snow' && r1 < 0.06) {
          treeSpots.push({ x: gx, y: gy, z: gz, scale: 0.6 + r3 * 0.4, color: new THREE.Color(0xdfeaf0) });
        } else if (biome === 'mountain' && r1 < 0.2) {
          rockSpots.push({ x: gx, y: gy, z: gz, scale: 0.6 + r2, color: new THREE.Color(0x8a8a84) });
        } else if (biome === 'snow' && r1 < 0.16) {
          rockSpots.push({ x: gx, y: gy, z: gz, scale: 0.5 + r2 * 0.8, color: new THREE.Color(0xc8d4dc) });
        } else if (biome === 'desert' && r1 < 0.05) {
          rockSpots.push({ x: gx, y: gy, z: gz, scale: 0.4 + r2 * 0.6, color: new THREE.Color(0xb89a6a) });
        } else if (biome === 'plains' && r1 < 0.11) {
          const palette = [0xf0d84a, 0xf09ab0, 0xf0f0f0, 0xd88ae0, 0xf0a84a];
          flowerSpots.push({ x: gx, y: gy, z: gz, color: new THREE.Color(palette[Math.floor(r2 * palette.length) % palette.length]) });
        } else if (biome === 'forest' && r1 < 0.2) {
          flowerSpots.push({ x: gx, y: gy, z: gz, color: new THREE.Color(0xe0e0c0) });
        }
        if ((biome === 'plains' || biome === 'forest') && r2 > 0.8) {
          grassSpots.push({ x: gx, y: gy, z: gz, scale: 0.7 + r3 * 0.7, color: new THREE.Color(0x5f8f3e).lerp(new THREE.Color(0x9ac46a), r3) });
        }
        if (biome === 'plains' && r1 > 0.995) {
          rockSpots.push({ x: gx, y: gy, z: gz, scale: 0.4 + r2 * 0.4, color: new THREE.Color(0x9a9a94) });
        }
      }
    }

    // 树：松柏（双锥）与阔叶（球冠）两种树形（InstancedMesh）
    if (treeSpots.length) {
      const conifers = treeSpots.filter((t) => !t.broad);
      const broads = treeSpots.filter((t) => t.broad);
      const trunkGeo = new THREE.CylinderGeometry(0.09, 0.14, 0.7, 6);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.95, flatShading: true });
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
      trunks.castShadow = true;
      const m = new THREE.Matrix4();
      treeSpots.forEach((t, i) => {
        const w = t.broad ? 1.3 : 1;
        m.makeScale(t.scale * w, t.scale * (t.broad ? 1.15 : 1), t.scale * w).setPosition(t.x, t.y + (t.broad ? 0.4 : 0.35) * t.scale, t.z);
        trunks.setMatrixAt(i, m);
      });
      trunks.instanceMatrix.needsUpdate = true;
      group.add(trunks);

      if (conifers.length) {
        const foliageGeo = new THREE.ConeGeometry(0.55, 1.3, 6);
        const foliageMat = new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true });
        const foliages = new THREE.InstancedMesh(foliageGeo, foliageMat, conifers.length);
        const topGeo = new THREE.ConeGeometry(0.34, 0.85, 6);
        const tops = new THREE.InstancedMesh(topGeo, foliageMat, conifers.length);
        foliages.castShadow = true;
        tops.castShadow = true;
        conifers.forEach((t, i) => {
          m.makeScale(t.scale, t.scale, t.scale).setPosition(t.x, t.y + 1.15 * t.scale, t.z);
          foliages.setMatrixAt(i, m);
          foliages.setColorAt(i, t.color);
          m.makeScale(t.scale, t.scale, t.scale).setPosition(t.x, t.y + 1.78 * t.scale, t.z);
          tops.setMatrixAt(i, m);
          tops.setColorAt(i, t.color.clone().multiplyScalar(0.82));
        });
        foliages.instanceMatrix.needsUpdate = true;
        if (foliages.instanceColor) foliages.instanceColor.needsUpdate = true;
        tops.instanceMatrix.needsUpdate = true;
        if (tops.instanceColor) tops.instanceColor.needsUpdate = true;
        group.add(foliages, tops);
      }

      if (broads.length) {
        const crownGeo = new THREE.IcosahedronGeometry(0.62, 0);
        const crownMat = new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true });
        const crowns = new THREE.InstancedMesh(crownGeo, crownMat, broads.length);
        const tuftGeo = new THREE.IcosahedronGeometry(0.4, 0);
        const tufts = new THREE.InstancedMesh(tuftGeo, crownMat, broads.length);
        crowns.castShadow = true;
        tufts.castShadow = false;
        broads.forEach((t, i) => {
          m.makeScale(t.scale, t.scale * 0.85, t.scale).setPosition(t.x, t.y + 1.2 * t.scale, t.z);
          crowns.setMatrixAt(i, m);
          crowns.setColorAt(i, t.color);
          m.makeScale(t.scale, t.scale * 0.85, t.scale).setPosition(t.x + 0.3 * t.scale, t.y + 1.55 * t.scale, t.z + 0.18 * t.scale);
          tufts.setMatrixAt(i, m);
          tufts.setColorAt(i, t.color.clone().lerp(new THREE.Color(0x8fcf6a), 0.35));
        });
        crowns.instanceMatrix.needsUpdate = true;
        if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
        tufts.instanceMatrix.needsUpdate = true;
        if (tufts.instanceColor) tufts.instanceColor.needsUpdate = true;
        group.add(crowns, tufts);
      }
    }

    // 岩石
    if (rockSpots.length) {
      const rockGeo = new THREE.DodecahedronGeometry(0.24, 0);
      const rockMat = new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true });
      const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockSpots.length);
      rocks.castShadow = true;
      rocks.receiveShadow = true;
      const m = new THREE.Matrix4();
      rockSpots.forEach((r, i) => {
        m.makeScale(r.scale, r.scale * 0.8, r.scale).setPosition(r.x, r.y + 0.14 * r.scale, r.z);
        rocks.setMatrixAt(i, m);
        rocks.setColorAt(i, r.color);
      });
      rocks.instanceMatrix.needsUpdate = true;
      if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
      group.add(rocks);
    }

    // 花草
    if (flowerSpots.length) {
      const flowerGeo = new THREE.OctahedronGeometry(0.08, 0);
      const flowerMat = new THREE.MeshStandardMaterial({ roughness: 0.8, flatShading: true });
      const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerSpots.length);
      const m = new THREE.Matrix4();
      flowerSpots.forEach((f, i) => {
        m.makeScale(1, 0.7, 1).setPosition(f.x, f.y + 0.12, f.z);
        flowers.setMatrixAt(i, m);
        flowers.setColorAt(i, f.color);
      });
      flowers.instanceMatrix.needsUpdate = true;
      if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
      group.add(flowers);
    }

    // 草丛
    if (grassSpots.length) {
      const grassGeo = new THREE.ConeGeometry(0.1, 0.3, 5);
      const grassMat = new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true });
      const grasses = new THREE.InstancedMesh(grassGeo, grassMat, grassSpots.length);
      const m2 = new THREE.Matrix4();
      grassSpots.forEach((g2, i) => {
        m2.makeScale(g2.scale, g2.scale, g2.scale).setPosition(g2.x, g2.y + 0.15 * g2.scale, g2.z);
        grasses.setMatrixAt(i, m2);
        grasses.setColorAt(i, g2.color);
      });
      grasses.instanceMatrix.needsUpdate = true;
      if (grasses.instanceColor) grasses.instanceColor.needsUpdate = true;
      group.add(grasses);
    }

    return group;
  }

  private buildPois(): void {
    for (const poi of this.world.pois) {
      const gx = poi.x + 0.5;
      const gz = poi.y + 0.5;
      const gy = this.groundHeightAt(gx, gz);
      const def = POI_DEFS[poi.kind];

      // 建筑群：中央主建筑 + 环路民居 + 石灯笼（远景小镇感，弃单体近景积木）
      const settlement = poi.kind === 'village' || poi.kind === 'town' || poi.kind === 'market' || poi.kind === 'sect';
      const plazaR = settlement ? (poi.kind === 'village' ? 3.4 : 5.2) : 2.6;
      const plaza = new THREE.Mesh(
        new THREE.CylinderGeometry(plazaR, plazaR + 0.3, 0.1, 24),
        new THREE.MeshStandardMaterial({ color: 0x9a9488, roughness: 0.95, flatShading: true }),
      );
      plaza.position.set(gx, gy + 0.03, gz);
      plaza.receiveShadow = true;
      this.scene.add(plaza);

      const building = createBuilding(poi.kind, def.color);
      building.position.set(gx, gy + 0.08, gz);
      building.rotation.y = Math.floor(hashTile(poi.x, poi.y, 51) * 4) * (Math.PI / 2);
      building.scale.setScalar(poi.kind === 'sect' ? 1.5 : poi.kind === 'town' ? 1.3 : 1);
      this.scene.add(building);
      // 建筑上的可动部件（传送阵符环自转、灵晶上下漂浮、古阵符环旋转）
      building.traverse((obj) => {
        const spin = Number(obj.userData?.spin ?? 0);
        const bob = Number(obj.userData?.bob ?? 0);
        if (spin || bob) {
          this.poiAnims.push({
            obj,
            spin,
            bob,
            axis: (obj.userData?.spinAxis as 'x' | 'y' | 'z' | undefined) ?? 'y',
            baseY: obj.position.y,
            phase: obj.position.x * 0.7 + obj.position.z * 0.3,
          });
        }
      });
      // 特殊地标的柔光晕（秘境紫、传送阵青、灵脉碧、古碑金）
      const auraSpec: Partial<Record<PoiKind, { color: number; y: number; scale: number }>> = {
        secret: { color: 0xb48aff, y: 2.3, scale: 3.6 },
        teleport: { color: 0x6ab4ff, y: 1.3, scale: 2.8 },
        vein: { color: 0x6ad8d8, y: 1.4, scale: 2.4 },
        shrine: { color: 0xffd67a, y: 2.4, scale: 2.2 },
      };
      const aura = auraSpec[poi.kind];
      if (aura) {
        const glow = this.makeGlowSprite(aura.color, aura.scale);
        glow.position.set(gx, gy + aura.y, gz);
        this.scene.add(glow);
      }

      const houseCount =
        poi.kind === 'village' ? 6 : poi.kind === 'town' ? 8 : poi.kind === 'sect' ? 5 : poi.kind === 'market' ? 4 : poi.kind === 'herb' ? 2 : 0;
      const wallPalette = [def.color, 0xcdb48a, 0xa89880, 0x8a6a52];
      const roofPalette = [0x5a3a2a, 0x3f4a5a, 0x6a4230];
      for (let i = 0; i < houseCount; i++) {
        const a = (i / Math.max(1, houseCount)) * Math.PI * 2 + hashTile(poi.x + i, poi.y, 61) * 0.5;
        const rr = plazaR + 1.6 + hashTile(poi.x, poi.y + i, 67) * 2.4;
        const hx = gx + Math.cos(a) * rr;
        const hz = gz + Math.sin(a) * rr;
        const hxTile = Math.floor(hx);
        const hzTile = Math.floor(hz);
        if (hxTile < 1 || hzTile < 1 || hxTile >= this.world.width - 1 || hzTile >= this.world.height - 1) continue;
        if (biomeAt(this.world, hxTile, hzTile) === 'water') continue;
        const hw = 1.1 + hashTile(poi.x + i * 3, poi.y, 71) * 0.7;
        const hh = 0.85 + hashTile(poi.x, poi.y + i * 3, 73) * 0.55;
        const hd = 1.0 + hashTile(poi.x + i * 5, poi.y, 79) * 0.6;
        const house = createHouse(hw, hh, hd, wallPalette[i % wallPalette.length], roofPalette[i % roofPalette.length]);
        house.position.set(hx, this.groundHeightAt(hx, hz) - 0.04, hz);
        house.rotation.y = Math.atan2(gx - hx, gz - hz);
        house.scale.setScalar(poi.kind === 'sect' ? 1.2 : 1);
        this.scene.add(house);
      }
      if (settlement) {
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + 0.4;
          const lx = gx + Math.cos(a) * plazaR * 0.85;
          const lz = gz + Math.sin(a) * plazaR * 0.85;
          const lamp = createLanternPost();
          const ly = this.groundHeightAt(lx, lz);
          lamp.position.set(lx, ly, lz);
          this.scene.add(lamp);
          const halo = this.makeGlowSprite(0xffd67a, 1.6);
          halo.position.set(lx, ly + 1.4, lz);
          this.scene.add(halo);
        }
      }

      // 地标旁的 NPC
      let npcRig: ModelRig | null = null;
      let npcGroup: THREE.Group | null = null;
      const seed = hashString(poi.id) || 1;
      const rng = createRng(seed);
      const npcApp = randomAppearance(rng.int(1, 0x7fffffff));
      npcRig = createCharacterModel(npcApp, { sword: poisonKindUsesSword(poi.kind), aura: false });
      npcRig.group.position.set(gx + 1.25, this.groundHeightAt(gx + 1.25, gz + 0.9), gz + 0.9);
      npcRig.group.rotation.y = rng.range(Math.PI * 0.6, Math.PI * 1.4);
      this.scene.add(npcRig.group);
      npcGroup = npcRig.group;

      // 标签
      const label = document.createElement('div');
      label.className = `poi-label poi-label-${poi.kind}`;
      label.textContent = poi.name;
      label.dataset.poiId = poi.id;
      label.dataset.poiKind = poi.kind;
      this.labelLayer.appendChild(label);

      this.pois.push({ poi, building, npcRig, npcGroup, label });
    }
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const tag = (document.activeElement?.tagName ?? '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    this.keys.add(e.code);
    if (e.code === 'KeyQ' && this.inputEnabled) this.rotateCamera(-1);
    if (e.code === 'KeyR' && this.inputEnabled) this.rotateCamera(1);
    if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'Space') && this.inputEnabled) {
      this.tryDodge();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onWheel = (e: WheelEvent): void => {
    if (!this.inputEnabled) return;
    e.preventDefault();
    this.distance = Math.max(CAMERA_MIN_DIST, Math.min(CAMERA_MAX_DIST, this.distance + e.deltaY * 0.02));
  };

  /** 右键/中键拖拽：自由视角旋转（方位 + 俯仰） */
  private onCamPointerDown = (e: PointerEvent): void => {
    if (e.button !== 2 && e.button !== 1) return;
    this.camDragging = true;
    this.camLastX = e.clientX;
    this.camLastY = e.clientY;
  };

  private onCamPointerMove = (e: PointerEvent): void => {
    if (!this.camDragging) return;
    const dx = e.clientX - this.camLastX;
    const dy = e.clientY - this.camLastY;
    this.camLastX = e.clientX;
    this.camLastY = e.clientY;
    this.yaw -= dx * 0.006;
    this.pitch = Math.max(0.22, Math.min(1.35, this.pitch + dy * 0.004));
  };

  private onCamPointerUp = (): void => {
    this.camDragging = false;
  };

  private onCtxMenu = (e: Event): void => {
    e.preventDefault();
  };

  private rotateCamera(dir: number): void {
    this.yaw += dir * (Math.PI / 4);
  }

  setInputEnabled(enabled: boolean): void {
    this.inputEnabled = enabled;
    if (!enabled) this.keys.clear();
  }

  isInputEnabled(): boolean {
    return this.inputEnabled;
  }

  getCameraYaw(): number {
    return this.yaw;
  }

  private tryDodge(): void {
    if (this.dodgeCooldown > 0) return;
    const input = this.readInput();
    if (input.x !== 0 || input.z !== 0) {
      const len = Math.hypot(input.x, input.z);
      this.dodgeDirX = input.x / len;
      this.dodgeDirZ = input.z / len;
    } else {
      this.dodgeDirX = Math.sin(this.facing);
      this.dodgeDirZ = Math.cos(this.facing);
    }
    this.dodgeTimer = DODGE_DURATION;
    this.dodgeCooldown = DODGE_COOLDOWN;
    this.punchCamera(0.55);
  }

  /** 战斗动作镜头：power 越大推近与震动越强（普攻 0.6，剑意技 1.6） */
  punchCamera(power = 1): void {
    this.camShakeAmp = 0.14 * power;
    this.camShakeTimer = 0.2;
    this.camShakeDur = 0.2;
    this.camZoomPunch = Math.min(0.2, 0.075 * power);
    this.camZoomTimer = 0.28;
    this.camZoomDur = 0.28;
  }

  getDodgeCooldown(): number {
    return Math.max(0, this.dodgeCooldown);
  }

  /** 手动触发一次闪避（HUD 技能按钮用）；返回是否成功触发 */
  dodge(): boolean {
    if (!this.inputEnabled || this.dodgeCooldown > 0) return false;
    this.tryDodge();
    return true;
  }

  private readInput(): { x: number; z: number } {
    if (!this.inputEnabled) return { x: 0, z: 0 };
    let forward = 0;
    let strafe = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe -= 1;
    if (forward === 0 && strafe === 0) return { x: 0, z: 0 };
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw);
    const rz = -Math.sin(this.yaw);
    return { x: fx * forward + rx * strafe, z: fz * forward + rz * strafe };
  }

  private tryMove(dx: number, dz: number): { movedX: boolean; movedZ: boolean } {
    const trySet = (x: number, y: number): boolean => {
      if (x < 0.5 || y < 0.5 || x > this.world.width - 0.5 || y > this.world.height - 0.5) return false;
      const tx = Math.floor(x);
      const ty = Math.floor(y);
      if (!isWalkable(this.world, tx, ty)) return false;
      this.playerX = x;
      this.playerY = y;
      return true;
    };
    if (trySet(this.playerX + dx, this.playerY + dz)) return { movedX: true, movedZ: true };
    if (dx !== 0 && trySet(this.playerX + dx, this.playerY)) return { movedX: true, movedZ: false };
    if (dz !== 0 && trySet(this.playerX, this.playerY + dz)) return { movedX: false, movedZ: true };
    return { movedX: false, movedZ: false };
  }

  private update(dt: number): void {
    this.time += dt;
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);

    let moved = false;
    if (this.dodgeTimer > 0) {
      this.dodgeTimer -= dt;
      const step = (PLAYER_SPEED * 3.4) * dt;
      this.tryMove(this.dodgeDirX * step, this.dodgeDirZ * step);
      this.facing = Math.atan2(this.dodgeDirX, this.dodgeDirZ);
      moved = true;
    } else {
      const input = this.readInput();
      const len = Math.hypot(input.x, input.z);
      if (len > 0) {
        const tx = Math.floor(this.playerX);
        const ty = Math.floor(this.playerY);
        const biome = BIOME_DEFS[biomeAt(this.world, tx, ty)];
        const speed = PLAYER_SPEED * (biome.speed || 1);
        const step = speed * dt;
        const res = this.tryMove((input.x / len) * step, (input.z / len) * step);
        if (res.movedX || res.movedZ) {
          this.facing = Math.atan2(input.x, input.z);
          moved = true;
        }
      }
    }
    this.moving = moved;
    this.playerVisible = true;

    const groundY = this.groundHeightAt(this.playerX, this.playerY);
    this.playerRig.group.position.set(this.playerX, groundY, this.playerY);
    this.playerRig.group.rotation.y = this.facing;
    this.playerRig.group.visible = this.playerVisible;
    this.playerRig.animate(this.time, this.moving);

    // NPC 动画
    for (const p of this.pois) {
      if (p.npcRig) p.npcRig.animate(this.time + (p.poi.x + p.poi.y), false);
    }
    // 其他角色/敌人动画
    for (const a of this.actors) {
      const gy = this.groundHeightAt(a.x, a.y);
      a.rig.group.position.set(a.x, gy, a.y);
      a.rig.group.rotation.y = a.facing;
      a.rig.animate(this.time + a.x * 0.1, a.moving);
    }

    // 水面轻微波动
    if (this.waterMat) {
      this.waterMat.opacity = 0.74 + Math.sin(this.time * 0.8) * 0.04;
    }
    if (this.waterNormal) {
      this.waterNormal.offset.set(this.time * 0.012, this.time * 0.008);
    }

    // 云层缓漂
    for (const c of this.clouds) {
      c.position.x += dt * 1.1;
      if (c.position.x > this.world.width * 1.3) c.position.x = -this.world.width * 0.3;
    }

    this.updatePoiAnims(dt);

    // 战斗与环境特效更新
    this.updateFx(dt);
    this.updateWeather(dt);
    this.updateAmbientDust(dt);

    this.updateCamera(dt, false);
    this.updateSkyBodies(dt);
    this.updateLabels();
  }

  private updatePoiAnims(dt: number): void {
    if (this.poiAnims.length === 0) return;
    for (const a of this.poiAnims) {
      if (a.spin) a.obj.rotation[a.axis] += a.spin * dt;
      if (a.bob) a.obj.position.y = a.baseY + Math.sin(this.time * 1.5 + a.phase) * a.bob;
    }
  }

  // ---------- 特效 ----------
  private updateFx(dt: number): void {
    if (this.fxList.length === 0) return;
    const keep: typeof this.fxList = [];
    for (const fx of this.fxList) {
      let alive = false;
      for (const it of fx.items) {
        if (it.update(dt, this.time)) alive = true;
      }
      if (alive) {
        keep.push(fx);
      } else {
        this.scene.remove(fx.obj);
        for (const it of fx.items) it.dispose();
      }
    }
    this.fxList = keep;
  }

  /** 在指定瓦片坐标播放一个战斗/环境特效（叠加到世界，不阻塞操作） */
  spawnFx(
    kind: FxKind,
    x: number,
    y: number,
    opts?: { facing?: number; scale?: number; color?: number; target?: FxPoint },
  ): void {
    if (this.disposed) return;
    let obj: THREE.Object3D;
    let items: FxItem[];
    if (kind === 'combo') {
      const combo = createComboFx({ x, y }, opts?.color);
      obj = combo;
      items = combo.userData.fxItems as FxItem[];
      obj.position.set(x, this.groundHeightAt(x, y), y);
    } else if (kind === 'swordTrail' && opts?.target) {
      // 剑光拖尾：世界平面坐标绘制，对象挂在施法者地面高度
      const it = createSwordTrail({ x, y }, opts.target, opts.color);
      obj = it.object;
      items = [it];
      obj.position.set(0, this.groundHeightAt(x, y), 0);
    } else if (kind === 'swordFly' && opts?.target) {
      // 飞剑实体：从施法者飞向目标，命中爆散
      const it = createFlyingSword({ x, y }, opts.target, { scale: opts.scale, color: opts.color });
      obj = it.object;
      items = [it];
      obj.position.set(0, this.groundHeightAt(x, y), 0);
    } else {
      const it = createFx(kind);
      obj = it.object;
      items = [it];
      obj.position.set(x, this.groundHeightAt(x, y), y);
      if (opts?.facing !== undefined) obj.rotation.y = opts.facing;
      if (opts?.scale !== undefined) obj.scale.setScalar(opts.scale);
    }
    this.scene.add(obj);
    this.fxList.push({ obj, items });
  }

  /** 设置当前天气（夜晚降雪 / 雨天 / 花瓣 / 晴） */
  setWeather(kind: 'clear' | 'snow' | 'rain' | 'petal'): void {
    this.weatherKind = kind;
    if (kind === 'clear') {
      if (this.weatherPoints) {
        this.scene.remove(this.weatherPoints);
        this.weatherPoints.geometry.dispose();
        (this.weatherPoints.material as THREE.Material).dispose();
        this.weatherPoints = null;
      }
      return;
    }
    if (this.weatherPoints) {
      this.scene.remove(this.weatherPoints);
      this.weatherPoints.geometry.dispose();
      (this.weatherPoints.material as THREE.Material).dispose();
      this.weatherPoints = null;
    }
    const count = kind === 'rain' ? 900 : 600;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 70;
      positions[i * 3 + 1] = Math.random() * 36;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 70;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const color =
      kind === 'snow' ? 0xffffff : kind === 'rain' ? 0x9fc6e0 : 0xffc2d6;
    const mat = new THREE.PointsMaterial({
      color,
      size: kind === 'rain' ? 0.12 : 0.22,
      transparent: true,
      opacity: kind === 'rain' ? 0.5 : 0.8,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    this.scene.add(points);
    this.weatherPoints = points;
  }

  private updateWeather(dt: number): void {
    if (!this.weatherPoints) return;
    const attr = this.weatherPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const kind = this.weatherKind;
    const fall = kind === 'rain' ? 22 : kind === 'snow' ? 3.2 : 1.6;
    const drift = kind === 'rain' ? 2.5 : kind === 'snow' ? 1.2 : 1.8;
    const px = this.playerX;
    const py = this.playerY;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i + 1] -= fall * dt;
      arr[i] += Math.sin(this.time * 0.7 + i) * dt * drift;
      if (arr[i + 1] < -1) {
        arr[i + 1] = 30 + Math.random() * 6;
        arr[i] = px + (Math.random() - 0.5) * 70;
        arr[i + 2] = py + (Math.random() - 0.5) * 70;
      }
      // 让粒子区域围绕玩家居中（不飞出视野）
      const dx = arr[i] - px;
      const dz = arr[i + 2] - py;
      if (dx > 35) arr[i] -= 70;
      else if (dx < -35) arr[i] += 70;
      if (dz > 35) arr[i + 2] -= 70;
      else if (dz < -35) arr[i + 2] += 70;
    }
    attr.needsUpdate = true;
    // 天气只按比例修正当刻环境光，避免覆盖昼夜强度
    if (this.hemiLight) {
      const factor = kind === 'rain' ? 0.82 : kind === 'snow' ? 0.92 : 1.0;
      this.hemiLight.intensity = this.hemiBase * factor + Math.sin(this.time * 0.15) * 0.03;
    }
  }

  /** 世界时刻对应的柔和光照（0=清晨 0.5=正午 1=夜晚），由 app 在时间推进时调用 */
  setTimeOfDay(t: number): void {
    const day = Math.max(0, Math.min(1, t));
    this.dayT = day;
    this.applySkyTexture();
    const night = nightFactor(day);
    const daylight = 1 - night;
    this.sunBodyDir = sunBodyDirection(day);
    this.moonBodyDir = moonBodyDirection(day);
    this.lightDir = lightDirection(day);
    const SRGB = THREE.SRGBColorSpace;
    // 晨昏暖色峰值（靠近日出 / 日落时）
    const sunrise = Math.max(0, 1 - Math.abs(day - 0.02) * 14);
    const sunset = Math.max(0, 1 - Math.abs(day - 0.5) * 14);
    const warmth = Math.max(sunrise, sunset);
    const sun = this.sunLight;
    sun.intensity = 0.22 + daylight * (1.7 + warmth * 0.55);
    sun.color.setHSL(0.1 + night * 0.5, 0.36 + warmth * 0.24, 0.78 + warmth * 0.12 - night * 0.36, SRGB);
    if (this.hemiLight) {
      this.hemiBase = 0.55 + daylight * 0.53;
      this.hemiLight.intensity = this.hemiBase;
      this.hemiLight.color.setHSL(0.58 + night * 0.03, 0.3 + night * 0.14, 0.86 - night * 0.52, SRGB);
      this.hemiLight.groundColor.setHSL(0.2, 0.22, 0.5 - night * 0.36, SRGB);
    }
    if (this.fillLight) {
      this.fillLight.intensity = 0.12 + daylight * 0.23;
    }
    if (this.waterMat) {
      this.waterMat.color.setHSL(0.56 + night * 0.04, 0.5, 0.34 + daylight * 0.16 - night * 0.16, SRGB);
    }
    if (this.ambientPoints) {
      const mat = this.ambientPoints.material as THREE.PointsMaterial;
      mat.opacity = 0.18 + daylight * 0.22 + night * 0.42;
      mat.color.setHSL(0.11 + night * 0.5, 0.75, 0.74 + daylight * 0.08, SRGB);
    }
    // 云层：夜里压暗成黛青
    for (const c of this.clouds) {
      const mat = c.material as THREE.SpriteMaterial;
      mat.color.setHSL(0.6, night * 0.35, 0.96 - night * 0.78, SRGB);
      mat.opacity = (Number(c.userData.baseOpacity) || 0.55) * (1 - night * 0.35);
    }
    // 远景裙边与远山剪影随夜入黛
    for (const v of this.vistaMats) {
      v.mat.color.lerpColors(v.day, v.night, night);
    }
    const fog = this.scene.fog as THREE.Fog | null;
    if (fog) {
      fog.color.setHSL(0.58, 0.28 + night * 0.18, 0.84 - night * 0.56, SRGB);
      fog.near = 60 - night * 22;
      fog.far = 300 - night * 90;
    }
    if (this.starField) {
      const sm = this.starField.material as THREE.PointsMaterial;
      sm.opacity = night * 0.95;
    }
  }

  /** 当前活动特效数（调试/测试用） */
  getFxCount(): number {
    return this.fxList.length;
  }

  private updateCamera(dt: number, snap: boolean): void {
    const groundY = this.groundHeightAt(this.playerX, this.playerY);
    const target = new THREE.Vector3(this.playerX, groundY + 1.2, this.playerY);
    if (snap || !this.camInitialized) {
      this.camTarget.copy(target);
      this.camInitialized = true;
    } else {
      const k = Math.min(1, dt * 8);
      this.camTarget.lerp(target, k);
    }
    // 战斗动作镜头：施放/命中瞬间轻微推近
    let dist = this.distance;
    if (this.camZoomTimer > 0) {
      this.camZoomTimer = Math.max(0, this.camZoomTimer - dt);
      const zk = this.camZoomTimer / this.camZoomDur;
      dist = this.distance * (1 - this.camZoomPunch * zk);
    }
    const horiz = dist * Math.cos(this.pitch);
    const vert = dist * Math.sin(this.pitch);
    this.camera.position.set(
      this.camTarget.x + Math.sin(this.yaw) * horiz,
      this.camTarget.y + vert,
      this.camTarget.z + Math.cos(this.yaw) * horiz,
    );
    // 战斗动作镜头：命中/重击时的短促震动
    if (this.camShakeTimer > 0) {
      this.camShakeTimer = Math.max(0, this.camShakeTimer - dt);
      const sk = this.camShakeTimer / this.camShakeDur;
      const amp = this.camShakeAmp * sk;
      this.camera.position.x += Math.sin(this.time * 97) * amp;
      this.camera.position.y += Math.cos(this.time * 83) * amp * 0.6;
      this.camera.position.z += Math.sin(this.time * 71 + 1.3) * amp;
    }
    this.camera.lookAt(this.camTarget);

    // 日/月光源跟随玩家，保持阴影范围
    const ld = this.lightDir;
    this.sunLight.position.set(
      this.camTarget.x + ld.x * 46,
      this.camTarget.y + ld.y * 46,
      this.camTarget.z + ld.z * 46,
    );
    this.sunLight.target.position.set(this.camTarget.x, this.camTarget.y, this.camTarget.z);
    this.sunLight.target.updateMatrixWorld();
  }

  private tmpVec = new THREE.Vector3();

  private updateLabels(): void {
    const rect = this.canvas.getBoundingClientRect();
    for (const p of this.pois) {
      const dist = Math.hypot(p.poi.x - this.playerX, p.poi.y - this.playerY);
      if (dist > 90) {
        p.label.style.display = 'none';
        continue;
      }
      const gy = this.groundHeightAt(p.poi.x + 0.5, p.poi.y + 0.5);
      this.tmpVec.set(p.poi.x + 0.5, gy + 3.8, p.poi.y + 0.5);
      this.tmpVec.project(this.camera);
      if (this.tmpVec.z > 1 || this.tmpVec.z < -1) {
        p.label.style.display = 'none';
        continue;
      }
      const sx = (this.tmpVec.x * 0.5 + 0.5) * rect.width;
      const sy = (-this.tmpVec.y * 0.5 + 0.5) * rect.height;
      p.label.style.display = 'block';
      p.label.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%)`;
      p.label.style.opacity = dist < 55 ? '1' : String(Math.max(0.3, 1 - (dist - 55) / 35));
    }
  }

  private loop = (): void => {
    if (this.disposed) return;
    const dt = Math.min(0.05, this.clock.getDelta());
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.rafId = requestAnimationFrame(this.loop);
  };

  resize(): void {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  /** 屏幕坐标（clientX/clientY）→ 地面坐标（瓦片坐标） */
  screenToGround(clientX: number, clientY: number): { x: number; y: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, this.camera);
    const groundY = this.groundHeightAt(this.playerX, this.playerY);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -groundY);
    const hit = new THREE.Vector3();
    const ok = raycaster.ray.intersectPlane(plane, hit);
    if (!ok) return null;
    return { x: hit.x, y: hit.z };
  }

  /** 世界坐标 → 屏幕坐标（用于浮动文字/血条） */
  worldToScreen(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    const rect = this.canvas.getBoundingClientRect();
    this.tmpVec.set(x, y, z);
    this.tmpVec.project(this.camera);
    return {
      x: (this.tmpVec.x * 0.5 + 0.5) * rect.width,
      y: (-this.tmpVec.y * 0.5 + 0.5) * rect.height,
      visible: this.tmpVec.z < 1 && this.tmpVec.z > -1,
    };
  }

  getGroundHeight(x: number, y: number): number {
    return this.groundHeightAt(x, y);
  }

  /** 注册一个场景中的角色/敌人模型（战斗系统用） */
  addActor(rig: ModelRig, x: number, y: number, facing = 0): ActorHandle {
    const handle: ActorHandle = {
      id: `actor_${++this.actorSeq}`,
      rig,
      x,
      y,
      facing,
      moving: false,
    };
    this.scene.add(rig.group);
    rig.group.position.set(x, this.groundHeightAt(x, y), y);
    this.actors.push(handle);
    return handle;
  }

  removeActor(handle: ActorHandle): void {
    const idx = this.actors.indexOf(handle);
    if (idx >= 0) this.actors.splice(idx, 1);
    this.scene.remove(handle.rig.group);
    handle.rig.dispose();
  }

  /** 查找附近可交互的地标（默认 1.6 格） */
  nearestPoi(radius = 1.6): Poi | null {
    let best: Poi | null = null;
    let bestDist = Infinity;
    for (const p of this.world.pois) {
      const d = Math.hypot(p.x + 0.5 - this.playerX, p.y + 0.5 - this.playerY);
      if (d <= radius && d < bestDist) {
        best = p;
        bestDist = d;
      }
    }
    return best;
  }

  teleport(x: number, y: number): void {
    this.playerX = x;
    this.playerY = y;
    this.updateCamera(0, true);
  }

  setPlayerVisible(visible: boolean): void {
    this.playerVisible = visible;
    this.playerRig.group.visible = visible;
  }

  getDebug(): RenderDebug {
    const info = this.renderer.info;
    return {
      renderer: 'three',
      camera: {
        x: this.camera.position.x,
        y: this.camera.position.y,
        z: this.camera.position.z,
        yaw: this.yaw,
        distance: this.distance,
        shake: this.camShakeTimer,
        zoom: this.camZoomTimer,
      },
      player: {
        x: this.playerX,
        y: this.playerY,
        ground: this.groundHeightAt(this.playerX, this.playerY),
      },
      world: { width: this.world.width, height: this.world.height, pois: this.world.pois.length },
      actors: this.actors.length,
      triangles: info.render.triangles,
    };
  }

  destroy(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.resizeObserver?.disconnect();
    this.labelLayer.remove();
    this.playerRig.dispose();
    for (const a of this.actors) a.rig.dispose();
    this.actors = [];
    for (const p of this.pois) p.npcRig?.dispose();
    if (this.ambientPoints) {
      this.ambientPoints.geometry.dispose();
      (this.ambientPoints.material as THREE.Material).dispose();
    }
    for (const sp of [this.sunHalo, this.sunCore, this.moonHalo, this.moonCore]) {
      if (sp) {
        this.scene.remove(sp);
        (sp.material as THREE.SpriteMaterial).dispose();
      }
    }
    if (this.starField) {
      this.scene.remove(this.starField);
      this.starField.geometry.dispose();
      (this.starField.material as THREE.Material).dispose();
    }
    this.glowTex?.dispose();
    this.renderer.dispose();
  }
}

function poisonKindUsesSword(kind: Poi['kind']): boolean {
  return kind === 'sect' || kind === 'town' || kind === 'ruin' || kind === 'secret';
}

export { hexColorToNumber };
