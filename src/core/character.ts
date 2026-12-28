import { ATTR_RANGES, GIVEN_NAMES, SPIRIT_ROOTS, SURNAMES, getRealm } from './constants';
import { randInt, weightedPick, type RngState } from './rng';
import { aggregateTalentEffects } from './talents';
import type { Character, SpiritRoot, SpiritRootName } from './types';

const ORIGINS: { name: string; desc: string; attrs: Partial<Character['attributes']>; stones: number }[] = [
  { name: '耕读农家', desc: '粗茶淡饭，筋骨扎实', attrs: { physique: 8, mood: 4 }, stones: 10 },
  { name: '商贾之家', desc: '见多识广，手头宽裕', attrs: { comprehension: 6, luck: 4 }, stones: 60 },
  { name: '没落世家', desc: '旧书残卷，家学尚存', attrs: { comprehension: 8, mood: 2 }, stones: 25 },
  { name: '山野猎户', desc: '常入深山，气运不差', attrs: { physique: 5, luck: 6 }, stones: 15 },
  { name: '寒门书生', desc: '心思通透，心境平和', attrs: { comprehension: 5, mood: 6 }, stones: 20 },
  { name: '孤苦乞儿', desc: '命硬，运气时好时坏', attrs: { luck: 8, physique: 3 }, stones: 5 },
];

export const ORIGIN_NAMES = ORIGINS.map((o) => o.name);

export interface CharacterDraft {
  name: string;
  origin: string;
  originDesc: string;
  spiritRoot: SpiritRoot;
  attributes: Character['attributes'];
  spiritStones: number;
  /** 天赋 id 列表（P7，可选：由开局流程/轮回注入） */
  talents?: string[];
}

function pickSpiritRoot(state: RngState): { root: SpiritRoot; next: RngState } {
  const names = Object.keys(SPIRIT_ROOTS) as SpiritRootName[];
  const items = names.map((n) => ({ name: n, weight: SPIRIT_ROOTS[n].weight }));
  const r = weightedPick(state, items);
  const cfg = SPIRIT_ROOTS[items[r.index].name];
  return {
    root: { name: items[r.index].name, grade: cfg.grade, speed: cfg.speed, breakthroughBonus: cfg.breakthroughBonus },
    next: r.next,
  };
}

/** 生成一份角色草稿（不改 GameState，供角色创建界面预览/重掷） */
export function rollCharacter(state: RngState): { draft: CharacterDraft; next: RngState } {
  let s = state;
  const si = randInt(s, 0, SURNAMES.length - 1);
  const surname = SURNAMES[si.value % SURNAMES.length];
  s = si.next;
  const gi = randInt(s, 0, GIVEN_NAMES.length - 1);
  const given = GIVEN_NAMES[gi.value % GIVEN_NAMES.length];
  s = gi.next;

  const sr = pickSpiritRoot(s);
  s = sr.next;

  const oi = randInt(s, 0, ORIGINS.length - 1);
  const origin = ORIGINS[oi.value % ORIGINS.length];
  s = oi.next;

  const base = (min: number, max: number, bonus = 0) => {
    const r = randInt(s, min, max);
    s = r.next;
    return Math.min(100, r.value + bonus);
  };
  const attributes = {
    comprehension: base(ATTR_RANGES.comprehension[0], ATTR_RANGES.comprehension[1], origin.attrs.comprehension ?? 0),
    physique: base(ATTR_RANGES.physique[0], ATTR_RANGES.physique[1], origin.attrs.physique ?? 0),
    luck: base(ATTR_RANGES.luck[0], ATTR_RANGES.luck[1], origin.attrs.luck ?? 0),
    mood: base(ATTR_RANGES.mood[0], ATTR_RANGES.mood[1], origin.attrs.mood ?? 0),
  };

  return {
    draft: {
      name: `${surname}${given}`,
      origin: origin.name,
      originDesc: origin.desc,
      spiritRoot: sr.root,
      attributes,
      spiritStones: origin.stones,
    },
    next: s,
  };
}

/** 用草稿创建角色（初始 16 岁，凡人境） */
export function createCharacter(draft: CharacterDraft): Character {
  const realm = getRealm(0);
  const talents = [...(draft.talents ?? [])];
  const eff = aggregateTalentEffects(talents);
  const clamp = (v: number) => Math.max(1, Math.min(100, v));
  const attributes = {
    comprehension: clamp(draft.attributes.comprehension + eff.comprehension),
    physique: clamp(draft.attributes.physique + eff.physique),
    luck: clamp(draft.attributes.luck + eff.luck),
    mood: clamp(draft.attributes.mood + eff.mood),
  };
  const maxHp = Math.round((100 + Math.floor((attributes.physique - 50) / 2)) * eff.maxHpMult);
  return {
    name: draft.name,
    origin: draft.origin,
    age: 16,
    month: 0,
    realmId: 0,
    stage: 1,
    cultivation: 0,
    attributes,
    spiritRoot: { ...draft.spiritRoot },
    lifespan: realm.lifespan,
    spiritStones: draft.spiritStones,
    heartDemon: 0,
    karma: 0,
    hp: maxHp,
    maxHp,
    techniques: [],
    treasures: [],
    spiritBeast: null,
    pills: {},
    sectId: null,
    sectContribution: 0,
    sectRank: 0,
    flags: {},
    talents,
    deathSaves: eff.deathSave,
  };
}
