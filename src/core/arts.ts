// 万劫问仙 · 百艺系统规则层（采集 / 炼丹 / 炼器 / 符箓 / 阵法 / 御兽）
// 全部为确定性纯逻辑：概率只通过传入的 Rng 产生，UI 只负责表现与小游戏输入。
import type { Rng } from './rng';
import type { GameState } from './types';
import { chainGatherBonus } from './regionEvents';
import { caveAlchemyBonus } from './cave';
import { tryBreakthrough } from './game';
import { techniqueCultivationMult, techniqueGatherBonus } from './techniques';
import { fingerGatherBonus } from './golden';

export type ItemId =
  | 'herb_dew'
  | 'herb_fire'
  | 'herb_ice'
  | 'herb_sun'
  | 'ore_iron'
  | 'ore_cold'
  | 'crystal'
  | 'bone'
  | 'core'
  | 'boss_soul'
  | 'ghost_jade'
  | 'puppet_core';

export type Quality = 'low' | 'mid' | 'high' | 'perfect';
export type PillId = 'pill_qi' | 'pill_heal' | 'pill_break' | 'pill_spirit';
export type WeaponId = 'sword_iron' | 'sword_cold' | 'seal_crystal' | 'sword_devour' | 'puppet_arm';
export type TalismanId = 'tali_fire' | 'tali_guard' | 'tali_escape';
export type FormationId = 'ju_ling' | 'hu_shen' | 'ju_cai';
export type BeastKind = 'wolf' | 'tiger' | 'serpent';

export interface ItemDef {
  id: ItemId;
  name: string;
  kind: 'herb' | 'ore' | 'crystal' | 'beast';
  desc: string;
}

export const ITEM_DEFS: Record<ItemId, ItemDef> = {
  herb_dew: { id: 'herb_dew', name: '凝露草', kind: 'herb', desc: '晨露未晞时采下的灵草，性平温和。' },
  herb_fire: { id: 'herb_fire', name: '火灵花', kind: 'herb', desc: '生于向阳坡的火红灵花，药性炽烈。' },
  herb_ice: { id: 'herb_ice', name: '玄冰芝', kind: 'herb', desc: '寒潭边凝结冰纹的灵芝。' },
  herb_sun: { id: 'herb_sun', name: '金线参', kind: 'herb', desc: '参须如金线的百年老参。' },
  ore_iron: { id: 'ore_iron', name: '玄铁矿', kind: 'ore', desc: '铸剑最常用的灵矿。' },
  ore_cold: { id: 'ore_cold', name: '寒铁', kind: 'ore', desc: '触手生寒的奇铁，可铸利器。' },
  crystal: { id: 'crystal', name: '灵晶', kind: 'crystal', desc: '蕴含精纯灵气的晶石，百艺皆需。' },
  bone: { id: 'bone', name: '兽骨', kind: 'beast', desc: '妖兽留下的筋骨，可入药可炼器。' },
  core: { id: 'core', name: '妖丹', kind: 'beast', desc: '妖兽内丹，驯兽与炼丹的关键材料。' },
  boss_soul: { id: 'boss_soul', name: '魔君残魂', kind: 'beast', desc: '魔君罗睺陨落后残存的一缕魂火，是噬魂剑的剑引。' },
  ghost_jade: { id: 'ghost_jade', name: '镇魂玉', kind: 'beast', desc: '魔君幽姬魂飞后凝成的阴玉，可镇一切邪祟。' },
  puppet_core: { id: 'puppet_core', name: '傀儡芯核', kind: 'beast', desc: '魔君无相体内跳动的玄冥芯核，傀儡之心。' },
};

export const ITEM_IDS = Object.keys(ITEM_DEFS) as ItemId[];

// ---------- 品质 ----------

export const QUALITY_LABEL: Record<Quality, string> = {
  low: '下品',
  mid: '中品',
  high: '上品',
  perfect: '极品',
};

export const QUALITY_MULT: Record<Quality, number> = {
  low: 0.6,
  mid: 1,
  high: 1.5,
  perfect: 2.2,
};

/** 按落点距理想位（0.5）的偏差评定品质：越贴近 0.5 品质越高 */
export function judgeTiming(timing: number): Quality {
  const t = Math.max(0, Math.min(1, timing));
  const d = Math.abs(t - 0.5);
  if (d <= 0.06) return 'perfect';
  if (d <= 0.15) return 'high';
  if (d <= 0.3) return 'mid';
  return 'low';
}

// ---------- 背包 ----------

export function inventoryOf(state: GameState): Record<string, number> {
  if (!state.inventory) state.inventory = {};
  return state.inventory;
}

export function itemCount(state: GameState, id: string): number {
  return inventoryOf(state)[id] ?? 0;
}

export function addItem(state: GameState, id: string, n = 1): void {
  if (n <= 0) return;
  const inv = inventoryOf(state);
  inv[id] = (inv[id] ?? 0) + n;
}

export function removeItem(state: GameState, id: string, n = 1): boolean {
  const inv = inventoryOf(state);
  const have = inv[id] ?? 0;
  if (have < n) return false;
  if (have === n) delete inv[id];
  else inv[id] = have - n;
  return true;
}

export function hasAll(state: GameState, need: Partial<Record<string, number>>): boolean {
  for (const [id, n] of Object.entries(need)) {
    if (n && itemCount(state, id) < n) return false;
  }
  return true;
}

/** 先整单校验再扣除，任何一项不足都不扣任何材料 */
export function consumeAll(state: GameState, need: Partial<Record<string, number>>): boolean {
  if (!hasAll(state, need)) return false;
  for (const [id, n] of Object.entries(need)) {
    if (n) removeItem(state, id, n);
  }
  return true;
}

export function needText(need: Partial<Record<string, number>>): string {
  return Object.entries(need)
    .filter(([, n]) => (n ?? 0) > 0)
    .map(([id, n]) => `${inventoryLabel(id)}×${n}`)
    .join('、');
}

// ---------- 丹药 ----------

export interface PillDef {
  id: PillId;
  name: string;
  desc: string;
  need: Partial<Record<ItemId, number>>;
  effect: { kind: 'cultivation' | 'hp' | 'mp'; base: number };
}

export const PILLS: PillDef[] = [
  {
    id: 'pill_qi',
    name: '聚气丹',
    desc: '服之增长修为。',
    need: { herb_dew: 2 },
    effect: { kind: 'cultivation', base: 18 },
  },
  {
    id: 'pill_heal',
    name: '回春丹',
    desc: '服之回复气血。',
    need: { herb_dew: 1, herb_fire: 1 },
    effect: { kind: 'hp', base: 32 },
  },
  {
    id: 'pill_spirit',
    name: '凝神丹',
    desc: '服之回复灵力。',
    need: { herb_ice: 1, crystal: 1 },
    effect: { kind: 'mp', base: 28 },
  },
  {
    id: 'pill_break',
    name: '破境丹',
    desc: '以妖丹入药，服之修为大进。',
    need: { herb_ice: 1, herb_sun: 1, core: 1 },
    effect: { kind: 'cultivation', base: 60 },
  },
];

export function pillKey(id: PillId, quality: Quality): string {
  return `${id}_${quality}`;
}

export function parsePillKey(key: string): { pill: PillDef; quality: Quality } | null {
  for (const q of Object.keys(QUALITY_LABEL) as Quality[]) {
    const suffix = `_${q}`;
    if (!key.endsWith(suffix)) continue;
    const id = key.slice(0, -suffix.length);
    const pill = PILLS.find((p) => p.id === id);
    if (pill) return { pill, quality: q };
  }
  return null;
}

export interface AlchemyResult {
  ok: boolean;
  pill?: PillDef;
  quality?: Quality;
  msg: string;
}

/** 炼丹：材料足够即开炉，火候落点决定品质；材料不足则不开炉不扣料 */
export function alchemyAttempt(state: GameState, pillId: PillId, timing: number): AlchemyResult {
  const def = PILLS.find((p) => p.id === pillId);
  if (!def) return { ok: false, msg: '未知丹方' };
  if (!hasAll(state, def.need)) return { ok: false, msg: `材料不足：需 ${needText(def.need)}` };
  consumeAll(state, def.need);
  let quality = judgeTiming(timing);
  const caveBonus = caveAlchemyBonus(state);
  if (caveBonus > 0 && quality !== 'perfect') {
    let bagN = 0;
    for (const v of Object.values(state.inventory ?? {})) bagN += v;
    if ((state.playTimeMs + bagN * 7) % 100 < caveBonus) {
      quality = quality === 'low' ? 'mid' : quality === 'mid' ? 'high' : 'perfect';
    }
  }
  addItem(state, pillKey(def.id, quality), 1);
  return { ok: true, pill: def, quality, msg: `丹成：「${QUALITY_LABEL[quality]}${def.name}」` };
}

export interface PillUseResult {
  ok: boolean;
  msg: string;
  breakthrough?: string;
}

/** 服用一枚丹药（按品质倍率结算，交由规则层 clamp） */
export function usePill(state: GameState, key: string): PillUseResult {
  const parsed = parsePillKey(key);
  if (!parsed) return { ok: false, msg: '无此丹药' };
  if (!removeItem(state, key, 1)) return { ok: false, msg: '已无存货' };
  const { pill, quality } = parsed;
  const cultMult = pill.effect.kind === 'cultivation' ? techniqueCultivationMult(state) : 1;
  const amount = Math.round(pill.effect.base * QUALITY_MULT[quality] * cultMult);
  const c = state.character;
  let line = '';
  if (pill.effect.kind === 'cultivation') {
    c.cultivation += amount;
    line = `修为 +${amount}`;
  } else if (pill.effect.kind === 'hp') {
    const before = c.hp;
    c.hp = Math.min(c.maxHp, c.hp + amount);
    line = `气血 +${c.hp - before}`;
  } else {
    const before = c.mp;
    c.mp = Math.min(c.maxMp, c.mp + amount);
    line = `灵力 +${c.mp - before}`;
  }
  let breakthrough: string | undefined;
  if (pill.effect.kind === 'cultivation') {
    const realm = tryBreakthrough(state);
    if (realm) breakthrough = realm;
  }
  return {
    ok: true,
    msg: `服下「${QUALITY_LABEL[quality]}${pill.name}」：${line}${breakthrough ? `，破境 → ${breakthrough}` : ''}`,
    breakthrough,
  };
}

// ---------- 炼器 ----------

export interface WeaponDef {
  id: WeaponId;
  name: string;
  desc: string;
  need: Partial<Record<ItemId, number>>;
  /** 中品时的攻击加成 */
  bonus: number;
}

export const WEAPONS: WeaponDef[] = [
  {
    id: 'sword_iron',
    name: '玄铁剑',
    desc: '玄铁锻打的青锋，中正平和。',
    need: { ore_iron: 2 },
    bonus: 6,
  },
  {
    id: 'sword_cold',
    name: '寒霜剑',
    desc: '寒铁淬火而成，剑出带霜。',
    need: { ore_iron: 1, ore_cold: 2 },
    bonus: 12,
  },
  {
    id: 'sword_devour',
    name: '噬魂剑',
    desc: '以魔君残魂为引铸成的妖剑，剑锋贪噬敌气血。',
    need: { ore_cold: 2, boss_soul: 1, core: 1 },
    bonus: 22,
  },
  {
    id: 'puppet_arm',
    name: '玄冥傀儡臂',
    desc: '傀儡芯核驱动的玄铁战臂，力逾千钧。',
    need: { ore_iron: 2, puppet_core: 1 },
    bonus: 18,
  },
  {
    id: 'seal_crystal',
    name: '灵晶法印',
    desc: '灵晶为心的法印，能增幅术法之威。',
    need: { ore_iron: 1, crystal: 2 },
    bonus: 14,
  },
];

export interface WeaponState {
  id: WeaponId;
  name: string;
  quality: Quality;
  bonus: number;
}

export interface ForgeResult {
  ok: boolean;
  weapon?: WeaponState;
  quality?: Quality;
  msg: string;
}

/** 锻打节奏：每锤落点越接近 0.5 越准，取全部落锤的平均准确度评级 */
export function judgeForgeHits(hits: number[]): Quality {
  if (hits.length === 0) return 'low';
  let sum = 0;
  for (const h of hits) {
    const t = Math.max(0, Math.min(1, h));
    sum += 1 - Math.min(1, Math.abs(t - 0.5) * 2);
  }
  const acc = sum / hits.length;
  if (acc >= 0.9) return 'perfect';
  if (acc >= 0.72) return 'high';
  if (acc >= 0.45) return 'mid';
  return 'low';
}

export function forgeAttempt(state: GameState, weaponId: WeaponId, hits: number[]): ForgeResult {
  const def = WEAPONS.find((w) => w.id === weaponId);
  if (!def) return { ok: false, msg: '未知图谱' };
  if (!hasAll(state, def.need)) return { ok: false, msg: `材料不足：需 ${needText(def.need)}` };
  consumeAll(state, def.need);
  const quality = judgeForgeHits(hits);
  const weapon: WeaponState = {
    id: def.id,
    name: def.name,
    quality,
    bonus: Math.round(def.bonus * QUALITY_MULT[quality]),
  };
  ensureArts(state).weapon = weapon;
  return { ok: true, weapon, quality, msg: `器成：「${QUALITY_LABEL[quality]}${def.name}」（攻击 +${weapon.bonus}）` };
}

export function weaponAttackBonus(state: GameState): number {
  return state.arts?.weapon?.bonus ?? 0;
}

// ---------- 符箓 ----------

export const RUNE_SET = ['乾', '坤', '震', '巽', '坎', '离', '艮', '兑'];

export interface TalismanDef {
  id: TalismanId;
  name: string;
  desc: string;
  need: Partial<Record<ItemId, number>>;
  /** 正确的三笔符文顺序 */
  runes: string[];
}

export const TALISMANS: TalismanDef[] = [
  {
    id: 'tali_fire',
    name: '离火符',
    desc: '战斗中施放镇邪符时自动燃用，本次伤害大增。',
    need: { herb_fire: 1, crystal: 1 },
    runes: ['离', '震', '乾'],
  },
  {
    id: 'tali_guard',
    name: '护身符',
    desc: '护身灵符，可抵御一次重击（战斗伤害 -15%）。',
    need: { herb_dew: 1, crystal: 1 },
    runes: ['艮', '坤', '坎'],
  },
  {
    id: 'tali_escape',
    name: '遁地符',
    desc: '遁走之符，遇险时助你脱身（脱战距离缩短）。',
    need: { herb_ice: 1, crystal: 1 },
    runes: ['巽', '坎', '震'],
  },
];

export const TALI_FIRE_BONUS = 25;

export interface TalismanResult {
  ok: boolean;
  msg: string;
}

/** 画符：按正确顺序点出三笔符文；顺序错则灵纸自燃（材料已耗） */
export function talismanAttempt(state: GameState, id: TalismanId, input: string[]): TalismanResult {
  const def = TALISMANS.find((t) => t.id === id);
  if (!def) return { ok: false, msg: '未知符谱' };
  if (!hasAll(state, def.need)) return { ok: false, msg: `材料不足：需 ${needText(def.need)}` };
  consumeAll(state, def.need);
  const ok = input.length === def.runes.length && def.runes.every((r, i) => input[i] === r);
  if (!ok) return { ok: false, msg: `符纹错乱，灵纸自燃（正确笔序：${def.runes.join('·')}）` };
  addItem(state, def.id, 1);
  return { ok: true, msg: `符成：「${def.name}」+1` };
}

export function talismanCount(state: GameState, id: TalismanId): number {
  return itemCount(state, id);
}

/** 施符时消耗一张符箓（没有则返回 false） */
export function consumeTalisman(state: GameState, id: TalismanId): boolean {
  return removeItem(state, id, 1);
}

// ---------- 阵法 ----------

export interface FormationDef {
  id: FormationId;
  name: string;
  desc: string;
  crystals: number;
  stones: number;
}

export const FORMATIONS: FormationDef[] = [
  {
    id: 'ju_ling',
    name: '聚灵阵',
    desc: '聚拢天地灵气：所有修为收益 +25%。',
    crystals: 1,
    stones: 20,
  },
  {
    id: 'hu_shen',
    name: '护身阵',
    desc: '以阵气护体：受到的气血伤害 -25%。',
    crystals: 1,
    stones: 20,
  },
  {
    id: 'ju_cai',
    name: '聚财阵',
    desc: '聚拢财气：获得的灵石收益 +25%。',
    crystals: 1,
    stones: 20,
  },
];

export interface FormationResult {
  ok: boolean;
  msg: string;
}

export function setFormation(state: GameState, id: FormationId): FormationResult {
  const def = FORMATIONS.find((f) => f.id === id);
  if (!def) return { ok: false, msg: '未知阵图' };
  if (itemCount(state, 'crystal') < def.crystals) return { ok: false, msg: `灵晶不足：需 ${def.crystals}` };
  if (state.character.spiritStones < def.stones) return { ok: false, msg: `灵石不足：需 ${def.stones}` };
  removeItem(state, 'crystal', def.crystals);
  state.character.spiritStones -= def.stones;
  ensureArts(state).formation = id;
  return { ok: true, msg: `布下「${def.name}」：${def.desc}` };
}

export function clearFormation(state: GameState): void {
  if (state.arts) state.arts.formation = null;
}

// ---------- 御兽 ----------

export const BEAST_NAMES: Record<BeastKind, string> = {
  wolf: '苍狼',
  tiger: '赤瞳灵虎',
  serpent: '青鳞蟒',
};

/** 灵兽基础攻击力 */
export const BEAST_BASE: Record<BeastKind, { attack: number; desc: string }> = {
  wolf: { attack: 4, desc: '迅捷机警的苍狼，撕咬凶狠。' },
  tiger: { attack: 7, desc: '威风凛凛的赤瞳灵虎，力大势沉。' },
  serpent: { attack: 5, desc: '鳞甲森寒的青鳞蟒，缠斗见长。' },
};

export const BEAST_MAX_INTIMACY = 5;
export const BEAST_MAX_CANDIDATES = 4;

export interface BeastState {
  kind: BeastKind;
  name: string;
  intimacy: number;
  /** 是否已进化为更强的形态（具体数值见 core/beasts.ts） */
  evolved?: boolean;
  /** 由大模型赐名时写下的传说；未求取则为空 */
  legend?: string;
}

export interface CustomSpellDef {
  id: string;
  name: string;
  element: 'metal' | 'wood' | 'water' | 'fire' | 'earth';
  form: 'bolt' | 'nova' | 'swift';
  createdAt: number;
}

export interface ArtsState {
  weapon: WeaponState | null;
  formation: FormationId | null;
  beast: BeastState | null;
  /** 兽栏：所有已驯服的灵兽（含当前出战），可随时切换出战 */
  stable: BeastState[];
  candidates: BeastKind[];
  /** 已收集过的灵兽图鉴（玩家视角用） */
  tamed: BeastKind[];
  /** 自创术法（最多 2 门，技能槽 7/8） */
  customSpells: CustomSpellDef[];
}

export function defaultArts(): ArtsState {
  return { weapon: null, formation: null, beast: null, stable: [], candidates: [], tamed: [], customSpells: [] };
}

export function ensureArts(state: GameState): ArtsState {
  if (!state.arts) state.arts = defaultArts();
  if (!Array.isArray(state.arts.candidates)) state.arts.candidates = [];
  if (!Array.isArray(state.arts.tamed)) state.arts.tamed = [];
  if (!Array.isArray(state.arts.stable)) state.arts.stable = [];
  if (!Array.isArray(state.arts.customSpells)) state.arts.customSpells = [];
  if (state.arts.beast === undefined) state.arts.beast = null;
  if (state.arts.weapon === undefined) state.arts.weapon = null;
  if (state.arts.formation === undefined) state.arts.formation = null;
  // 旧存档或直接写入的出战灵兽同步进兽栏
  if (state.arts.beast && !state.arts.stable.some((b) => b.kind === state.arts!.beast!.kind)) {
    state.arts.stable.push(state.arts.beast);
  }
  return state.arts;
}

export function isBeastKind(kind: string): kind is BeastKind {
  return kind === 'wolf' || kind === 'tiger' || kind === 'serpent';
}

/** 战斗中击倒的妖兽可成为驯服候选 */
export function recordBeastCandidate(state: GameState, kind: string): boolean {
  if (!isBeastKind(kind)) return false;
  const arts = ensureArts(state);
  if (arts.beast?.kind === kind) return false;
  if (arts.candidates.includes(kind)) return false;
  if (arts.candidates.length >= BEAST_MAX_CANDIDATES) arts.candidates.shift();
  arts.candidates.push(kind);
  return true;
}

export interface TameResult {
  ok: boolean;
  msg: string;
}

/** 驯兽：消耗一枚妖丹尝试驯服候选妖兽；成功受境界与悟性影响 */
export function tameBeast(state: GameState, kind: BeastKind, rng: Rng): TameResult {
  const arts = ensureArts(state);
  if (!arts.candidates.includes(kind)) return { ok: false, msg: '并无此兽可驯' };
  if (itemCount(state, 'core') < 1) return { ok: false, msg: '需妖丹一枚作引' };
  removeItem(state, 'core', 1);
  const c = state.character;
  const chance = Math.max(0.25, Math.min(0.95, 0.45 + c.realmIndex * 0.06 + (c.attributes.comprehension - 50) * 0.004));
  if (rng.next() > chance) {
    return { ok: false, msg: `${BEAST_NAMES[kind]}挣断束缚遁走了，妖丹已耗。` };
  }
  arts.candidates = arts.candidates.filter((k) => k !== kind);
  arts.beast = { kind, name: BEAST_NAMES[kind], intimacy: 1 };
  // 兽栏按种类保留一只，重复驯服则更新该条目
  const existing = arts.stable.findIndex((b) => b.kind === kind);
  if (existing >= 0) arts.stable[existing] = arts.beast;
  else arts.stable.push(arts.beast);
  if (!arts.tamed.includes(kind)) arts.tamed.push(kind);
  return { ok: true, msg: `驯服「${BEAST_NAMES[kind]}」成功，它愿随你同行。` };
}

/** 喂食灵草：提升灵兽亲密度（上限 5），每点亲密度使灵兽攻击 +2 */
export function feedBeast(state: GameState, itemId: ItemId = 'herb_dew'): TameResult {
  const arts = ensureArts(state);
  if (!arts.beast) return { ok: false, msg: '身边并无灵兽' };
  if (arts.beast.intimacy >= BEAST_MAX_INTIMACY) return { ok: false, msg: '灵兽已与你心意相通' };
  if (!removeItem(state, itemId, 1)) return { ok: false, msg: `没有可喂的${ITEM_DEFS[itemId].name}` };
  arts.beast.intimacy += 1;
  return {
    ok: true,
    msg: `喂下${ITEM_DEFS[itemId].name}，${arts.beast.name}亲密度提升至 ${arts.beast.intimacy}。`,
  };
}

/** 灵兽每次出手的攻击力（未驯服为 0） */
export function beastAttackBonus(state: GameState): number {
  const b = state.arts?.beast;
  if (!b) return 0;
  return BEAST_BASE[b.kind].attack + b.intimacy * 2;
}

/** 灵兽脱战距离缩短（遁地符同样有效） */
export function escapeDistanceFactor(state: GameState): number {
  let f = 1;
  if (state.arts?.beast) f -= 0.15;
  if (talismanCount(state, 'tali_escape') > 0) f -= 0.2;
  return Math.max(0.5, f);
}

// ---------- 采集 ----------

export const GATHER_COOLDOWN_MS = 120000;

export interface GatherResult {
  items: Array<{ id: ItemId; count: number }>;
  msg: string;
}

/** 依地标类型决定采集产出（确定性只依赖 rng） */
export function gatherFromPoi(kind: string, rng: Rng): GatherResult {
  const items: Array<{ id: ItemId; count: number }> = [];
  const add = (id: ItemId, count: number): void => {
    if (count > 0) items.push({ id, count });
  };
  if (kind === 'herb') {
    const pool: ItemId[] = ['herb_dew', 'herb_fire', 'herb_ice', 'herb_sun'];
    const first = pool[rng.int(0, 2)];
    add(first, rng.int(1, 2));
    if (rng.chance(0.45)) {
      const second = first === 'herb_ice' || first === 'herb_sun' ? 'herb_dew' : pool[rng.int(2, 3)];
      add(second, 1);
    }
  } else if (kind === 'vein') {
    add('ore_iron', rng.int(1, 2));
    if (rng.chance(0.35)) add(rng.chance(0.5) ? 'ore_cold' : 'crystal', 1);
  } else if (kind === 'den') {
    add('bone', rng.int(1, 2));
    if (rng.chance(0.4)) add('core', 1);
  } else {
    return { items: [], msg: '此处没有可采集的灵材。' };
  }
  const msg = items.map((it) => `${ITEM_DEFS[it.id].name}×${it.count}`).join('、');
  return { items, msg: `采得：${msg}` };
}

export function canGather(state: GameState, poiId: string): boolean {
  const last = state.flags[`gather:${poiId}`];
  if (typeof last !== 'number') return true;
  return state.playTimeMs - last >= GATHER_COOLDOWN_MS;
}

/** 在地标处采集：同地标 2 分钟（游戏内时间）冷却，采集结果写入背包并记账 */
export function gatherAtPoi(
  state: GameState,
  poi: { id: string; kind: string },
  rng: Rng,
): GatherResult | null {
  if (!canGather(state, poi.id)) return null;
  const res = gatherFromPoi(poi.kind, rng);
  if (res.items.length === 0) return res;
  const techBonus = techniqueGatherBonus(state);
  const fingerBonus = fingerGatherBonus(state);
  if (techBonus > 0) {
    res.items[0].count += techBonus;
    res.msg = `采得：${res.items.map((it) => `${ITEM_DEFS[it.id].name}×${it.count}`).join('、')}（百草歌诀 +${techBonus}）`;
  }
  if (fingerBonus > 0) {
    res.items[0].count += fingerBonus;
    res.msg = `采得：${res.items.map((it) => `${ITEM_DEFS[it.id].name}×${it.count}`).join('、')}（金手指 +${fingerBonus}）`;
  }
  const chainBonus = chainGatherBonus(state);
  if (chainBonus > 0) {
    res.items[0].count += chainBonus;
    res.msg = `采得：${res.items.map((it) => `${ITEM_DEFS[it.id].name}×${it.count}`).join('、')}（区域事件链 +${chainBonus}）`;
  }
  for (const it of res.items) addItem(state, it.id, it.count);
  state.flags[`gather:${poi.id}`] = state.playTimeMs;
  return res;
}

/** 击杀妖兽的掉落（兽骨、妖丹） */
export function beastDrops(kinds: string[], rng: Rng): Array<{ id: ItemId; count: number }> {
  let bones = 0;
  let cores = 0;
  for (const k of kinds) {
    if (!isBeastKind(k)) continue;
    bones += 1;
    if (k === 'tiger' || rng.chance(0.35)) cores += 1;
  }
  const out: Array<{ id: ItemId; count: number }> = [];
  if (bones > 0) out.push({ id: 'bone', count: bones });
  if (cores > 0) out.push({ id: 'core', count: cores });
  return out;
}

// ---------- 展示名 ----------

/** 背包键 → 中文名（材料 / 丹药 / 符箓） */
export function inventoryLabel(key: string): string {
  if (key in ITEM_DEFS) return ITEM_DEFS[key as ItemId].name;
  const pill = parsePillKey(key);
  if (pill) return `${QUALITY_LABEL[pill.quality]}${pill.pill.name}`;
  const tali = TALISMANS.find((t) => t.id === key);
  if (tali) return tali.name;
  return key;
}
