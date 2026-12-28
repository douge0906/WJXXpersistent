// 万劫问仙 · 情缘系统（P11）
// 关系账本：师徒 / 道侣 / 结义 / 世仇，全部落在角色 flags + NPC 账本上，可回放。
import { getRealm } from './constants';
import { factionOf, npcById } from './npc';
import type { GameState, Npc } from './types';

export type BondKind = 'mentor' | 'partner' | 'sworn' | 'enemy';
export type BondAction = 'mentor' | 'partner' | 'sworn' | 'breakup';

export interface BondInfo {
  kind: BondKind;
  /** 对方 NPC id */
  npcId: number;
  /** 结缘时的回合 */
  since: number;
}

interface BondStore {
  bonds: BondInfo[];
}

const BOND_FLAG = 'bonds';

function loadBonds(state: GameState): BondInfo[] {
  const raw = state.character.flags[BOND_FLAG];
  if (typeof raw !== 'string' || raw.length === 0) return [];
  try {
    const parsed = JSON.parse(raw) as { bonds?: BondInfo[] };
    return Array.isArray(parsed.bonds) ? parsed.bonds : [];
  } catch {
    return [];
  }
}

function saveBonds(state: GameState, bonds: BondInfo[]): void {
  state.character.flags[BOND_FLAG] = JSON.stringify({ bonds } satisfies BondStore);
}

/** 全部情缘关系（含已失效的旧关系，调用方按 alive 过滤） */
export function getBonds(state: GameState): BondInfo[] {
  return loadBonds(state);
}

/** 当前仍有效的关系（对方仍在世） */
export function activeBonds(state: GameState): BondInfo[] {
  return loadBonds(state).filter((b) => {
    const npc = npcById(state.npcs ?? [], b.npcId);
    return !!npc && npc.alive;
  });
}

export function bondKindOf(state: GameState, npcId: number): BondKind | null {
  const b = loadBonds(state).find((x) => x.npcId === npcId);
  return b ? b.kind : null;
}

export function bondKindLabel(kind: BondKind | null): string {
  if (kind === 'mentor') return '师徒';
  if (kind === 'partner') return '道侣';
  if (kind === 'sworn') return '结义';
  if (kind === 'enemy') return '世仇';
  return '';
}

/** 关系是否可建立：返回 null 表示可建立，否则返回原因 */
export function bondBlockReason(state: GameState, npc: Npc, action: BondAction): string | null {
  const c = state.character;
  if (!npc.alive) return '斯人已逝，往事如烟。';
  const existing = loadBonds(state).find((b) => b.npcId === npc.id);
  if (action === 'breakup') {
    return existing && (existing.kind === 'partner' || existing.kind === 'mentor' || existing.kind === 'sworn')
      ? null
      : '你们之间并无此缘。';
  }
  if (existing) return '你们已有牵引，不必再结。';
  if (npc.grudge >= 60) return '怨气太重，缘分已断。';
  if (action === 'mentor') {
    if (npc.trust < 45) return '信任未至，对方不愿收你。';
    if (npc.realmId < c.realmId) return '对方道行尚浅，难以为师。';
    if (npc.realmId - c.realmId > 4) return '对方高不可攀，不屑收徒。';
    return null;
  }
  if (action === 'partner') {
    if (npc.trust < 60 || npc.gratitude + npc.trust < 90) return '情分未到，难以托付终生。';
    if (loadBonds(state).some((b) => b.kind === 'partner' && npcById(state.npcs ?? [], b.npcId)?.alive)) return '你已有道侣，不可再结。';
    return null;
  }
  if (action === 'sworn') {
    if (npc.trust < 50) return '交情未厚，尚不敢托付生死。';
    return null;
  }
  return null;
}

export function bondAvailable(state: GameState, npc: Npc, action: BondAction): boolean {
  if (!npc.alive) return false;
  const existing = loadBonds(state).find((b) => b.npcId === npc.id);
  if (action === 'breakup') return !!existing;
  if (existing) return false;
  return bondBlockReason(state, npc, action) === null;
}

/** 执行情缘行动（不改精力，调用方 clone 后扣精力），返回描述行与是否成功 */
export function applyBondAction(
  state: GameState,
  npcId: number,
  action: BondAction,
): { ok: boolean; lines: string[] } {
  const npc = npcById(state.npcs ?? [], npcId);
  if (!npc || !npc.alive) return { ok: false, lines: [] };
  const c = state.character;
  const bonds = loadBonds(state);
  if (!bondAvailable(state, npc, action)) {
    return { ok: false, lines: [bondBlockReason(state, npc, action) ?? '时机未到。'] };
  }
  if (action === 'breakup') {
    const idx = bonds.findIndex((b) => b.npcId === npcId);
    if (idx < 0) return { ok: false, lines: ['并无旧缘可断。'] };
    const [old] = bonds.splice(idx, 1);
    if (old.kind === 'partner') c.flags['has_partner'] = false;
    saveBonds(state, bonds);
    npc.trust = Math.max(0, npc.trust - 15);
    addStateLog(state, `你与${npc.name}解了${bondKindLabel(old.kind)}之缘。`, 'event');
    return { ok: true, lines: [`你与${npc.name}解了${bondKindLabel(old.kind)}之缘（信任 -15）。`] };
  }

  if (action === 'mentor') {
    bonds.push({ kind: 'mentor', npcId, since: state.turn });
    saveBonds(state, bonds);
    c.flags['has_mentor'] = npc.id;
    npc.trust = Math.min(100, npc.trust + 8);
    const realmName = getRealm(npc.realmId).name;
    addStateLog(state, `拜${npc.name}为师，自今日起受其指点。`, 'event');
    return { ok: true, lines: [`拜${npc.name}（${realmName}境）为师，师徒之缘已结。`] };
  }
  if (action === 'partner') {
    bonds.push({ kind: 'partner', npcId, since: state.turn });
    saveBonds(state, bonds);
    c.flags['has_partner'] = npc.id;
    npc.trust = Math.min(100, npc.trust + 10);
    addStateLog(state, `你与${npc.name}结为道侣，往后长生路上有人同行。`, 'event');
    return { ok: true, lines: [`你与${npc.name}结为道侣，长生路上有人同行。`] };
  }
  if (action === 'sworn') {
    bonds.push({ kind: 'sworn', npcId, since: state.turn });
    saveBonds(state, bonds);
    npc.trust = Math.min(100, npc.trust + 12);
    addStateLog(state, `你与${npc.name}义结金兰。`, 'event');
    return { ok: true, lines: [`你与${npc.name}义结金兰，从此同气连枝。`] };
  }
  return { ok: false, lines: [] };
}

function addStateLog(state: GameState, text: string, kind: 'event' | 'system' = 'event'): void {
  state.logs.push({ year: state.year, month: state.month, age: state.character.age, text, kind });
  if (state.logs.length > 200) state.logs.splice(0, state.logs.length - 200);
}

/** 修炼效率加成：道侣同修 +8%、师尊指点 +5%，心魔高时道侣抚慰再 -2 心魔/月由 tick 处理 */
export function bondCultivationMultiplier(state: GameState): number {
  const bonds = activeBonds(state);
  let mult = 1;
  if (bonds.some((b) => b.kind === 'partner')) mult *= 1.08;
  if (bonds.some((b) => b.kind === 'mentor')) mult *= 1.05;
  return mult;
}

/** 半年一次的账本维护：道侣抚慰心魔、师徒传功、恩怨兑现。原地修改，返回日志行 */
export function tickBonds(state: GameState, turn: number): string[] {
  const lines: string[] = [];
  const bonds = activeBonds(state);
  if (bonds.length === 0) return lines;
  const c = state.character;
  const seed = state.seed;
  const h = (a: number, b: number): number => {
    // 本地确定性哈希（避免与 rng.ts 循环依赖）
    let x = (seed ^ (turn * 2654435761) ^ (a * 40503) ^ (b * 7919)) >>> 0;
    x = (x ^ (x >>> 13)) * 1274126177;
    return ((x ^ (x >>> 16)) >>> 0) % 1000 / 1000;
  };
  for (const b of bonds) {
    const npc = npcById(state.npcs ?? [], b.npcId);
    if (!npc) continue;
    if (b.kind === 'partner' && turn % 6 === 0) {
      if (c.heartDemon > 0 && h(b.npcId, 1) < 0.6) {
        const relief = 1 + Math.floor(h(b.npcId, 2) * 3);
        c.heartDemon = Math.max(0, c.heartDemon - relief);
        lines.push(`【道侣】${npc.name}陪你煮茶散心，心魔 -${relief}。`);
      }
    }
    if (b.kind === 'mentor' && turn % 12 === 0 && h(b.npcId, 3) < 0.5) {
      const gain = 4 + Math.floor(h(b.npcId, 4) * 8);
      const need = getRealm(c.realmId).cultivationNeeded;
      c.cultivation = Math.min(need, c.cultivation + gain);
      lines.push(`【师徒】${npc.name}传你一式心得，修为 +${gain}。`);
    }
    if (b.kind === 'sworn' && turn % 24 === 0 && h(b.npcId, 5) < 0.4) {
      const stones = 8 + Math.floor(h(b.npcId, 6) * 12);
      c.spiritStones += stones;
      lines.push(`【结义】${npc.name}送来灵石 ${stones}，聊表心意。`);
    }
    if (b.kind === 'enemy' && turn % 12 === 0 && h(b.npcId, 7) < 0.45) {
      const dmg = 3 + Math.floor(h(b.npcId, 8) * 6);
      c.hp = Math.max(1, c.hp - dmg);
      c.heartDemon = Math.min(100, c.heartDemon + 1);
      lines.push(`【世仇】${npc.name}遣人暗算，你负伤而归（气血 -${dmg}）。`);
    }
  }
  return lines;
}

/** 死亡/离别时：道侣离世留下心魔创伤；记录前世情缘，影响传承点 */
export function onLifeEnded(state: GameState): { bonusLegacy: number; lines: string[] } {
  const lines: string[] = [];
  let bonus = 0;
  const lives = state.character.flags['life_index'];
  for (const b of activeBonds(state)) {
    const npc = npcById(state.npcs ?? [], b.npcId);
    if (!npc) continue;
    if (b.kind === 'partner') bonus += 4;
    else if (b.kind === 'mentor') bonus += 2;
    else if (b.kind === 'sworn') bonus += 1;
    else if (b.kind === 'enemy') bonus -= 2;
    if (b.kind === 'partner' && lives !== undefined) {
      lines.push(`道侣${npc.name}执手送别，许以来世。`);
    }
  }
  return { bonusLegacy: bonus, lines };
}

/** 是否已有道侣 */
export function hasPartner(state: GameState): boolean {
  return activeBonds(state).some((b) => b.kind === 'partner');
}

export { factionOf };
