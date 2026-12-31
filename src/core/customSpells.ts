// 万劫问仙 · 自创术法规则内核
import { ELEMENTS, type Element } from './constants';
import { ensureArts, itemCount, removeItem, ITEM_DEFS } from './arts';
import type { CustomSpellDef } from './arts';
import type { SkillDef } from './combat';
import type { Character, GameState } from './types';
import { addJournal } from './game';
import { ELEMENT_SPELLS } from './sword';

export type CustomSpellForm = 'bolt' | 'nova' | 'swift';

export interface CustomSpellFormDef {
  id: CustomSpellForm;
  name: string;
  desc: string;
  damageMult: number;
  range: number;
  cooldown: number;
  mpCost: number;
  selfCentered?: boolean;
}

export const CUSTOM_SPELL_FORMS: CustomSpellFormDef[] = [
  { id: 'bolt', name: '裂空', desc: '蓄势而发，单体高伤（伤害 ×1.6）', damageMult: 1.6, range: 7, cooldown: 5, mpCost: 18 },
  { id: 'nova', name: '灵爆', desc: '以自身为心范围爆发（伤害 ×1.1）', damageMult: 1.1, range: 4.5, cooldown: 7, mpCost: 22, selfCentered: true },
  { id: 'swift', name: '连珠', desc: '低耗快冷，持续压制（伤害 ×0.75）', damageMult: 0.75, range: 7, cooldown: 2, mpCost: 6 },
];

export function customSpellFormDef(form: string): CustomSpellFormDef {
  return CUSTOM_SPELL_FORMS.find((f) => f.id === form) ?? CUSTOM_SPELL_FORMS[0];
}

export const CUSTOM_SPELL_STONE_COST = 100;
export const CUSTOM_SPELL_MATERIAL_COST = 2;
export const MAX_CUSTOM_SPELLS = 2;

export const CUSTOM_MATERIAL: Record<Element, string> = {
  metal: 'crystal',
  wood: 'herb_dew',
  water: 'herb_ice',
  fire: 'herb_fire',
  earth: 'ore_iron',
};

const ELEMENT_PREFIX: Record<Element, string> = {
  metal: '庚金',
  wood: '青木',
  water: '玄水',
  fire: '离火',
  earth: '厚土',
};

export function isElementId(id: string): id is Element {
  return id === 'metal' || id === 'wood' || id === 'water' || id === 'fire' || id === 'earth';
}

export function isCustomSpellForm(id: string): id is CustomSpellForm {
  return id === 'bolt' || id === 'nova' || id === 'swift';
}

function normalizeIds(list: CustomSpellDef[]): void {
  list.forEach((s, i) => {
    s.id = `custom${i + 1}`;
  });
}

export function ensureCustomSpells(state: GameState): CustomSpellDef[] {
  const arts = ensureArts(state);
  if (!Array.isArray(arts.customSpells)) arts.customSpells = [];
  arts.customSpells = arts.customSpells.filter(
    (s) => s && isElementId(s.element) && isCustomSpellForm(s.form),
  ).slice(0, MAX_CUSTOM_SPELLS);
  normalizeIds(arts.customSpells);
  return arts.customSpells;
}

export function customSpellSkillDef(spell: CustomSpellDef, slotIndex: number, character: Character): SkillDef {
  const form = customSpellFormDef(spell.form);
  const base = ELEMENT_SPELLS[spell.element].damage;
  const damage = Math.max(1, Math.round((base + character.attributes.comprehension * 0.35 + character.realmIndex * 8) * form.damageMult));
  return {
    id: slotIndex === 0 ? 'custom1' : 'custom2',
    name: spell.name,
    desc: `自创术法 · ${form.name}（${ELEMENTS[spell.element].name}行）`,
    key: slotIndex === 0 ? '7' : '8',
    damage,
    cooldown: form.cooldown,
    mpCost: form.mpCost,
    range: form.range,
    element: spell.element,
    selfCentered: form.selfCentered,
  };
}

export function customSpellPlaceholder(slotIndex: number): SkillDef {
  return {
    id: slotIndex === 0 ? 'custom1' : 'custom2',
    name: '未创术法',
    desc: '于百艺「自创」分页悟创术法后解锁',
    key: slotIndex === 0 ? '7' : '8',
    damage: 0,
    cooldown: 0,
    mpCost: 0,
    range: 0,
  };
}

export interface CustomSpellResult {
  ok: boolean;
  msg: string;
  spell?: CustomSpellDef;
}

export function createCustomSpell(
  state: GameState,
  name: string,
  element: string,
  form: string,
): CustomSpellResult {
  if (!isElementId(element)) return { ok: false, msg: '五行未定，无法悟创。' };
  if (!isCustomSpellForm(form)) return { ok: false, msg: '形态未定，无法悟创。' };
  const list = ensureCustomSpells(state);
  if (list.length >= MAX_CUSTOM_SPELLS) {
    return { ok: false, msg: `自创术法槽已满（最多 ${MAX_CUSTOM_SPELLS} 门），先忘却一门再悟新法。` };
  }
  const materialId = CUSTOM_MATERIAL[element];
  const materialName = (ITEM_DEFS as Record<string, { name: string }>)[materialId]?.name ?? materialId;
  if (state.character.spiritStones < CUSTOM_SPELL_STONE_COST) {
    return { ok: false, msg: `灵石不足：悟创需 ${CUSTOM_SPELL_STONE_COST}，现有 ${state.character.spiritStones}。` };
  }
  if (itemCount(state, materialId) < CUSTOM_SPELL_MATERIAL_COST) {
    return { ok: false, msg: `${materialName}不足：需 ×${CUSTOM_SPELL_MATERIAL_COST}，现有 ×${itemCount(state, materialId)}。` };
  }
  const cleanName = name.trim().slice(0, 12);
  const spellName = cleanName || `${ELEMENT_PREFIX[element]}${customSpellFormDef(form).name}诀`;
  state.character.spiritStones -= CUSTOM_SPELL_STONE_COST;
  removeItem(state, materialId, CUSTOM_SPELL_MATERIAL_COST);
  const spell: CustomSpellDef = {
    id: `custom${list.length + 1}`,
    name: spellName,
    element,
    form,
    createdAt: state.playTimeMs,
  };
  list.push(spell);
  normalizeIds(list);
  const msg = `悟创「${spellName}」：${ELEMENTS[element].name}行 · ${customSpellFormDef(form).name}形态，已载入技能槽 ${spell.id === 'custom1' ? '7' : '8'}。`;
  addJournal(state, '自创术法', msg, 'story');
  return { ok: true, msg, spell };
}

export function forgetCustomSpell(state: GameState, id: string): CustomSpellResult {
  const list = ensureCustomSpells(state);
  const idx = list.findIndex((s) => s.id === id);
  if (idx < 0) return { ok: false, msg: '并无此门自创术法。' };
  const [removed] = list.splice(idx, 1);
  normalizeIds(list);
  return { ok: true, msg: `已忘却自创术法「${removed.name}」。` };
}
