// 万劫问仙 · 开放世界地图生成（确定性、可存档）
import { createRng, hashString } from '../core/rng';

export type Biome = 'water' | 'plains' | 'forest' | 'mountain' | 'snow' | 'desert' | 'swamp';

export const BIOME_ORDER: Biome[] = ['water', 'plains', 'forest', 'mountain', 'snow', 'desert', 'swamp'];

export interface BiomeDef {
  id: Biome;
  name: string;
  /** 主色（地面） */
  color: number;
  /** 次色（变化） */
  colorAlt: number;
  /** 可通行 */
  walkable: boolean;
  /** 移动速度倍率 */
  speed: number;
  /** 基础高度（世界单位，1 = 一棵小树的高度级别） */
  elevation: number;
}

export const BIOME_DEFS: Record<Biome, BiomeDef> = {
  water: { id: 'water', name: '水域', color: 0x2e6f8e, colorAlt: 0x3d86a6, walkable: false, speed: 0, elevation: 0 },
  plains: { id: 'plains', name: '平原', color: 0x6f9a4e, colorAlt: 0x86ad5f, walkable: true, speed: 1, elevation: 0.16 },
  forest: { id: 'forest', name: '森林', color: 0x3f7a3a, colorAlt: 0x4f8c45, walkable: true, speed: 0.9, elevation: 0.22 },
  mountain: { id: 'mountain', name: '山岳', color: 0x7a7468, colorAlt: 0x9a9386, walkable: true, speed: 0.7, elevation: 0.55 },
  snow: { id: 'snow', name: '雪原', color: 0xcfdbe4, colorAlt: 0xeef3f8, walkable: true, speed: 0.75, elevation: 0.65 },
  desert: { id: 'desert', name: '荒漠', color: 0xc9a86a, colorAlt: 0xd9bb7e, walkable: true, speed: 0.9, elevation: 0.18 },
  swamp: { id: 'swamp', name: '沼泽', color: 0x4f6448, colorAlt: 0x5f7855, walkable: true, speed: 0.65, elevation: 0.08 },
};

export type PoiKind =
  | 'village'
  | 'town'
  | 'market'
  | 'sect'
  | 'ruin'
  | 'secret'
  | 'vein'
  | 'den'
  | 'herb'
  | 'shrine'
  | 'teleport';

export interface PoiDef {
  kind: PoiKind;
  label: string;
  /** 进入地标后触发的默认 NPC/事件角色提示（交给 AI 生成） */
  role: string;
  /** 配色（建筑主色） */
  color: number;
  /** 是否可能遭遇敌人 */
  hostile: boolean;
}

export const POI_DEFS: Record<PoiKind, PoiDef> = {
  village: { kind: 'village', label: '村落', role: '村中长老或路过的村民', color: 0x8a6a4a, hostile: false },
  town: { kind: 'town', label: '城镇', role: '茶馆掌柜或巡街修士', color: 0x7a5a5a, hostile: false },
  market: { kind: 'market', label: '坊市', role: '摊位掌柜或商队管事', color: 0x9a6a3a, hostile: false },
  sect: { kind: 'sect', label: '宗门', role: '守山弟子或传功长老', color: 0x4a6a8a, hostile: false },
  ruin: { kind: 'ruin', label: '遗迹', role: '游荡的残魂或寻宝修士', color: 0x6a6a72, hostile: true },
  secret: { kind: 'secret', label: '秘境', role: '秘境中的古修残念', color: 0x5a4a7a, hostile: true },
  vein: { kind: 'vein', label: '灵脉', role: '守护灵脉的灵兽', color: 0x4a8a7a, hostile: true },
  den: { kind: 'den', label: '妖巢', role: '盘踞此处的妖兽', color: 0x7a3a3a, hostile: true },
  herb: { kind: 'herb', label: '灵田', role: '采药的药农', color: 0x5a8a4a, hostile: false },
  shrine: { kind: 'shrine', label: '古碑', role: '碑中残念', color: 0x8a8a9a, hostile: false },
  teleport: { kind: 'teleport', label: '传送阵', role: '守阵的老修士', color: 0x4a5a9a, hostile: false },
};

export interface Poi {
  id: string;
  name: string;
  kind: PoiKind;
  x: number;
  y: number;
}

export interface World {
  width: number;
  height: number;
  seed: number;
  biomes: Uint8Array;
  heights: Float32Array;
  /** 是否被探索过（0/1） */
  explored: Uint8Array;
  pois: Poi[];
}

const POI_NAMES: Record<PoiKind, { first: string[]; second: string[] }> = {
  village: { first: ['落霞', '青石', '杏花', '柳溪', '白石', '稻香'], second: ['村'] },
  town: { first: ['云来', '长乐', '临渊', '天心'], second: ['镇'] },
  market: { first: ['百草', '聚宝', '坊市'], second: ['坊', '集'] },
  sect: { first: ['青冥', '玄天', '太微', '问心'], second: ['宗', '剑派'] },
  ruin: { first: ['荒古', '无名', '断碑'], second: ['遗址', '古冢'] },
  secret: { first: ['太虚', '幽冥', '藏剑'], second: ['秘境', '洞天'] },
  vein: { first: ['灵泉', '地脉', '紫气'], second: ['灵脉', '灵眼'] },
  den: { first: ['黑风', '赤目', '白额'], second: ['妖巢', '兽穴'] },
  herb: { first: ['百草', '灵芝', '药王'], second: ['灵田', '药圃'] },
  shrine: { first: ['镇岳', '问天', '长生'], second: ['古碑', '石碑'] },
  teleport: { first: ['星移', '万里', '流云'], second: ['传送阵'] },
};

function hash2(ix: number, iy: number, seed: number): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 144665)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = smooth(x - x0);
  const ty = smooth(y - y0);
  const a = hash2(x0, y0, seed);
  const b = hash2(x0 + 1, y0, seed);
  const c = hash2(x0, y0 + 1, seed);
  const d = hash2(x0 + 1, y0 + 1, seed);
  const top = a + (b - a) * tx;
  const bottom = c + (d - c) * tx;
  return top + (bottom - top) * ty;
}

function fbm(x: number, y: number, seed: number, octaves = 4): number {
  let amp = 0.5;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x * freq, y * freq, seed + i * 1013) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

export function biomeAt(world: World, x: number, y: number): Biome {
  if (x < 0 || y < 0 || x >= world.width || y >= world.height) return 'water';
  return BIOME_ORDER[world.biomes[y * world.width + x]] ?? 'water';
}

export function heightAt(world: World, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= world.width || y >= world.height) return 0;
  return world.heights[y * world.width + x] ?? 0;
}

export function isWalkable(world: World, x: number, y: number): boolean {
  const b = biomeAt(world, x, y);
  return BIOME_DEFS[b].walkable;
}

export function poiAt(world: World, x: number, y: number): Poi | undefined {
  return world.pois.find((p) => p.x === x && p.y === y);
}

export function biomeName(b: Biome): string {
  return BIOME_DEFS[b].name;
}

export function biomeOfBiome(b: Biome): BiomeDef {
  return BIOME_DEFS[b];
}

function chooseBiome(elevation: number, moisture: number): Biome {
  if (elevation < 0.3) return 'water';
  if (elevation > 0.74) return 'snow';
  if (elevation > 0.6) return 'mountain';
  if (moisture < 0.34) return 'desert';
  if (moisture > 0.72) return 'swamp';
  if (moisture > 0.52) return 'forest';
  return 'plains';
}

const POI_PLAN: Array<{ kind: PoiKind; count: number }> = [
  { kind: 'village', count: 4 },
  { kind: 'town', count: 2 },
  { kind: 'market', count: 2 },
  { kind: 'sect', count: 2 },
  { kind: 'ruin', count: 3 },
  { kind: 'secret', count: 2 },
  { kind: 'vein', count: 3 },
  { kind: 'den', count: 4 },
  { kind: 'herb', count: 3 },
  { kind: 'shrine', count: 2 },
  { kind: 'teleport', count: 2 },
];

function poiName(kind: PoiKind, used: Set<string>, seed: number): string {
  const def = POI_NAMES[kind];
  let attempt = 0;
  while (attempt < 50) {
    const rng = createRng(seed + attempt * 7919 + hashString(kind));
    const name = `${rng.pick(def.first)}${rng.pick(def.second)}`;
    if (!used.has(name)) {
      used.add(name);
      return name;
    }
    attempt += 1;
  }
  return `${def.first[0]}${def.second[0]}${used.size}`;
}

/** 默认世界尺寸（阶段16 大世界重构：160×160，旧存档按存档内尺寸重建） */
export const WORLD_W = 160;
export const WORLD_H = 160;

export function generateWorld(seed: number, width = WORLD_W, height = WORLD_H): World {
  const biomes = new Uint8Array(width * height);
  const heights = new Float32Array(width * height);
  const explored = new Uint8Array(width * height);
  const indexOf = (b: Biome) => BIOME_ORDER.indexOf(b);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const edge = Math.min(x, y, width - 1 - x, height - 1 - y);
      const elevation = fbm(x * 0.045, y * 0.045, seed, 4);
      const moisture = fbm(x * 0.06 + 31.7, y * 0.06 + 17.3, seed + 777, 3);
      let b: Biome;
      if (edge < 3) {
        b = 'water';
      } else {
        b = chooseBiome(elevation, moisture);
        // 边缘过渡：近海处降低海拔形成滩涂/平原
        if (edge < 6 && b === 'snow') b = 'plains';
        if (edge < 5 && b === 'mountain') b = 'forest';
      }
      const def = BIOME_DEFS[b];
      const h =
        b === 'water'
          ? 0
          : def.elevation + (b === 'mountain' || b === 'snow' ? (elevation - 0.6) * 1.6 : (elevation - 0.3) * 0.25);
      biomes[y * width + x] = indexOf(b);
      heights[y * width + x] = Math.max(0, h);
    }
  }

  const world: World = { width, height, seed, biomes, heights, explored, pois: [] };
  const used = new Set<string>();
  const rng = createRng(seed ^ 0x5f3759df);
  const centerX = Math.floor(width / 2);
  const centerY = Math.floor(height / 2);

  // 中心附近必定有一个村落作为起点
  const findWalkableNear = (cx: number, cy: number, maxR: number): { x: number; y: number } | null => {
    for (let r = 0; r <= maxR; r++) {
      const candidates: Array<{ x: number; y: number }> = [];
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = cx + dx;
          const y = cy + dy;
          if (x < 4 || y < 4 || x >= width - 4 || y >= height - 4) continue;
          if (!isWalkable(world, x, y)) continue;
          candidates.push({ x, y });
        }
      }
      if (candidates.length) return rng.pick(candidates);
    }
    return null;
  };

  const startSpot = findWalkableNear(centerX, centerY, 12) ?? { x: centerX, y: centerY };
  const startPoi: Poi = {
    id: `poi_${startSpot.x}_${startSpot.y}`,
    name: poiName('village', used, seed + 1),
    kind: 'village',
    x: startSpot.x,
    y: startSpot.y,
  };
  world.pois.push(startPoi);

  const minDist = 7;
  for (const entry of POI_PLAN) {
    for (let i = 0; i < entry.count; i++) {
      if (entry.kind === 'village' && i === 0) continue; // 已放置起点村落
      let placed = false;
      for (let attempt = 0; attempt < 300 && !placed; attempt++) {
        const x = rng.int(5, width - 6);
        const y = rng.int(5, height - 6);
        if (!isWalkable(world, x, y)) continue;
        // 建筑/地标偏好不在水域，且彼此保持距离
        if (entry.kind === 'secret' && biomeAt(world, x, y) === 'plains' && rng.chance(0.5)) continue;
        if (world.pois.some((p) => Math.hypot(p.x - x, p.y - y) < minDist)) continue;
        const p: Poi = {
          id: `poi_${x}_${y}`,
          name: poiName(entry.kind, used, seed + 1 + world.pois.length),
          kind: entry.kind,
          x,
          y,
        };
        world.pois.push(p);
        placed = true;
      }
    }
  }
  return world;
}

/** 起点：中心村落旁边一格 */
export function findSpawn(world: World): { x: number; y: number } {
  const home = world.pois.find((p) => p.kind === 'village') ?? world.pois[0];
  if (!home) return { x: Math.floor(world.width / 2), y: Math.floor(world.height / 2) };
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ] as Array<[number, number]>) {
    const x = home.x + dx;
    const y = home.y + dy;
    if (isWalkable(world, x, y)) return { x, y };
  }
  return { x: home.x, y: home.y };
}

export function worldSeedFromString(s: string): number {
  return hashString(s) || 1;
}

/** 把已探索掩码编码为 '0'/'1' 字符串（行优先），用于存档持久化 */
export function encodeExplored(world: World): string {
  let out = '';
  for (let i = 0; i < world.explored.length; i++) out += world.explored[i] ? '1' : '0';
  return out;
}

/** 把存档中的已探索掩码写回世界；长度不符时忽略并返回 false */
export function decodeExplored(world: World, mask: string | undefined | null): boolean {
  if (!mask || mask.length !== world.explored.length) return false;
  let any = false;
  for (let i = 0; i < mask.length; i++) {
    const on = mask.charCodeAt(i) === 49; // '1'
    world.explored[i] = on ? 1 : 0;
    if (on) any = true;
  }
  return any;
}
