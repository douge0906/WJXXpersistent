// 万劫问仙 · 世界模拟层（P15）
// 纯规则确定性内核：灵气潮汐 / 地格资源 / 世界大事件 / 编年史，全部使用 hash01(seed, turn, ...) 不耗 rngCounter。
import { WORLD_COLS, tileAt } from './world';
import { hash01 } from './npc';
import { WORLD_EVENT_BY_ID } from '../content/world-events';
import type {
  ChronicleEntry,
  GameState,
  QiTide,
  TileResourceState,
  WorldEventState,
  WorldRumor,
  WorldTile,
} from './types';

export const REGION_COUNT = 4;
export const TIDE_PERIOD = 24;
export const CHRONICLE_MAX = 200;
export const RUMOR_MAX = 40;

/** 地格所属区域：6×4 地图按列均分为 0..3 区 */
export function tileRegion(tile: WorldTile): number {
  return Math.max(0, Math.min(REGION_COUNT - 1, Math.floor((tile.x * REGION_COUNT) / WORLD_COLS)));
}

/** 字符串哈希（用于把 factionId 等混入 hash01 的第三个参数） */
export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 根据地形推导地格资源类型 */
export function resourceKindForTile(type: WorldTile['type']): TileResourceState['kind'] {
  switch (type) {
    case 'spirit':
      return 'spirit_vein';
    case 'herb':
      return 'herb_field';
    case 'secret':
      return 'ore';
    case 'wild':
      return 'beast';
    default:
      return 'none';
  }
}

/** 初始化地格资源状态（按地形生成储量与年恢复量） */
export function initTileResources(state: GameState): TileResourceState[] {
  const out: TileResourceState[] = [];
  for (const tile of state.world ?? []) {
    const kind = resourceKindForTile(tile.type);
    let amount = 0;
    let regen = 0;
    if (kind === 'spirit_vein') {
      amount = 80;
      regen = 12;
    } else if (kind === 'herb_field') {
      amount = 70;
      regen = 10;
    } else if (kind === 'ore') {
      amount = 60;
      regen = 6;
    } else if (kind === 'beast') {
      amount = 55;
      regen = 8;
    }
    out.push({ tileId: tile.id, kind, amount, regenPerYear: regen, exhausted: amount <= 0 });
  }
  return out;
}

/** 初始化 4 个区域的灵气潮汐（按 seed 抖动相位，保证 120 月内必出现 flow） */
export function initQiTides(state: GameState): QiTide[] {
  const out: QiTide[] = [];
  for (let regionId = 0; regionId < REGION_COUNT; regionId++) {
    const roll = hash01(state.seed, 17, regionId + 1);
    let phase: QiTide['phase'] = 'normal';
    if (roll < 0.34) phase = 'ebb';
    else if (roll < 0.67) phase = 'normal';
    else phase = 'flow';
    const intensity = phase === 'flow' ? 60 + Math.floor(hash01(state.seed, 19, regionId + 1) * 36)
      : phase === 'normal' ? 40 + Math.floor(hash01(state.seed, 19, regionId + 1) * 25)
      : 20 + Math.floor(hash01(state.seed, 19, regionId + 1) * 25);
    out.push({ phase, intensity, regionId, sinceTurn: 0 });
  }
  return out;
}

/** 找到地格对应的潮汐 */
function tideOfTile(state: GameState, tileId: number): QiTide | undefined {
  const tile = tileAt(state.world ?? [], tileId);
  if (!tile) return undefined;
  const regionId = tileRegion(tile);
  return (state.qiTides ?? []).find((t) => t.regionId === regionId);
}

/** 地格有效灵气倍率：基础倍率 × 潮汐修正（涨潮 +25%，退潮 -25%） */
export function effectiveTileQi(state: GameState, tile: WorldTile | undefined): number {
  if (!tile) return 1;
  const base = 1 + tile.qi * 0.15;
  const tide = tideOfTile(state, tile.id);
  let mult = 1;
  if (tide) {
    if (tide.phase === 'flow') mult += 0.25;
    else if (tide.phase === 'ebb') mult -= 0.25;
  }
  // 地格资源耗尽会让灵气衰减
  const res = (state.tileResources ?? []).find((r) => r.tileId === tile.id);
  if (res && res.exhausted && res.kind !== 'none') mult *= 0.8;
  return Math.max(0.35, base * mult);
}

/** 每月推进灵气潮汐：每 6 月重新判定相位与强度，保证 120 月内出现 flow */
export function tickQiTide(state: GameState, turn: number): void {
  if (!state.qiTides) state.qiTides = initQiTides(state);
  for (const tide of state.qiTides) {
    if ((turn + tide.regionId * 3) % 6 !== 0) continue;
    const roll = hash01(state.seed, turn + 101, tide.regionId + 3);
    let phase: QiTide['phase'] = 'normal';
    if (roll < 0.3) phase = 'ebb';
    else if (roll < 0.65) phase = 'normal';
    else phase = 'flow';
    const intensity = phase === 'flow' ? 60 + Math.floor(hash01(state.seed, turn + 103, tide.regionId) * 36)
      : phase === 'normal' ? 40 + Math.floor(hash01(state.seed, turn + 103, tide.regionId) * 25)
      : 20 + Math.floor(hash01(state.seed, turn + 103, tide.regionId) * 25);
    if (tide.phase !== phase) {
      tide.phase = phase;
      tide.intensity = intensity;
      tide.sinceTurn = turn;
      if (phase === 'flow') {
        addChronicle(state, {
          scope: { world: true },
          kind: 'tide',
          title: '灵潮涌动',
          text: `第${tide.regionId + 1}域灵气涨潮，修行事半功倍。`,
          importance: 2,
        });
        // 灵潮涌动大事件：强度不低于 60 且该区无进行中的灵潮事件
        const activeId = state.worldEvents?.find((e) => e.templateId === 'we_spirit_tide' && e.scope.regionId === tide.regionId && e.endsTurn !== null && e.endsTurn > turn);
        if (intensity >= 60 && !activeId) {
          spawnWorldEvent(state, 'we_spirit_tide', { regionId: tide.regionId });
        }
      }
    }
  }
}

/** 地格资源月度恢复与枯竭判定 */
export function tickResources(state: GameState, turn: number): void {
  if (!state.tileResources) state.tileResources = initTileResources(state);
  for (const r of state.tileResources) {
    if (r.kind === 'none') continue;
    if (r.exhausted) continue;
    const regen = r.regenPerYear / 12;
    r.amount = Math.max(0, Math.min(100, r.amount + regen));
    if (r.amount <= 0.001) {
      r.exhausted = true;
    }
  }
  // 每年检查一次枯竭状态
  if (turn % 12 === 0 && turn > 0) {
    for (const r of state.tileResources) {
      if (r.kind !== 'none' && r.amount <= 0.001) r.exhausted = true;
    }
  }
}

/** 当前激活的世界大事件 */
export function activeWorldEvents(state: GameState): WorldEventState[] {
  const turn = state.turn;
  return (state.worldEvents ?? []).filter((e) => e.endsTurn === null || e.endsTurn > turn);
}

/** 生成一个唯一 id 的世界大事件 */
function nextWorldEventId(state: GameState, templateId: string): string {
  return `evt_${templateId}_${String(state.turn).padStart(4, '0')}`;
}

/** 触发一个世界大事件（规则层生成并公告，返回事件对象） */
export function spawnWorldEvent(
  state: GameState,
  templateId: string,
  scope: WorldEventState['scope'] = {},
  reason?: string,
): WorldEventState | null {
  const tpl = WORLD_EVENT_BY_ID[templateId];
  if (!tpl) return null;
  if (!state.worldEvents) state.worldEvents = [];
  const existing = state.worldEvents.find(
    (e) => e.templateId === templateId && (e.endsTurn === null || e.endsTurn > state.turn) && JSON.stringify(e.scope) === JSON.stringify(scope),
  );
  if (existing) return existing;
  const ev: WorldEventState = {
    id: nextWorldEventId(state, templateId),
    templateId,
    title: tpl.title,
    startedTurn: state.turn,
    endsTurn: state.turn + tpl.durationMonths,
    scope,
    severity: tpl.severity,
    announced: true,
    ...(reason ? { reason: reason.slice(0, 40) } : {}),
  };
  state.worldEvents.push(ev);
  if (state.worldEvents.length > 30) state.worldEvents.splice(0, state.worldEvents.length - 30);
  addChronicle(state, {
    scope: { ...scope, world: scope.tileId === undefined && scope.factionId === undefined && scope.regionId === undefined ? true : undefined },
    kind: 'event',
    title: tpl.title,
    text: reason ? `${tpl.text}（缘由：${reason.slice(0, 40)}）` : tpl.text,
    importance: tpl.severity === 'storm' ? 3 : 2,
  });
  pushRumor(state, {
    topic: 'event',
    text: reason ? `${tpl.text.slice(0, 48)}（${reason.slice(0, 10)}）`.slice(0, 58) : tpl.text.slice(0, 58),
    truth: 70,
    aboutTileId: scope.tileId,
    aboutFactionId: scope.factionId,
  });
  return ev;
}

/** 世界大事件计时：到期关闭 + 按周期/条件触发生成 */
export function tickWorldEvents(state: GameState, turn: number): void {
  if (!state.worldEvents) state.worldEvents = [];
  const active = (id: string) => state.worldEvents!.some((e) => e.templateId === id && (e.endsTurn === null || e.endsTurn > turn));

  // 1) 周期事件
  if (turn > 0 && turn % 36 === 0 && !active('we_auction')) {
    spawnWorldEvent(state, 'we_auction');
  }
  if (turn > 0 && turn % 60 === 0 && !active('we_secret_realm')) {
    const treasuryOk = (state.factionStates ?? []).some((f) => f.treasury >= 200) || (state.factionStates ?? []).length === 0;
    if (treasuryOk) spawnWorldEvent(state, 'we_secret_realm');
  }
  if (turn > 0 && turn % 84 === 0 && !active('we_ancient_ruin')) {
    spawnWorldEvent(state, 'we_ancient_ruin');
  }
  if (turn > 0 && turn % 48 === 0 && !active('we_beast_tide')) {
    spawnWorldEvent(state, 'we_beast_tide');
  }

  // 2) 条件事件：灵虫灾（药田枯竭 >= 2）
  if (!active('we_plague')) {
    let exhaustedHerb = 0;
    for (const r of state.tileResources ?? []) {
      if (r.kind === 'herb_field' && r.exhausted) exhaustedHerb += 1;
    }
    if (exhaustedHerb >= 2) spawnWorldEvent(state, 'we_plague');
  }

  // 3) 条件事件：宗门大战（立场极恶且双方实力雄厚）
  if (!active('we_sect_war') && state.factionStates && state.factionStates.length >= 2) {
    for (const fs of state.factionStates) {
      const f = state.factions.find((x) => x.id === fs.id);
      if (!f || f.power < 50) continue;
      for (const [targetId, stance] of Object.entries(fs.stance)) {
        if (stance > -60) continue;
        const tf = state.factions.find((x) => x.id === targetId);
        if (!tf || tf.power < 50) continue;
        if (hash01(state.seed, turn + 211, hashStr(fs.id) ^ hashStr(targetId)) < 0.25) {
          spawnWorldEvent(state, 'we_sect_war', { factionId: fs.id });
          break;
        }
      }
      if (active('we_sect_war')) break;
    }
  }

  // 4) 到期关闭
  for (const ev of state.worldEvents) {
    if (ev.endsTurn !== null && ev.endsTurn <= turn) {
      ev.endsTurn = turn;
    }
  }
  state.worldEvents = state.worldEvents.filter((e) => e.endsTurn === null || e.endsTurn > turn);
}

/** 给当前状态补一条编年史（上限 200，重要优先保留） */
export function addChronicle(
  state: GameState,
  entry: Omit<ChronicleEntry, 'id' | 'turn' | 'year' | 'month' | 'seen'>,
): ChronicleEntry {
  if (!state.chronicle) state.chronicle = [];
  const id = state.chronicle.length > 0 ? Math.max(...state.chronicle.map((c) => c.id)) + 1 : 1;
  const full: ChronicleEntry = {
    ...entry,
    id,
    turn: state.turn,
    year: state.year,
    month: state.month,
    seen: false,
  };
  state.chronicle.push(full);
  if (state.chronicle.length > CHRONICLE_MAX) {
    // 先丢最旧的 importance=1，再丢最旧的 2，最后丢最旧的 3
    for (let imp = 1; imp <= 3; imp++) {
      const idx = state.chronicle.findIndex((c) => c.importance === imp);
      if (idx >= 0) {
        state.chronicle.splice(idx, 1);
        break;
      }
    }
    if (state.chronicle.length > CHRONICLE_MAX) {
      state.chronicle.splice(0, state.chronicle.length - CHRONICLE_MAX);
    }
  }
  return full;
}

/** 推一条市井传闻（纯展示态，不入指纹；上限 40） */
export function pushRumor(
  state: GameState,
  rumor: Omit<WorldRumor, 'id' | 'createdTurn' | 'expiresTurn'> & { expiresTurn?: number },
): WorldRumor {
  if (!state.rumors) state.rumors = [];
  const id = state.rumors.length > 0 ? Math.max(...state.rumors.map((r) => r.id)) + 1 : 1;
  const full: WorldRumor = {
    ...rumor,
    id,
    createdTurn: state.turn,
    expiresTurn: rumor.expiresTurn ?? state.turn + 12,
  };
  state.rumors.push(full);
  if (state.rumors.length > RUMOR_MAX) {
    state.rumors.splice(0, state.rumors.length - RUMOR_MAX);
  }
  return full;
}

/** 每月清理过期传闻 */
export function tickRumors(state: GameState): void {
  if (!state.rumors) return;
  state.rumors = state.rumors.filter((r) => r.expiresTurn > state.turn);
  if (state.rumors.length > RUMOR_MAX) state.rumors.splice(0, state.rumors.length - RUMOR_MAX);
}

/** 初始化世界模拟状态（startGame 末尾调用） */
export function initWorldState(state: GameState): void {
  if (!state.tileResources) state.tileResources = initTileResources(state);
  if (!state.qiTides) state.qiTides = initQiTides(state);
  if (!state.worldEvents) state.worldEvents = [];
  if (!state.chronicle) state.chronicle = [];
  if (!state.rumors) state.rumors = [];
  if (!state.relationshipEdges) state.relationshipEdges = [];
}

/** P19：把经 validator 校验的世界提案落到规则层（模板白名单内触发，不携带数值效果） */
export function applyWorldProposal(
  state: GameState,
  prop: { templateId: string; regionId?: number; reason: string },
): WorldEventState | null {
  const tpl = WORLD_EVENT_BY_ID[prop.templateId];
  if (!tpl) return null;
  const scope: WorldEventState['scope'] = {};
  if (prop.regionId !== undefined) scope.regionId = prop.regionId;
  const ev = spawnWorldEvent(state, prop.templateId, scope, prop.reason);
  if (!ev) return null;
  return ev;
}

/** 世界模拟总入口：由 social.tickWorld 调用 */
export function tickWorldSim(state: GameState): void {
  const turn = state.turn;
  if (!state.tileResources) initWorldState(state);
  tickQiTide(state, turn);
  tickResources(state, turn);
  tickWorldEvents(state, turn);
  tickRumors(state);
}
