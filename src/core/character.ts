// 万劫问仙 · 角色创建与成长数值
import { ATTR_KEYS, ATTR_RANGES, ELEMENTS, GIVEN_NAMES, GOLDEN_FINGERS, REALMS, SPIRIT_ROOTS, SURNAMES } from './constants';
import type { AttrKey, Element } from './constants';
import { createRng, hashString } from './rng';
import { normalizeAppearance, randomAppearance } from './appearance';
import type { Attributes, Character, CharacterDraft } from './types';

export interface OriginDef {
  id: string;
  name: string;
  desc: string;
  mods: Partial<Attributes>;
}

export const ORIGINS: OriginDef[] = [
  { id: 'farmer', name: '耕读农家', desc: '春耕秋读，筋骨扎实，识得草药与节气。', mods: { physique: 6, mind: 2 } },
  { id: 'merchant', name: '商贾之家', desc: '往来市井，见多识广，盘算精明。', mods: { comprehension: 5, luck: 4 } },
  { id: 'declining', name: '没落世家', desc: '家藏残卷，祖上曾出过筑基修士。', mods: { comprehension: 6, mind: 2 } },
  { id: 'hunter', name: '山野猎户', desc: '常年与野兽周旋，耳聪目明，身手敏捷。', mods: { physique: 8, luck: 2 } },
  { id: 'scholar', name: '寒门书生', desc: '心志坚韧，读书万卷，悟性不凡。', mods: { mind: 6, comprehension: 3 } },
  { id: 'orphan', name: '孤苦乞儿', desc: '尝尽冷暖，命硬，运气说来就来。', mods: { luck: 8, mind: 3 } },
];

export function originById(id: string): OriginDef {
  return ORIGINS.find((o) => o.id === id) ?? ORIGINS[0];
}

/** 体质（阶段15 修炼系统）：闭关淬炼可逐阶提升，提升后气血 / 灵力上限加成 */
export type ConstitutionId = 'mortal' | 'spirit' | 'jade' | 'dao';

export interface ConstitutionDef {
  id: ConstitutionId;
  name: string;
  desc: string;
  /** 气血上限加成（0.08 = +8%） */
  hpBonus: number;
  /** 灵力上限加成（0.08 = +8%） */
  mpBonus: number;
  /** 心魔增长减免（0.1 = -10%） */
  demonResist: number;
  /** 闭关所得修为加成（0.05 = +5%） */
  cultivationBonus: number;
}

/** 体质由低到高：凡体 → 灵体 → 玉体 → 道体 */
export const CONSTITUTIONS: ConstitutionDef[] = [
  { id: 'mortal', name: '凡体', desc: '血肉凡胎，尚无灵性。', hpBonus: 0, mpBonus: 0, demonResist: 0, cultivationBonus: 0 },
  { id: 'spirit', name: '灵体', desc: '灵气入体如归，经脉渐通。', hpBonus: 0.08, mpBonus: 0.08, demonResist: 0.1, cultivationBonus: 0.05 },
  { id: 'jade', name: '玉体', desc: '骨如玉琢，灵力自生。', hpBonus: 0.16, mpBonus: 0.16, demonResist: 0.2, cultivationBonus: 0.1 },
  { id: 'dao', name: '道体', desc: '身合大道，万法不侵。', hpBonus: 0.25, mpBonus: 0.25, demonResist: 0.35, cultivationBonus: 0.2 },
];

export function normalizeConstitutionId(id: unknown): ConstitutionId {
  return CONSTITUTIONS.find((x) => x.id === id)?.id ?? 'mortal';
}

export function constitutionDef(id?: string): ConstitutionDef {
  return CONSTITUTIONS.find((x) => x.id === id) ?? CONSTITUTIONS[0];
}

export function constitutionIndex(id?: string): number {
  return CONSTITUTIONS.findIndex((x) => x.id === normalizeConstitutionId(id));
}

/** 下一阶体质（已是道体返回 null） */
export function nextConstitution(id?: string): ConstitutionDef | null {
  return CONSTITUTIONS[constitutionIndex(id) + 1] ?? null;
}

export function spiritRootByName(name: string) {
  return SPIRIT_ROOTS.find((r) => r.name === name) ?? SPIRIT_ROOTS[SPIRIT_ROOTS.length - 1];
}

/** 由属性计算生命与灵力上限 */
export function deriveMaxHp(attrs: Attributes, realmIndex: number): number {
  const realmBonus = 1 + realmIndex * 0.35;
  return Math.round((60 + attrs.physique * 1.2) * realmBonus);
}

export function deriveMaxMp(attrs: Attributes, realmIndex: number): number {
  const realmBonus = 1 + realmIndex * 0.3;
  return Math.round((40 + attrs.mind * 1.1) * realmBonus);
}

export function randomName(seed?: number): string {
  const rng = createRng(seed ?? Date.now() & 0xffffffff);
  return rng.pick(SURNAMES) + rng.pick(GIVEN_NAMES);
}

export function rollCharacter(seed?: number): CharacterDraft {
  const rng = createRng(seed ?? (Date.now() & 0xffffffff));
  const attrs = {} as Attributes;
  for (const k of ATTR_KEYS) {
    const [lo, hi] = ATTR_RANGES[k];
    attrs[k] = rng.int(lo + 10, hi - 10);
  }
  const origin = rng.pick(ORIGINS);
  for (const k of ATTR_KEYS) {
    attrs[k] = Math.max(ATTR_RANGES[k][0], Math.min(ATTR_RANGES[k][1], attrs[k] + (origin.mods[k] ?? 0)));
  }
  const element = rng.pick(Object.keys(ELEMENTS)) as Element;
  return {
    name: randomName(rng.int(1, 0x7fffffff)),
    gender: rng.chance(0.5) ? 'male' : 'female',
    origin: origin.id,
    spiritRoot: rng.pick(SPIRIT_ROOTS).name,
    goldenFinger: rng.pick(GOLDEN_FINGERS).id,
    element,
    attributes: attrs,
    appearance: randomAppearance(rng.int(1, 0x7fffffff), element),
  };
}

export function createCharacter(draft: CharacterDraft): Character {
  const root = spiritRootByName(draft.spiritRoot);
  const attrs: Attributes = { ...draft.attributes };
  // 灵根对悟性有额外加成（体现资质差异，同时保留随机性）
  attrs.comprehension = Math.min(99, Math.round(attrs.comprehension * (1 + root.bonus)));
  const maxHp = deriveMaxHp(attrs, 0);
  const maxMp = deriveMaxMp(attrs, 0);
  return {
    id: `c_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e6).toString(36)}`,
    name: draft.name.trim() || '无名',
    gender: draft.gender,
    origin: draft.origin,
    spiritRoot: draft.spiritRoot,
    element: draft.element,
    appearance: normalizeAppearance(draft.appearance, draft.element),
    realmIndex: 0,
    cultivation: 0,
    age: 16,
    ageMonths: 0,
    hp: maxHp,
    maxHp,
    mp: maxMp,
    maxMp,
    spiritStones: 30,
    karma: 0,
    attributes: attrs,
    goldenFinger: GOLDEN_FINGERS.some((f) => f.id === draft.goldenFinger)
      ? (draft.goldenFinger as string)
      : GOLDEN_FINGERS[Math.abs(hashString(`${draft.name}|${draft.origin}`)) % GOLDEN_FINGERS.length].id,
    innerDemon: 0,
    constitution: 'mortal',
    rootProgress: 0,
    constitutionProgress: 0,
  };
}

export function realmDef(realmIndex: number) {
  return REALMS[Math.max(0, Math.min(REALMS.length - 1, realmIndex))];
}

export function attrLabel(key: AttrKey): string {
  const map: Record<AttrKey, string> = { physique: '根骨', comprehension: '悟性', luck: '气运', mind: '心境' };
  return map[key];
}
