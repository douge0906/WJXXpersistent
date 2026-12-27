import type { TileType, WorldTile } from './types';

/** 地图尺寸：6 × 4 = 24 格 */
export const WORLD_COLS = 6;
export const WORLD_ROWS = 4;
export const TILE_COUNT = WORLD_COLS * WORLD_ROWS;

export const TILE_INFO: Record<TileType, { label: string; qi: [number, number]; danger: [number, number] }> = {
  town: { label: '城镇', qi: [1, 1], danger: [0, 0] },
  village: { label: '村落', qi: [0, 1], danger: [0, 1] },
  sect: { label: '宗门', qi: [2, 3], danger: [0, 0] },
  spirit: { label: '灵脉', qi: [2, 3], danger: [1, 1] },
  herb: { label: '药谷', qi: [1, 2], danger: [1, 1] },
  secret: { label: '秘境', qi: [2, 3], danger: [2, 3] },
  river: { label: '河泽', qi: [1, 1], danger: [0, 1] },
  wild: { label: '荒山', qi: [0, 1], danger: [1, 2] },
};

/** 地格类型配额：保证每张图都有城镇、宗门、灵脉、秘境等关键地点 */
const TYPE_QUOTA: TileType[] = [
  'sect',
  'town', 'town',
  'village', 'village',
  'spirit', 'spirit',
  'herb', 'herb',
  'secret', 'secret',
  'river', 'river', 'river',
  'wild', 'wild', 'wild', 'wild', 'wild', 'wild', 'wild', 'wild', 'wild', 'wild',
];

const NAME_POOL: Record<TileType, string[]> = {
  town: ['青石镇', '落霞城', '云水镇', '望仙城', '白鹿镇', '长河城'],
  village: ['杏花村', '柳溪村', '竹里村', '稻香村', '梅坞村', '石桥村'],
  sect: ['青云宗', '玄天剑宗', '丹霞谷', '万法阁'],
  spirit: ['寒潭灵眼', '地火灵脉', '青木灵泉', '星陨灵脉', '紫气灵窟', '玉髓灵脉'],
  herb: ['百草谷', '幽兰谷', '药王坳', '灵芝崖', '百花坞', '青囊谷'],
  secret: ['古修洞府', '万骨窟', '落星涧', '无回谷', '藏经残界', '血月秘境'],
  river: ['碧水河', '忘川渡', '清溪', '镜湖', '沧浪江', '芦花渡'],
  wild: ['断魂岭', '乱石岗', '黑风岭', '枯木林', '苍狼坡', '落鹰崖', '迷雾林', '荒骨原', '野猪林', '寒鸦岭', '无名丘', '铁壁峰'],
};

/** 局部确定性 PRNG（mulberry32），不占用 GameState 的 rngCounter，保证地图只由 seed 决定 */
function makeWorldRng(seed: number): () => number {
  let a = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(arr: T[], rng: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function randRange(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

/** 由 seed 生成 24 格世界（纯函数、可回放） */
export function generateWorld(seed: number): WorldTile[] {
  const rng = makeWorldRng(seed);
  const types = shuffle(TYPE_QUOTA, rng);
  const counters: Partial<Record<TileType, number>> = {};
  const usedNames = new Set<string>();
  const tiles: WorldTile[] = [];
  for (let i = 0; i < TILE_COUNT; i++) {
    const type = types[i];
    const info = TILE_INFO[type];
    const pool = NAME_POOL[type];
    let idx = counters[type] ?? 0;
    counters[type] = idx + 1;
    let name = pool[idx % pool.length];
    if (usedNames.has(name)) {
      name = `${name}·${idx + 1}`;
    }
    usedNames.add(name);
    tiles.push({
      id: i,
      x: i % WORLD_COLS,
      y: Math.floor(i / WORLD_COLS),
      type,
      name,
      qi: randRange(rng, info.qi[0], info.qi[1]),
      danger: randRange(rng, info.danger[0], info.danger[1]),
    });
  }
  return tiles;
}

export function tileAt(world: WorldTile[], id: number): WorldTile | undefined {
  if (id < 0 || id >= world.length) return undefined;
  return world[id];
}

export function tileAtXY(world: WorldTile[], x: number, y: number): WorldTile | undefined {
  if (x < 0 || x >= WORLD_COLS || y < 0 || y >= WORLD_ROWS) return undefined;
  return world[y * WORLD_COLS + x];
}

/** 玩家出生地：优先城镇，其次村落，最后 0 号格 */
export function startPos(world: WorldTile[]): number {
  const town = world.find((t) => t.type === 'town');
  if (town) return town.id;
  const village = world.find((t) => t.type === 'village');
  if (village) return village.id;
  return 0;
}

/** 四邻相邻判定 */
export function isAdjacent(world: WorldTile[], a: number, b: number): boolean {
  const ta = tileAt(world, a);
  const tb = tileAt(world, b);
  if (!ta || !tb) return false;
  return Math.abs(ta.x - tb.x) + Math.abs(ta.y - tb.y) === 1;
}

/** 相邻格 id 列表（四邻） */
export function neighborsOf(world: WorldTile[], id: number): number[] {
  const t = tileAt(world, id);
  if (!t) return [];
  const out: number[] = [];
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const n = tileAtXY(world, t.x + dx, t.y + dy);
    if (n) out.push(n.id);
  }
  return out;
}

/** 灵气对修炼效率的倍率：每点灵气 +15% */
export function tileQiMultiplier(tile: WorldTile | undefined): number {
  if (!tile) return 1;
  return 1 + tile.qi * 0.15;
}

/** 地格对事件权重的偏向：危险越高危机事件越多，秘境更易出奇遇 */
export function eventWeightBias(category: string, tile: WorldTile | undefined): number {
  if (!tile) return 1;
  if (category === 'crisis') return 1 + 0.5 * tile.danger;
  if (category === 'adventure' && tile.type === 'secret') return 1.5;
  if (category === 'daily' && (tile.type === 'town' || tile.type === 'village')) return 1.25;
  return 1;
}

export function tileLabel(tile: WorldTile | undefined): string {
  return tile ? TILE_INFO[tile.type].label : '';
}
