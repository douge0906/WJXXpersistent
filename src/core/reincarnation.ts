// 万劫问仙 · 轮回传承（前世结算、传承点、传承天赋）
import { lifespanFor, realmName } from './constants';
import type { GameState, MetaState, PastLife } from './types';
import { addJournal } from './game';
import { saveMeta } from './save';
import { BEAST_NAMES, ensureArts } from './arts';
import { ensureSect, ensureSectRegard } from './sect';

export interface LegacyTalent {
  id: string;
  name: string;
  desc: string;
  /** 解锁所需传承点 */
  cost: number;
  icon: string;
}

/** 可通过传承点永久解锁的天赋（跨轮回生效） */
export const LEGACY_TALENTS: LegacyTalent[] = [
  { id: 'talent_stone', name: '前世余财', desc: '新一世开局多带 80 灵石。', cost: 2, icon: 'icon_pill' },
  { id: 'talent_vitality', name: '不灭真身', desc: '新一世气血与灵力上限 +15%。', cost: 3, icon: 'portrait_hero' },
  { id: 'talent_precognition', name: '宿慧通明', desc: '新一世悟性 +4。', cost: 2, icon: 'rune_talisman' },
  { id: 'talent_tribulation', name: '雷劫不侵', desc: '渡天劫时每道天雷伤害 -20%。', cost: 3, icon: 'rune_array' },
  { id: 'talent_herb_hand', name: '灵植圣手', desc: '采药时额外获得一株灵草。', cost: 2, icon: 'icon_pill' },
  { id: 'talent_sword_bone', name: '剑骨天成', desc: '新一世体魄 +3，剑修根基更稳。', cost: 2, icon: 'icon_sword' },
];

export function legacyTalent(id: string): LegacyTalent | undefined {
  return LEGACY_TALENTS.find((t) => t.id === id);
}

export function hasTalent(meta: MetaState, id: string): boolean {
  return (meta.talents ?? []).includes(id);
}

export function canUnlockTalent(meta: MetaState, id: string): boolean {
  const t = legacyTalent(id);
  if (!t) return false;
  if (hasTalent(meta, id)) return false;
  return meta.legacyPoints >= t.cost;
}

/** 花费传承点解锁天赋，成功返回提示文本 */
export function unlockTalent(meta: MetaState, id: string): { ok: boolean; msg: string } {
  const t = legacyTalent(id);
  if (!t) return { ok: false, msg: '无此传承天赋' };
  if (hasTalent(meta, id)) return { ok: false, msg: `已领悟「${t.name}」` };
  if (meta.legacyPoints < t.cost) return { ok: false, msg: `传承点不足（需 ${t.cost}）` };
  meta.talents = [...(meta.talents ?? []), id];
  meta.legacyPoints -= t.cost;
  saveMeta(meta);
  return { ok: true, msg: `领悟传承天赋「${t.name}」` };
}

/** 本世坐化后可获得的传承点：保底 1，境界与探索、图鉴累积加成 */
export interface ReincarnationShopItem {
  id: string;
  name: string;
  desc: string;
  /** 1 级所需传承点；每升一级 +1 */
  baseCost: number;
  maxLevel: number;
  icon: string;
}

/** 轮回商铺：用传承点逐级购买、跨轮回永久生效 */
export const REINCARNATION_SHOP: ReincarnationShopItem[] = [
  { id: 'shop_wealth', name: '前世积蓄', desc: '每级新一世开局多带 60 灵石（最多 5 级）。', baseCost: 2, maxLevel: 5, icon: 'icon_pill' },
  { id: 'shop_vitality', name: '宿世根骨', desc: '每级气血与灵力上限 +5%（最多 3 级）。', baseCost: 3, maxLevel: 3, icon: 'portrait_hero' },
  { id: 'shop_insight', name: '宿世慧根', desc: '每级悟性 +2（最多 3 级）。', baseCost: 2, maxLevel: 3, icon: 'rune_talisman' },
  { id: 'shop_sect', name: '旧日同门', desc: '新一世开局直接拜入青云宗（贡献 30）。', baseCost: 3, maxLevel: 1, icon: 'rune_array' },
  { id: 'shop_beast', name: '幼年灵宠', desc: '新一世开局赠一只苍狼幼崽（亲密度 20）。', baseCost: 4, maxLevel: 1, icon: 'portrait_hero' },
  { id: 'shop_guard', name: '护道残符', desc: '渡天劫时伤害额外 -10%（与雷劫不侵叠加）。', baseCost: 4, maxLevel: 1, icon: 'rune_talisman' },
];

export function shopItemDef(id: string): ReincarnationShopItem | undefined {
  return REINCARNATION_SHOP.find((s) => s.id === id);
}

export function shopLevel(meta: MetaState, id: string): number {
  const v = meta.reincarnationShop?.[id];
  return typeof v === 'number' && v > 0 ? Math.floor(v) : 0;
}

export function shopCost(def: ReincarnationShopItem, level: number): number {
  return def.baseCost + level;
}

export function canBuyShopItem(meta: MetaState, id: string): boolean {
  const def = shopItemDef(id);
  if (!def) return false;
  const level = shopLevel(meta, id);
  return level < def.maxLevel && meta.legacyPoints >= shopCost(def, level);
}

export function buyShopItem(meta: MetaState, id: string): { ok: boolean; msg: string } {
  const def = shopItemDef(id);
  if (!def) return { ok: false, msg: '并无此商铺货品。' };
  const level = shopLevel(meta, id);
  if (level >= def.maxLevel) return { ok: false, msg: `已达最高等级` };
  const cost = shopCost(def, level);
  if (meta.legacyPoints < cost) return { ok: false, msg: `传承点不足（需 ${cost}）` };
  meta.legacyPoints -= cost;
  meta.reincarnationShop = { ...(meta.reincarnationShop ?? {}), [id]: level + 1 };
  return { ok: true, msg: `已购入「${def.name}」（${level + 1} 级），下一世开局生效。` };
}

export function legacyForRun(state: GameState, meta?: MetaState): number {
  const c = state.character;
  const realmBonus = c.realmIndex * 2;
  const exploreBonus = Math.floor((state.discoveredPoiIds?.length ?? 0) / 3);
  const codexCount = meta ? Object.keys(meta.codex ?? {}).length : 0;
  const codexBonus = Math.floor(codexCount / 10);
  return Math.max(1, 1 + realmBonus + exploreBonus + codexBonus);
}

/** 寿元是否已尽 */
export function isLifeEnded(state: GameState): boolean {
  return state.character.age >= lifespanFor(state.character.realmIndex);
}

/** 结算一世：写入前世记录、发放传承点并保存元数据，返回前世记录 */
export function recordPastLife(state: GameState, meta: MetaState, cause = '寿元耗尽，坐化归道'): PastLife {
  const c = state.character;
  const legacy = legacyForRun(state, meta);
  const life: PastLife = {
    id: `life_${Date.now().toString(36)}_${Math.floor(Math.random() * 0xffffff).toString(36)}`,
    name: c.name,
    realmIndex: c.realmIndex,
    age: c.age,
    discoverCount: state.discoveredPoiIds?.length ?? 0,
    endedAt: Date.now(),
    cause,
    legacy,
  };
  meta.runs = (meta.runs ?? 0) + 1;
  meta.bestRealm = Math.max(meta.bestRealm ?? 0, c.realmIndex);
  meta.legacyPoints = (meta.legacyPoints ?? 0) + legacy;
  meta.legacyTotal = (meta.legacyTotal ?? 0) + legacy;
  meta.pastLives = [...(meta.pastLives ?? []), life];
  if (meta.pastLives.length > 8) meta.pastLives.splice(0, meta.pastLives.length - 8);
  saveMeta(meta);
  return life;
}

/** 新一世继承前世已解锁的传承天赋，返回生效说明列表 */
export function applyLegacyToState(state: GameState, meta: MetaState): string[] {
  const notes: string[] = [];
  const c = state.character;
  if (hasTalent(meta, 'talent_stone')) {
    c.spiritStones += 80;
    notes.push('前世余财：灵石 +80');
  }
  if (hasTalent(meta, 'talent_vitality')) {
    c.maxHp = Math.max(1, Math.round(c.maxHp * 1.15));
    c.hp = c.maxHp;
    c.maxMp = Math.max(1, Math.round(c.maxMp * 1.15));
    c.mp = c.maxMp;
    // 记录倍率：功法重算上限（core/techniques.syncTechniqueStats）时保持该加成
    state.flags.legacyStatMult = 1.15;
    notes.push('不灭真身：气血与灵力上限 +15%');
  }
  if (hasTalent(meta, 'talent_precognition')) {
    c.attributes.comprehension += 4;
    notes.push('宿慧通明：悟性 +4');
  }
  if (hasTalent(meta, 'talent_tribulation')) notes.push('雷劫不侵：渡天劫伤害 -20%');
  if (hasTalent(meta, 'talent_herb_hand')) notes.push('灵植圣手：采药多得一株');
  if (hasTalent(meta, 'talent_sword_bone')) {
    c.attributes.physique += 3;
    notes.push('剑骨天成：体魄 +3');
  }
  const wealth = shopLevel(meta, 'shop_wealth');
  if (wealth > 0) {
    c.spiritStones += 60 * wealth;
    notes.push(`前世积蓄：灵石 +${60 * wealth}`);
  }
  const vitality = shopLevel(meta, 'shop_vitality');
  if (vitality > 0) {
    const f = 1 + 0.05 * vitality;
    const base = typeof state.flags.legacyStatMult === 'number' ? state.flags.legacyStatMult : 1;
    c.maxHp = Math.max(1, Math.round(c.maxHp * f));
    c.hp = c.maxHp;
    c.maxMp = Math.max(1, Math.round(c.maxMp * f));
    c.mp = c.maxMp;
    state.flags.legacyStatMult = base * f;
    notes.push(`宿世根骨：气血与灵力上限 +${vitality * 5}%`);
  }
  const insight = shopLevel(meta, 'shop_insight');
  if (insight > 0) {
    c.attributes.comprehension += 2 * insight;
    notes.push(`宿世慧根：悟性 +${2 * insight}`);
  }
  if (shopLevel(meta, 'shop_sect') > 0) {
    const sect = ensureSect(state);
    if (!sect.id) {
      sect.id = 'qingyun';
      sect.contribution = 30;
      sect.joinedAt = state.playTimeMs;
      ensureSectRegard(state);
      notes.push('旧日同门：开局拜入青云宗（贡献 30）');
    }
  }
  if (shopLevel(meta, 'shop_beast') > 0) {
    const arts = ensureArts(state);
    if (!arts.beast) {
      arts.beast = { kind: 'wolf', name: BEAST_NAMES.wolf, intimacy: 20 };
      arts.stable.push(arts.beast);
      if (!arts.tamed.includes('wolf')) arts.tamed.push('wolf');
      notes.push('幼年灵宠：苍狼幼崽已在兽栏');
    }
  }
  if (shopLevel(meta, 'shop_guard') > 0) {
    state.flags.legacyTribulationReduce = 0.1;
    notes.push('护道残符：渡天劫伤害 -10%');
  }
  if (notes.length > 0) {
    state.flags.legacyApplied = notes.join('；');
    addJournal(state, '轮回传承', `前世余荫加身：${notes.join('；')}。`, 'system');
  }
  return notes;
}

/** 前世摘要（标题页 / 轮回面板展示） */
export function pastLifeLabel(life: PastLife): string {
  return `${life.name} · ${realmName(life.realmIndex)} · ${life.age} 岁 · 探地标 ${life.discoverCount} 处 · 得传承点 ${life.legacy}`;
}
