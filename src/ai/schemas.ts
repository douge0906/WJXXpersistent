// 万劫问仙 · AI 输出结构与运行时校验
// 效果类型白名单：模型只能提出这些效果，数值由规则层 clamp。

export type EffectType = 'hp' | 'mp' | 'cultivation' | 'spiritStones' | 'karma';
export const EFFECT_TYPES: EffectType[] = ['hp', 'mp', 'cultivation', 'spiritStones', 'karma'];

export interface GameEffect {
  type: EffectType;
  amount: number;
  note?: string;
}

export interface EncounterChoice {
  id: string;
  label: string;
  hint?: string;
}

export interface EncounterDef {
  title: string;
  text: string;
  choices: EncounterChoice[];
}

export interface EncounterOutcome {
  outcome: string;
  effects: GameEffect[];
  memory: string;
}

export interface PoiIntro {
  title: string;
  description: string;
  rumor?: string;
}

export interface NpcDef {
  name: string;
  title: string;
  personality: string;
  greeting: string;
}

export interface DialogueReply {
  reply: string;
  memory: string;
}

export interface CombatIntro {
  title: string;
  text: string;
}

/** 灵兽赐名与传说：名字与来历由 AI 生成，数值仍由 core/beasts 决定 */
export interface BeastLegend {
  name: string;
  legend: string;
}

export class SchemaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SchemaError';
  }
}

export function asObject(v: unknown, what: string): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) {
    throw new SchemaError(`${what} 必须是 JSON 对象`);
  }
  return v as Record<string, unknown>;
}

export function reqString(obj: Record<string, unknown>, key: string, maxLen: number, what: string): string {
  const v = obj[key];
  if (typeof v !== 'string' || !v.trim()) throw new SchemaError(`${what}.${key} 必须是非空字符串`);
  const s = v.trim();
  if (s.length > maxLen) throw new SchemaError(`${what}.${key} 超过 ${maxLen} 字`);
  return s;
}

export function optString(obj: Record<string, unknown>, key: string, maxLen: number): string | undefined {
  const v = obj[key];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'string') return undefined;
  const s = v.trim();
  return s ? s.slice(0, maxLen) : undefined;
}

export function reqNumber(obj: Record<string, unknown>, key: string, lo: number, hi: number, what: string, fallback?: number): number {
  const v = obj[key];
  if ((typeof v !== 'number' || !Number.isFinite(v)) && fallback === undefined) {
    throw new SchemaError(`${what}.${key} 必须是数字`);
  }
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback as number;
  return Math.max(lo, Math.min(hi, v));
}

export function validateEncounter(value: unknown): EncounterDef {
  const o = asObject(value, '遭遇');
  const title = reqString(o, 'title', 30, '遭遇');
  const text = reqString(o, 'text', 900, '遭遇');
  const rawChoices = o.choices;
  if (!Array.isArray(rawChoices) || rawChoices.length < 2 || rawChoices.length > 4) {
    throw new SchemaError('遭遇.choices 必须是 2–4 个选项的数组');
  }
  const seen = new Set<string>();
  const choices: EncounterChoice[] = rawChoices.map((item, i) => {
    const c = asObject(item, `遭遇.choices[${i}]`);
    const id = reqString(c, 'id', 24, `遭遇.choices[${i}]`);
    if (seen.has(id)) throw new SchemaError('遭遇.choices 的 id 不能重复');
    seen.add(id);
    return {
      id,
      label: reqString(c, 'label', 60, `遭遇.choices[${i}]`),
      hint: optString(c, 'hint', 40),
    };
  });
  return { title, text, choices };
}

export function validateOutcome(value: unknown): EncounterOutcome {
  const o = asObject(value, '结果');
  const outcome = reqString(o, 'outcome', 900, '结果');
  const memory = optString(o, 'memory', 160) ?? outcome.slice(0, 60);
  const rawEffects = o.effects;
  const effects: GameEffect[] = [];
  if (rawEffects !== undefined) {
    if (!Array.isArray(rawEffects)) throw new SchemaError('结果.effects 必须是数组');
    if (rawEffects.length > 6) throw new SchemaError('结果.effects 最多 6 项');
    rawEffects.forEach((item, i) => {
      const e = asObject(item, `结果.effects[${i}]`);
      const type = e.type;
      if (typeof type !== 'string' || !EFFECT_TYPES.includes(type as EffectType)) {
        throw new SchemaError(`结果.effects[${i}].type 不在白名单中（${EFFECT_TYPES.join('/')}）`);
      }
      if (typeof e.amount !== 'number' || !Number.isFinite(e.amount)) {
        throw new SchemaError(`结果.effects[${i}].amount 必须是数字`);
      }
      const note = optString(e, 'note', 60);
      effects.push({ type: type as EffectType, amount: e.amount, ...(note ? { note } : {}) });
    });
  }
  return { outcome, effects, memory };
}

export function validatePoiIntro(value: unknown): PoiIntro {
  const o = asObject(value, '地标');
  return {
    title: reqString(o, 'title', 30, '地标'),
    description: reqString(o, 'description', 600, '地标'),
    rumor: optString(o, 'rumor', 120),
  };
}

export function validateNpc(value: unknown): NpcDef {
  const o = asObject(value, '人物');
  return {
    name: reqString(o, 'name', 16, '人物'),
    title: reqString(o, 'title', 20, '人物'),
    personality: reqString(o, 'personality', 80, '人物'),
    greeting: reqString(o, 'greeting', 300, '人物'),
  };
}

export function validateDialogue(value: unknown): DialogueReply {
  const o = asObject(value, '对话');
  return {
    reply: reqString(o, 'reply', 600, '对话'),
    memory: optString(o, 'memory', 160) ?? '',
  };
}

export function validateCombatIntro(value: unknown): CombatIntro {
  const o = asObject(value, '战斗');
  return {
    title: reqString(o, 'title', 30, '战斗'),
    text: reqString(o, 'text', 400, '战斗'),
  };
}

export function validateBeastLegend(value: unknown): BeastLegend {
  const o = asObject(value, '灵兽');
  return {
    name: reqString(o, 'name', 12, '灵兽'),
    legend: reqString(o, 'legend', 200, '灵兽'),
  };
}
