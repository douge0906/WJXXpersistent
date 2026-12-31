// 万劫问仙 · 传送阵规则：到访过的传送阵自动激活，在任意传送阵处可耗灵石传往其它已激活传送阵
import type { GameState, Position } from './types';
import { addJournal } from './game';
import type { Poi, World } from '../world/world';

/** 基础路费（灵石） */
export const TELEPORT_BASE_COST = 10;
/** 每远 1 格增加的路费（灵石） */
export const TELEPORT_COST_PER_TILE = 0.5;

export interface TeleportNode {
  id: string;
  name: string;
  x: number;
  y: number;
  /** 是否已激活（亲身到访过该传送阵） */
  activated: boolean;
  /** 是否为当前所立之阵 */
  isCurrent: boolean;
  distance: number;
  cost: number;
}

export interface TeleportCheck {
  ok: boolean;
  msg: string;
  cost?: number;
}

export interface TeleportResult {
  ok: boolean;
  msg: string;
  cost?: number;
  targetId?: string;
  targetName?: string;
}

/** 世界中全部传送阵地标 */
export function teleportPois(world: World): Poi[] {
  return world.pois.filter((p) => p.kind === 'teleport');
}

/** 传送阵是否已激活：亲身到访过该地标即可 */
export function isTeleportActivated(state: GameState, poiId: string): boolean {
  return state.visitedPoiIds.includes(poiId);
}

/** 两座传送阵之间的路费（灵石）：基础 10，每远 1 格加 0.5，四舍五入 */
export function teleportCost(from: Pick<Position, 'x' | 'y'>, to: Pick<Position, 'x' | 'y'>): number {
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  return Math.max(TELEPORT_BASE_COST, Math.round(TELEPORT_BASE_COST + dist * TELEPORT_COST_PER_TILE));
}

/** 列出全部传送阵（含激活状态、距当前阵的距离与路费） */
export function teleportNodes(world: World, state: GameState, fromPoiId: string): TeleportNode[] {
  const from = world.pois.find((p) => p.id === fromPoiId && p.kind === 'teleport');
  return teleportPois(world).map((p) => ({
    id: p.id,
    name: p.name,
    x: p.x,
    y: p.y,
    activated: isTeleportActivated(state, p.id),
    isCurrent: p.id === fromPoiId,
    distance: from ? Math.hypot(p.x - from.x, p.y - from.y) : 0,
    cost: from ? teleportCost(from, p) : TELEPORT_BASE_COST,
  }));
}

/** 校验能否从 fromPoiId 传送至 targetPoiId */
export function teleportCheck(
  state: GameState,
  world: World,
  fromPoiId: string,
  targetPoiId: string,
): TeleportCheck {
  const from = world.pois.find((p) => p.id === fromPoiId && p.kind === 'teleport');
  if (!from) return { ok: false, msg: '此处并无传送阵。' };
  const target = world.pois.find((p) => p.id === targetPoiId && p.kind === 'teleport');
  if (!target) return { ok: false, msg: '并无此传送阵。' };
  if (from.id === target.id) return { ok: false, msg: '你已在此阵之中。' };
  const nodes = teleportNodes(world, state, from.id);
  const targetNode = nodes.find((n) => n.id === target.id);
  const cost = targetNode ? targetNode.cost : teleportCost(from, target);
  if (!isTeleportActivated(state, target.id)) {
    return { ok: false, msg: `「${target.name}」尚未激活，需亲身到访过此阵方可传送。`, cost };
  }
  if (state.character.spiritStones < cost) {
    return {
      ok: false,
      msg: `灵石不足：需 ${cost}，现有 ${state.character.spiritStones}。`,
      cost,
    };
  }
  return { ok: true, msg: `可耗 ${cost} 灵石传送至「${target.name}」。`, cost };
}

/** 执行传送：扣灵石、移动到目标阵、记入见闻 */
export function teleportTo(
  state: GameState,
  world: World,
  fromPoiId: string,
  targetPoiId: string,
): TeleportResult {
  const check = teleportCheck(state, world, fromPoiId, targetPoiId);
  if (!check.ok) return { ok: false, msg: check.msg };
  const from = world.pois.find((p) => p.id === fromPoiId);
  const target = world.pois.find((p) => p.id === targetPoiId);
  if (!from || !target) return { ok: false, msg: '并无此传送阵。' };
  const cost = check.cost ?? 0;
  state.character.spiritStones -= cost;
  state.position.x = target.x + 0.5;
  state.position.y = target.y + 0.5;
  const msg = `于「${from.name}」启阵，耗 ${cost} 灵石，瞬息抵达「${target.name}」。`;
  addJournal(state, `传送至 ${target.name}`, msg, 'explore');
  return { ok: true, msg, cost, targetId: target.id, targetName: target.name };
}
