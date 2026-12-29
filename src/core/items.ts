// 万劫问仙 · 物品核心逻辑（纯函数：属性汇总、购买、服丹、获得物品）
import {
  BEAST_BY_ID,
  PILL_BY_ID,
  TECHNIQUE_BY_ID,
  TREASURE_BY_ID,
  GRADE_REALM,
  type ItemGrade,
  type PillDef,
  type ShopEntry,
} from '../content/items';
import { getRealm } from './constants';
import { tileAt } from './world';
import type { Attributes, Character, GameState } from './types';

function clampAttr(v: number): number {
  return Math.max(1, Math.min(100, v));
}

/** 当前拥有的灵兽 */
export function ownedBeast(c: Character) {
  return c.spiritBeast ? BEAST_BY_ID[c.spiritBeast] : undefined;
}

/** 有效四维：基础属性 + 灵兽被动（法诀/灵宝被动在获得时已直接加到基础属性） */
export function effectiveAttributes(c: Character): Attributes {
  const base = c.attributes;
  const beast = ownedBeast(c);
  const p = beast?.passive ?? {};
  const luck = (base.luck + (p.luck ?? 0) + (beast?.luckBonus ?? 0));
  return {
    comprehension: clampAttr(base.comprehension + (p.comprehension ?? 0)),
    physique: clampAttr(base.physique + (p.physique ?? 0)),
    luck: clampAttr(luck),
    mood: clampAttr(base.mood + (p.mood ?? 0)),
  };
}

/** 突破成功率加成（百分点）：法诀 + 灵宝 + 灵兽 + 破境丹 */
export function breakthroughBonusOf(c: Character): number {
  let bonus = 0;
  for (const id of c.techniques) bonus += TECHNIQUE_BY_ID[id]?.breakthroughBonus ?? 0;
  for (const id of c.treasures) bonus += TREASURE_BY_ID[id]?.breakthroughBonus ?? 0;
  bonus += ownedBeast(c)?.breakthroughBonus ?? 0;
  bonus += Number(c.flags['pill_breakthrough_bonus'] ?? 0);
  return bonus;
}

export function attackBonusOf(c: Character): number {
  let bonus = 0;
  for (const id of c.treasures) bonus += TREASURE_BY_ID[id]?.attackBonus ?? 0;
  return bonus;
}

export function defenseBonusOf(c: Character): number {
  let bonus = 0;
  for (const id of c.treasures) bonus += TREASURE_BY_ID[id]?.defenseBonus ?? 0;
  return bonus;
}

/** 获得法诀/灵宝：把其被动属性直接加到基础属性上（已拥有则不重复） */
export function grantTechnique(c: Character, id: string): boolean {
  const t = TECHNIQUE_BY_ID[id];
  if (!t || c.techniques.includes(id)) return false;
  c.techniques.push(id);
  if (t.passive) applyPassiveToBase(c, t.passive);
  return true;
}

export function grantTreasure(c: Character, id: string): boolean {
  const t = TREASURE_BY_ID[id];
  if (!t || c.treasures.includes(id)) return false;
  c.treasures.push(id);
  if (t.passive) applyPassiveToBase(c, t.passive);
  // P21：星剑认主标记（供「剑道问鼎」结局判定）
  if (id === 'tre_star_sword') c.flags['star_sword'] = true;
  return true;
}

/** 获得灵兽：占用唯一灵兽位（旧灵兽离去，其被动随 slot 变化） */
export function grantBeast(c: Character, id: string): boolean {
  const b = BEAST_BY_ID[id];
  if (!b) return false;
  c.spiritBeast = id;
  return true;
}

function applyPassiveToBase(c: Character, p: Partial<Attributes>): void {
  for (const [k, v] of Object.entries(p)) {
    const key = k as keyof Attributes;
    c.attributes[key] = clampAttr(c.attributes[key] + (v as number));
  }
}

/** 是否已拥有该商品（丹药可重复购买） */
export function ownsEntry(c: Character, entry: ShopEntry): boolean {
  if (entry.kind === 'technique') return c.techniques.includes(entry.id);
  if (entry.kind === 'treasure') return c.treasures.includes(entry.id);
  if (entry.kind === 'beast') return c.spiritBeast === entry.id;
  return false;
}

/** 境界是否达到商品品阶门槛 */
export function meetsGrade(c: Character, grade: ItemGrade): boolean {
  return c.realmId >= GRADE_REALM[grade];
}

/** 能否购买（在城镇、境界够、灵石够、未拥有） */
export function canBuy(state: GameState, entry: ShopEntry): { ok: boolean; reason: string } {
  const c = state.character;
  const tile = tileAt(state.world ?? [], state.pos ?? -1);
  if (!tile || tile.type !== 'town') return { ok: false, reason: '需在城镇坊市' };
  if (ownsEntry(c, entry)) return { ok: false, reason: '已拥有' };
  if (!meetsGrade(c, entry.grade)) return { ok: false, reason: `需${getRealm(GRADE_REALM[entry.grade]).name}境` };
  if (c.spiritStones < entry.price) return { ok: false, reason: '灵石不足' };
  return { ok: true, reason: '' };
}

/** 购买：成功返回新状态，失败原样返回 */
export function buyEntry(state: GameState, entry: ShopEntry): GameState {
  const check = canBuy(state, entry);
  if (!check.ok) return state;
  const s: GameState = {
    ...state,
    character: {
      ...state.character,
      attributes: { ...state.character.attributes },
      techniques: [...state.character.techniques],
      treasures: [...state.character.treasures],
      pills: { ...state.character.pills },
      flags: { ...state.character.flags },
    },
    logs: [...state.logs],
  };
  const c = s.character;
  c.spiritStones -= entry.price;
  if (entry.kind === 'technique') grantTechnique(c, entry.id);
  else if (entry.kind === 'treasure') grantTreasure(c, entry.id);
  else if (entry.kind === 'beast') grantBeast(c, entry.id);
  else c.pills[entry.id] = (c.pills[entry.id] ?? 0) + 1;
  s.logs.push({
    year: s.year,
    month: s.month,
    age: c.age,
    text: `在坊市购得【${entry.name}】，花费 ${entry.price} 灵石。`,
    kind: 'system',
  });
  if (s.logs.length > 200) s.logs.splice(0, s.logs.length - 200);
  return s;
}

/** 平时服用丹药：成功返回新状态，失败原样返回 */
export function useDailyPill(state: GameState, pillId: string): GameState {
  const def = PILL_BY_ID[pillId];
  if (!def || def.use === 'combat') return state;
  const c0 = state.character;
  if ((c0.pills[pillId] ?? 0) <= 0) return state;
  const s: GameState = {
    ...state,
    character: {
      ...state.character,
      attributes: { ...state.character.attributes },
      pills: { ...state.character.pills },
      flags: { ...state.character.flags },
    },
    logs: [...state.logs],
  };
  const c = s.character;
  c.pills[pillId] = (c.pills[pillId] ?? 0) - 1;
  if (c.pills[pillId] <= 0) delete c.pills[pillId];
  const eff = def.dailyEffect ?? {};
  const lines: string[] = [];
  if (eff.heartDemon) {
    c.heartDemon = Math.max(0, Math.min(100, c.heartDemon + eff.heartDemon));
    lines.push(`心魔 ${eff.heartDemon > 0 ? '+' : ''}${eff.heartDemon}`);
  }
  if (eff.mood) {
    c.attributes.mood = clampAttr(c.attributes.mood + eff.mood);
    lines.push(`心境 ${eff.mood > 0 ? '+' : ''}${eff.mood}`);
  }
  if (eff.cultivationRatio) {
    const need = getRealm(c.realmId).cultivationNeeded;
    const gain = Math.max(1, Math.round(need * eff.cultivationRatio));
    c.cultivation = Math.min(need, c.cultivation + gain);
    lines.push(`修为 +${gain}`);
  }
  if (eff.maxHp) {
    c.maxHp += eff.maxHp;
    c.hp = c.maxHp;
    lines.push(`气血上限 +${eff.maxHp}`);
  }
  if (eff.breakthroughBonus) {
    c.flags['pill_breakthrough_bonus'] = Number(c.flags['pill_breakthrough_bonus'] ?? 0) + eff.breakthroughBonus;
    lines.push(`下次突破成功率 +${eff.breakthroughBonus}%`);
  }
  s.logs.push({
    year: s.year,
    month: s.month,
    age: c.age,
    text: `服下【${def.name}】：${lines.join('，')}。`,
    kind: 'system',
  });
  if (s.logs.length > 200) s.logs.splice(0, s.logs.length - 200);
  return s;
}

/** 战斗内可用的丹药列表 */
export function combatPills(c: Character): { def: PillDef; count: number }[] {
  const out: { def: PillDef; count: number }[] = [];
  for (const [id, count] of Object.entries(c.pills ?? {})) {
    const def = PILL_BY_ID[id];
    if (def && def.use !== 'daily' && count > 0) out.push({ def, count });
  }
  return out;
}
