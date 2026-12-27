import { getRealm, GIVEN_NAMES, SURNAMES } from './constants';
import type { Faction, KarmaEntry, Npc, WorldTile } from './types';

/** 局部确定性随机（mulberry32），不消耗 GameState.rngCounter，保证世界演化可回放且不影响事件随机序列 */
export function makeLocalRng(seed: number): () => number {
  let a = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 混合哈希 → [0,1)，用于按 (seed, turn, id) 取确定性随机数 */
export function hash01(seed: number, a: number, b = 0): number {
  let h = (seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca77)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

const FACTION_DEFS: Omit<Faction, 'territory'>[] = [
  { id: 'qingyun', name: '青云宗', alignment: '正道', power: 72, wealth: 55, relation: 5 },
  { id: 'xuantian', name: '玄天剑宗', alignment: '正道', power: 68, wealth: 48, relation: 0 },
  { id: 'xuehe', name: '血河魔教', alignment: '魔道', power: 64, wealth: 40, relation: -25 },
  { id: 'wanbao', name: '万宝商盟', alignment: '商盟', power: 45, wealth: 85, relation: 10 },
  { id: 'sanxiu', name: '散修联盟', alignment: '散修', power: 35, wealth: 25, relation: 15 },
];

const ROLES = ['散修', '行脚商人', '宗门弟子', '长老', '丹师', '器师', '游方剑客', '药师', '符师', '驭兽师'];
const TRAITS = ['豪爽', '谨慎', '贪婪', '重义', '记仇', '孤僻', '热忱', '多疑', '豁达', '执拗'];

/** 生成 5 个势力，并把宗门/城镇/灵脉格分配给势力作为驻地 */
export function generateFactions(world: WorldTile[], seed: number): Faction[] {
  const rng = makeLocalRng(seed ^ 0x5f3759df);
  const sectTiles = world.filter((t) => t.type === 'sect').map((t) => t.id);
  const towns = world.filter((t) => t.type === 'town').map((t) => t.id);
  const spirits = world.filter((t) => t.type === 'spirit').map((t) => t.id);
  const wilds = world.filter((t) => t.type === 'wild').map((t) => t.id);
  const pickFrom = (arr: number[], n: number): number[] => {
    const out: number[] = [];
    for (let i = 0; i < n && arr.length > 0; i++) {
      const idx = Math.floor(rng() * arr.length);
      out.push(arr.splice(idx, 1)[0]);
    }
    return out;
  };
  const territoryBy: number[][] = [
    [...pickFrom(sectTiles, 1), ...pickFrom(towns, 1)],
    [...pickFrom(sectTiles, 1), ...pickFrom(spirits, 1)],
    [...pickFrom(wilds, 1), ...pickFrom(wilds, 1)],
    pickFrom(towns, 1),
    pickFrom(wilds, 1),
  ];
  return FACTION_DEFS.map((f, i) => ({
    ...f,
    power: f.power + Math.floor(rng() * 15) - 7,
    wealth: f.wealth + Math.floor(rng() * 15) - 7,
    territory: territoryBy[i] ?? [],
  }));
}

/** 生成一局 NPC 池（40-56 人），活跃环 14-20 人 */
export function generateNpcs(world: WorldTile[], factions: Faction[], seed: number, count?: number): Npc[] {
  const rng = makeLocalRng(seed ^ 0x2545f491);
  const total = count ?? 40 + Math.floor(rng() * 17);
  const usedNames = new Set<string>();
  const npcs: Npc[] = [];
  const tileIds = world.map((t) => t.id);
  for (let i = 0; i < total; i++) {
    let name = '';
    for (let tries = 0; tries < 20; tries++) {
      const s = SURNAMES[Math.floor(rng() * SURNAMES.length)];
      const g = GIVEN_NAMES[Math.floor(rng() * GIVEN_NAMES.length)];
      const cand = s + g;
      if (!usedNames.has(cand)) {
        name = cand;
        break;
      }
    }
    if (!name) name = `${SURNAMES[i % SURNAMES.length]}客${i}`;
    usedNames.add(name);

    const faction = factions[Math.floor(rng() * factions.length)];
    // 境界 0-5 加权，偏向低境
    const roll = rng();
    let realmId = 0;
    if (roll > 0.95) realmId = 5;
    else if (roll > 0.86) realmId = 4;
    else if (roll > 0.72) realmId = 3;
    else if (roll > 0.5) realmId = 2;
    else if (roll > 0.25) realmId = 1;
    const realm = getRealm(realmId);
    const age = 16 + Math.floor(rng() * Math.max(1, realm.lifespan - 20));
    const loc =
      faction.territory.length > 0 && rng() < 0.6
        ? faction.territory[Math.floor(rng() * faction.territory.length)]
        : tileIds[Math.floor(rng() * tileIds.length)];
    const role = faction.alignment === '散修' ? '散修' : ROLES[Math.floor(rng() * ROLES.length)];
    npcs.push({
      id: i,
      name,
      role,
      factionId: faction.id,
      locationId: loc,
      realmId,
      age,
      lifespan: realm.lifespan,
      alive: true,
      active: false,
      trait: TRAITS[Math.floor(rng() * TRAITS.length)],
      trust: 10 + Math.floor(rng() * 15),
      grudge: 0,
      gratitude: 0,
      memories: [],
      lastMetTurn: -999,
      met: false,
    });
  }
  // 活跃环：把前 14-20 个设为 active（按境界/年龄分散），其余只在被访问时进入
  const activeCount = 14 + Math.floor(rng() * 7);
  for (let i = 0; i < Math.min(activeCount, npcs.length); i++) {
    npcs[i].active = true;
  }
  return npcs;
}

export function npcById(npcs: Npc[], id: number): Npc | undefined {
  return npcs.find((n) => n.id === id);
}

export function factionOf(factions: Faction[], id: string): Faction | undefined {
  return factions.find((f) => f.id === id);
}

/** 返回某地格上存活的 NPC */
export function npcsAt(npcs: Npc[], tileId: number): Npc[] {
  return npcs.filter((n) => n.alive && n.locationId === tileId);
}

/** 世界的因果条目数统计 */
export function karmaStats(karma: KarmaEntry[]): { created: number; resolved: number; rate: number } {
  const created = karma.length;
  const resolved = karma.filter((k) => k.resolved && !k.failed).length;
  return { created, resolved, rate: created === 0 ? 0 : resolved / created };
}
