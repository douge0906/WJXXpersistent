import { EVENT_TEMPLATES, getTemplate } from '../content/events';
import { breakthroughSuccessChance, getRealm, HEART_DEMON_DEATH_THRESHOLD, HEART_DEMON_EVENT_THRESHOLD } from './constants';
import { createCharacter, rollCharacter, type CharacterDraft } from './character';
import { performCheck, randInt, rollD100, weightedPick, type RngState } from './rng';
import type { Character, DiceRoll, Effect, EventOption, EventTemplate, GameState, LogEntry } from './types';

export const SAVE_VERSION_LOCAL = 1;
const EVENT_COOLDOWN = 6;

export type TurnAction = 'cultivate' | 'rest' | 'wander' | 'breakthrough';

function cloneState(s: GameState): GameState {
  return {
    ...s,
    character: {
      ...s.character,
      attributes: { ...s.character.attributes },
      spiritRoot: { ...s.character.spiritRoot },
      techniques: [...s.character.techniques],
      treasures: [...s.character.treasures],
      flags: { ...s.character.flags },
    },
    usedTemplates: [...s.usedTemplates],
    templateLastTurn: { ...s.templateLastTurn },
    logs: [...s.logs],
    stats: { ...s.stats },
    pendingEvent: s.pendingEvent ? { ...s.pendingEvent } : null,
    lastRoll: s.lastRoll ? { ...s.lastRoll } : null,
    lastResolution: s.lastResolution
      ? { ...s.lastResolution, lines: [...s.lastResolution.lines], roll: s.lastResolution.roll ? { ...s.lastResolution.roll } : null }
      : null,
    breakthroughFlash: s.breakthroughFlash ? { ...s.breakthroughFlash } : null,
  };
}

function addLog(state: GameState, text: string, kind: LogEntry['kind']): void {
  state.logs.push({ year: state.year, age: state.character.age, text, kind });
  if (state.logs.length > 200) state.logs.splice(0, state.logs.length - 200);
}

function takeRng(state: GameState): RngState {
  return { seed: state.seed, counter: state.rngCounter };
}
function putRng(state: GameState, r: RngState): void {
  state.rngCounter = r.counter;
}

/** 生成一份开局草稿（可多次重掷） */
export function makeDraft(seed: number, counter: number): { draft: CharacterDraft; counter: number } {
  const r = rollCharacter({ seed, counter });
  return { draft: r.draft, counter: r.next.counter };
}

/** 用草稿正式开局 */
export function startGame(seed: number, counter: number, draft: CharacterDraft): GameState {
  const character = createCharacter(draft);
  const state: GameState = {
    version: SAVE_VERSION_LOCAL,
    seed,
    rngCounter: counter,
    phase: 'playing',
    character,
    year: 0,
    pendingEvent: null,
    usedTemplates: [],
    templateLastTurn: {},
    turn: 0,
    lastRoll: null,
    lastResolution: null,
    breakthroughFlash: null,
    logs: [],
    dead: false,
    deathReason: '',
    stats: { eventsResolved: 0, breakthroughs: 0, combats: 0, tribulations: 0 },
    legacyPoints: 0,
    endingId: null,
  };
  addLog(state, `${character.name}，${character.origin}出身，${character.spiritRoot.name}。十六岁这年，你踏上了问仙之路。`, 'system');
  return state;
}

/** 修炼效率（含灵根、悟性、心境） */
export function cultivationRate(state: GameState): number {
  const c = state.character;
  const root = c.spiritRoot.speed;
  const comp = 0.8 + c.attributes.comprehension / 250; // 0.8 - 1.2
  const mood = 0.8 + c.attributes.mood / 250;
  const demon = 1 - c.heartDemon / 250;
  return Math.max(0.2, root * comp * mood * demon);
}

/** 突破成功率预览 */
export function breakthroughChance(state: GameState): number {
  const c = state.character;
  const realm = getRealm(c.realmId);
  if (c.realmId >= 9) return 0;
  const extra = (c.spiritRoot.breakthroughBonus ?? 0) + (c.attributes.physique - 50) * 0.1;
  return breakthroughSuccessChance(realm.breakthroughBase, 0, c.attributes.mood, c.heartDemon, extra);
}

export function canBreakthrough(state: GameState): boolean {
  return state.character.cultivation >= getRealm(state.character.realmId).cultivationNeeded && state.character.realmId < 9;
}

function checkDeath(state: GameState): void {
  if (state.dead) return;
  const c = state.character;
  if (c.heartDemon >= HEART_DEMON_DEATH_THRESHOLD) {
    state.dead = true;
    state.deathReason = '心魔反噬，走火入魔';
  } else if (c.age > c.lifespan) {
    state.dead = true;
    state.deathReason = '寿元耗尽，坐化而终';
  }
  if (state.dead) {
    state.phase = 'dead';
    state.legacyPoints = computeLegacyPoints(state);
    addLog(state, `${state.deathReason}。${c.name}享年 ${c.age} 岁，止步${getRealm(c.realmId).name}境。`, 'death');
  }
}

export function computeLegacyPoints(state: GameState): number {
  const c = state.character;
  return c.realmId * 10 + Math.floor(state.stats.eventsResolved / 2) + Math.floor(Math.max(0, c.karma) / 5);
}

/** 应用一个效果到角色（不含 RNG） */
function applyEffect(state: GameState, eff: Effect | undefined, lines: string[]): void {
  if (!eff) return;
  const c = state.character;
  if (eff.attrs) {
    for (const [k, v] of Object.entries(eff.attrs)) {
      const key = k as keyof Character['attributes'];
      c.attributes[key] = Math.max(1, Math.min(100, c.attributes[key] + (v as number)));
    }
  }
  if (eff.spiritStones) c.spiritStones = Math.max(0, c.spiritStones + eff.spiritStones);
  if (eff.lifespan) c.lifespan = Math.max(c.age + 1, c.lifespan + eff.lifespan);
  if (eff.cultivation) {
    const need = getRealm(c.realmId).cultivationNeeded;
    c.cultivation = Math.max(0, Math.min(need, c.cultivation + eff.cultivation));
  }
  if (eff.heartDemon) c.heartDemon = Math.max(0, Math.min(100, c.heartDemon + eff.heartDemon));
  if (eff.karma) c.karma += eff.karma;
  if (eff.hp) c.hp = Math.max(0, Math.min(c.maxHp, c.hp + eff.hp));
  if (eff.maxHp) c.maxHp = Math.max(10, c.maxHp + eff.maxHp);
  if (eff.learnTechnique && !c.techniques.includes(eff.learnTechnique)) c.techniques.push(eff.learnTechnique);
  if (eff.gainTreasure && !c.treasures.includes(eff.gainTreasure)) c.treasures.push(eff.gainTreasure);
  if (eff.gainBeast) c.spiritBeast = eff.gainBeast;
  if (eff.flag) c.flags[eff.flag.key] = eff.flag.value;
  if (eff.death) {
    state.dead = true;
    state.deathReason = eff.log ?? '劫数难逃';
  }
  if (eff.log) lines.push(eff.log);
}

/** 选出一个可触发的事件模板 */
function pickEvent(state: GameState, rng: RngState): { template: EventTemplate; next: RngState } | null {
  const c = state.character;
  const candidates = EVENT_TEMPLATES.filter((t) => {
    if (t.once && state.usedTemplates.includes(t.id)) return false;
    if (t.minRealm !== undefined && c.realmId < t.minRealm) return false;
    if (t.maxRealm !== undefined && c.realmId > t.maxRealm) return false;
    if (t.minAge !== undefined && c.age < t.minAge) return false;
    if (t.maxAge !== undefined && c.age > t.maxAge) return false;
    if (t.requiresFlag && !c.flags[t.requiresFlag]) return false;
    if (t.excludesFlag && c.flags[t.excludesFlag]) return false;
    const last = state.templateLastTurn[t.id];
    if (last !== undefined && state.turn - last < EVENT_COOLDOWN) return false;
    return true;
  });
  if (candidates.length === 0) return null;
  const items = candidates.map((t) => ({ weight: t.weight, t }));
  const picked = weightedPick(rng, items);
  return { template: items[picked.index].t, next: picked.next };
}

export function optionAvailable(state: GameState, opt: EventOption): boolean {
  const req = opt.requires;
  if (!req) return true;
  const c = state.character;
  if (req.minRealm !== undefined && c.realmId < req.minRealm) return false;
  if (req.minStones !== undefined && c.spiritStones < req.minStones) return false;
  if (req.minAttr) {
    for (const [k, v] of Object.entries(req.minAttr)) {
      if (c.attributes[k as keyof Character['attributes']] < (v as number)) return false;
    }
  }
  if (req.flag && !c.flags[req.flag]) return false;
  return true;
}

/** 推进一年（年龄+1、心魔检查），返回是否已死 */
function ageOneYear(state: GameState): boolean {
  state.character.age += 1;
  state.year += 1;
  state.turn += 1;
  checkDeath(state);
  return state.dead;
}

/** 玩家行动：修炼 / 静养 / 游历（抽事件） */
export function doAction(state: GameState, action: TurnAction): GameState {
  if (state.dead || state.phase === 'event' || state.phase === 'dead') return state;
  const s = cloneState(state);
  if (action === 'breakthrough') {
    return attemptBreakthrough(s);
  }
  if (action === 'cultivate') {
    const rate = cultivationRate(s);
    const gain = Math.max(1, Math.round(8 * rate));
    const c = s.character;
    const need = getRealm(c.realmId).cultivationNeeded;
    c.cultivation = Math.min(need, c.cultivation + gain);
    addLog(s, `闭关一年，修为 +${gain}（${c.cultivation}/${need}）。`, 'system');
    ageOneYear(s);
    return s;
  }
  if (action === 'rest') {
    const c = s.character;
    c.attributes.mood = Math.min(100, c.attributes.mood + 3);
    c.heartDemon = Math.max(0, c.heartDemon - 3);
    c.hp = Math.min(c.maxHp, c.hp + 10);
    addLog(s, '静养一年，心境 +3，心魔 -3，气血恢复。', 'system');
    ageOneYear(s);
    return s;
  }
  // wander
  if (ageOneYear(s)) return s;
  let rng = takeRng(s);
  const picked = pickEvent(s, rng);
  if (!picked) {
    addLog(s, '你游历一年，未见奇事。', 'system');
    putRng(s, rng);
    return s;
  }
  rng = picked.next;
  putRng(s, rng);
  s.pendingEvent = { templateId: picked.template.id, year: s.year };
  s.phase = 'event';
  return s;
}

/** 结算当前待选事件的一个选项 */
export function resolveEventOption(state: GameState, optionId: string): GameState {
  if (state.phase !== 'event' || !state.pendingEvent) return state;
  const template = getTemplate(state.pendingEvent.templateId);
  if (!template) {
    const s = cloneState(state);
    s.pendingEvent = null;
    s.phase = 'playing';
    return s;
  }
  const option = template.options.find((o) => o.id === optionId);
  if (!option || !optionAvailable(state, option)) return state;

  const s = cloneState(state);
  const lines: string[] = [];
  let rng = takeRng(s);

  // 立即代价
  applyEffect(s, option.cost, lines);

  let roll: DiceRoll | null = null;
  if (option.check) {
    const attrValue = s.character.attributes[option.check.attr];
    const r = performCheck(rng, option.check, attrValue, 0);
    roll = r.roll;
    rng = r.next;
    if (roll.success) {
      applyEffect(s, option.success, lines);
    } else {
      applyEffect(s, option.failure, lines);
    }
  } else {
    applyEffect(s, option.success, lines);
  }

  putRng(s, rng);
  s.stats.eventsResolved += 1;
  s.templateLastTurn[template.id] = s.turn;
  if (template.once) s.usedTemplates.push(template.id);
  s.lastRoll = roll;
  s.lastResolution = { title: template.title, lines: [...lines], roll };
  addLog(s, `【${template.title}】${option.label}：${lines.join(' ')}`, 'event');
  s.pendingEvent = null;
  s.phase = 'playing';

  // 心魔阈值触发
  if (s.character.heartDemon >= HEART_DEMON_EVENT_THRESHOLD && s.character.heartDemon < HEART_DEMON_DEATH_THRESHOLD) {
    addLog(s, '心魔渐重，你隐约听见心底有声音在低语……', 'event');
  }
  checkDeath(s);
  return s;
}

/** 尝试突破到下一境界 */
export function attemptBreakthrough(state: GameState): GameState {
  const s = cloneState(state);
  if (s.dead || !canBreakthrough(s)) return s;
  const c = s.character;
  const realm = getRealm(c.realmId);
  const nextRealm = getRealm(c.realmId + 1);
  const chance = breakthroughChance(s);
  let rng = takeRng(s);
  const d = rollD100(rng);
  rng = d.next;
  const success = d.value <= Math.round(chance * 100);

  const lifespanBefore = c.lifespan;
  if (success) {
    c.realmId += 1;
    c.stage = 1;
    c.cultivation = 0;
    c.lifespan = nextRealm.lifespan;
    c.maxHp += 20;
    c.hp = Math.min(c.maxHp, c.hp + 20);
    s.stats.breakthroughs += 1;
    const text = `突破至${nextRealm.name}境！寿元 ${lifespanBefore} → ${nextRealm.lifespan}。`;
    s.breakthroughFlash = {
      realmName: nextRealm.name,
      lifespanBefore,
      lifespanAfter: nextRealm.lifespan,
      text,
    };
    addLog(s, text, 'breakthrough');
  } else {
    c.cultivation = Math.max(0, c.cultivation - Math.round(realm.cultivationNeeded * 0.4));
    c.heartDemon = Math.min(100, c.heartDemon + 10);
    addLog(s, `冲击${nextRealm.name}境失败，修为倒退，心魔 +10。`, 'breakthrough');
  }
  putRng(s, rng);
  ageOneYear(s);
  return s;
}

/** 关闭突破结算条 */
export function dismissBreakthroughFlash(state: GameState): GameState {
  if (!state.breakthroughFlash) return state;
  const s = cloneState(state);
  s.breakthroughFlash = null;
  return s;
}

/** 死亡后进入下一世：保留少量传承 */
export function reincarnate(state: GameState): GameState {
  const legacy = state.legacyPoints;
  const newSeed = (state.seed * 1664525 + 1013904223) >>> 0;
  const r = rollCharacter({ seed: newSeed, counter: state.rngCounter });
  const draft = r.draft;
  // 传承点转化为初始属性加成
  draft.attributes.comprehension = Math.min(100, draft.attributes.comprehension + Math.floor(legacy / 10));
  draft.attributes.luck = Math.min(100, draft.attributes.luck + Math.floor(legacy / 20));
  draft.spiritStones += legacy * 2;
  const s = startGame(newSeed, r.next.counter, draft);
  s.legacyPoints = legacy;
  addLog(s, `轮回转世。前世传承 ${legacy} 点，化为今生根骨。`, 'system');
  return s;
}

/** 把草稿写入状态（用于角色创建界面确认） */
export function draftToCharacter(draft: CharacterDraft): Character {
  return createCharacter(draft);
}

export { randInt };
