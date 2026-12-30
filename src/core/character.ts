// 万劫问仙 · 角色创建与成长数值
import { ATTR_KEYS, ATTR_RANGES, ELEMENTS, GIVEN_NAMES, REALMS, SPIRIT_ROOTS, SURNAMES } from './constants';
import type { AttrKey, Element } from './constants';
import { createRng } from './rng';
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
  };
}

export function realmDef(realmIndex: number) {
  return REALMS[Math.max(0, Math.min(REALMS.length - 1, realmIndex))];
}

export function attrLabel(key: AttrKey): string {
  const map: Record<AttrKey, string> = { physique: '根骨', comprehension: '悟性', luck: '气运', mind: '心境' };
  return map[key];
}
