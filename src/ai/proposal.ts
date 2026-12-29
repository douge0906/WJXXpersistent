// 万劫问仙 · AI 提案校验管线（P9）
// 铁律：AI 只提案，不裁决。提案必须经过 schema + 白名单 + 数值范围校验后，
// 才能进入「已校验提案池」；游戏状态只在引擎结算时按现有白名单效果变更。
// 本模块全部是纯函数，不接触 RNG，不修改任何 GameState。
import type {
  Effect,
  EventCategory,
  EventOption,
  EventTemplate,
  TileType,
} from '../core/types';

const ATTR_KEYS = ['comprehension', 'physique', 'luck', 'mood'] as const;
const CATEGORIES: EventCategory[] = ['daily', 'adventure', 'crisis', 'sect', 'heart_demon', 'tribulation'];
const TILE_TYPES: TileType[] = ['town', 'village', 'sect', 'spirit', 'herb', 'secret', 'river', 'wild'];

/** 允许出现在提案效果里的字段（效果白名单） */
export const EFFECT_WHITELIST = [
  'attrs',
  'spiritStones',
  'lifespan',
  'cultivation',
  'heartDemon',
  'karma',
  'hp',
  'maxHp',
  'flag',
  'log',
  'death',
] as const;

type WhitelistedEffectKey = (typeof EFFECT_WHITELIST)[number];

const EFFECT_LIMITS: Record<string, [number, number]> = {
  spiritStones: [-80, 80],
  lifespan: [-15, 15],
  cultivation: [-200, 200],
  heartDemon: [-15, 15],
  karma: [-10, 10],
  hp: [-30, 30],
  maxHp: [-20, 20],
};

const MAX_WEIGHT = 3;
const MIN_OPTIONS = 2;
const MAX_OPTIONS = 4;
const MAX_TITLE_LEN = 16;
const MAX_TEXT_LEN = 120;
const MAX_LABEL_LEN = 14;

export interface ProposalIssue {
  path: string;
  message: string;
}

export type ProposalResult =
  | { ok: true; template: EventTemplate }
  | { ok: false; issues: ProposalIssue[] };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isInt(v: unknown, min: number, max: number): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
}

function checkEffect(raw: unknown, path: string, issues: ProposalIssue[]): Effect | undefined {
  if (raw === undefined) return undefined;
  if (!isRecord(raw)) {
    issues.push({ path, message: 'effect 必须是对象' });
    return undefined;
  }
  const eff: Effect = {};
  for (const key of Object.keys(raw)) {
    if (!(EFFECT_WHITELIST as readonly string[]).includes(key)) {
      issues.push({ path: `${path}.${key}`, message: `效果字段不在白名单内：${key}` });
    }
  }
  if (raw.attrs !== undefined) {
    if (!isRecord(raw.attrs)) {
      issues.push({ path: `${path}.attrs`, message: 'attrs 必须是对象' });
    } else {
      const attrs: Partial<Effect['attrs']> = {};
      for (const [k, v] of Object.entries(raw.attrs)) {
        if (!(ATTR_KEYS as readonly string[]).includes(k)) {
          issues.push({ path: `${path}.attrs.${k}`, message: `属性不在白名单内：${k}` });
          continue;
        }
        if (!isInt(v, -12, 12)) {
          issues.push({ path: `${path}.attrs.${k}`, message: '属性变化必须在 -12 到 12 之间' });
          continue;
        }
        attrs[k as (typeof ATTR_KEYS)[number]] = v;
      }
      if (Object.keys(attrs).length > 0) eff.attrs = attrs;
    }
  }
  for (const key of ['spiritStones', 'lifespan', 'cultivation', 'heartDemon', 'karma', 'hp', 'maxHp'] as const) {
    if (raw[key] === undefined) continue;
    const [min, max] = EFFECT_LIMITS[key];
    if (!isInt(raw[key], min, max)) {
      issues.push({ path: `${path}.${key}`, message: `${key} 必须在 ${min} 到 ${max} 之间` });
      continue;
    }
    eff[key] = raw[key] as number;
  }
  if (raw.flag !== undefined) {
    if (!isRecord(raw.flag) || typeof raw.flag.key !== 'string' || raw.flag.key.length === 0 || raw.flag.key.length > 40) {
      issues.push({ path: `${path}.flag`, message: 'flag 必须是 { key: 1-40 字符, value: boolean|number|string }' });
    } else {
      const val = raw.flag.value;
      if (typeof val !== 'boolean' && typeof val !== 'string' && typeof val !== 'number') {
        issues.push({ path: `${path}.flag.value`, message: 'flag.value 类型不合法' });
      } else if (typeof val === 'string' && val.length > 40) {
        issues.push({ path: `${path}.flag.value`, message: 'flag.value 过长' });
      } else {
        eff.flag = { key: raw.flag.key, value: val };
      }
    }
  }
  if (raw.log !== undefined) {
    if (typeof raw.log !== 'string' || raw.log.length === 0 || raw.log.length > 80) {
      issues.push({ path: `${path}.log`, message: 'log 必须是 1-80 字符的文本' });
    } else {
      eff.log = raw.log;
    }
  }
  if (raw.death !== undefined) {
    if (typeof raw.death !== 'boolean') {
      issues.push({ path: `${path}.death`, message: 'death 必须是布尔值' });
    } else {
      eff.death = raw.death;
    }
  }
  return eff;
}

function checkOption(raw: unknown, path: string, issues: ProposalIssue[]): EventOption | undefined {
  if (!isRecord(raw)) {
    issues.push({ path, message: '选项必须是对象' });
    return undefined;
  }
  for (const key of Object.keys(raw)) {
    if (!['id', 'label', 'cost', 'check', 'success', 'failure', 'hint', 'requires'].includes(key)) {
      issues.push({ path: `${path}.${key}`, message: `选项字段不在白名单内：${key}` });
    }
  }
  if (typeof raw.id !== 'string' || !/^[a-z][a-z0-9_]{0,23}$/.test(raw.id)) {
    issues.push({ path: `${path}.id`, message: '选项 id 必须是 1-24 位小写字母/数字/下划线' });
    return undefined;
  }
  if (typeof raw.label !== 'string' || raw.label.length === 0 || raw.label.length > MAX_LABEL_LEN) {
    issues.push({ path: `${path}.label`, message: `label 必须是 1-${MAX_LABEL_LEN} 字符的文本` });
    return undefined;
  }
  if (raw.hint !== undefined && (typeof raw.hint !== 'string' || raw.hint.length > 60)) {
    issues.push({ path: `${path}.hint`, message: 'hint 最长 60 字符' });
  }
  const cost = checkEffect(raw.cost, `${path}.cost`, issues);
  const success = checkEffect(raw.success, `${path}.success`, issues);
  const failure = checkEffect(raw.failure, `${path}.failure`, issues);
  let check: EventOption['check'] | undefined;
  if (raw.check !== undefined) {
    if (!isRecord(raw.check)) {
      issues.push({ path: `${path}.check`, message: 'check 必须是对象' });
    } else {
      if (!ATTR_KEYS.includes(raw.check.attr as (typeof ATTR_KEYS)[number])) {
        issues.push({ path: `${path}.check.attr`, message: 'check.attr 不在四维白名单内' });
      } else if (!isInt(raw.check.dc, 1, 100)) {
        issues.push({ path: `${path}.check.dc`, message: 'check.dc 必须在 1 到 100 之间' });
      } else {
        check = { attr: raw.check.attr as EventOption['check'] extends { attr: infer A } ? A : never, dc: raw.check.dc };
      }
    }
  }
  // 提案不允许带战斗/宗门依赖（这些走内容表），保证 AI 提案无法绕过既有系统
  if (raw.requires !== undefined) {
    issues.push({ path: `${path}.requires`, message: 'AI 提案不允许声明 requires 条件' });
  }
  const opt: EventOption = { id: raw.id, label: raw.label };
  if (raw.hint !== undefined) opt.hint = raw.hint as string;
  if (cost) opt.cost = cost;
  if (check) opt.check = check;
  if (success) opt.success = success;
  if (failure) opt.failure = failure;
  return opt;
}

/** 校验一条 AI 提案；任何一项不通过都返回 issues，不会产生副作用 */
export function validateProposal(raw: unknown): ProposalResult {
  const issues: ProposalIssue[] = [];
  if (!isRecord(raw)) {
    return { ok: false, issues: [{ path: '$', message: '提案必须是对象' }] };
  }
  const allowedTop = ['id', 'category', 'title', 'text', 'weight', 'tileTypes', 'tags', 'minRealm', 'maxRealm', 'options'];
  for (const key of Object.keys(raw)) {
    if (!allowedTop.includes(key)) {
      issues.push({ path: key, message: `顶层字段不在白名单内：${key}` });
    }
  }
  if (typeof raw.id !== 'string' || !/^[a-z][a-z0-9_]{2,39}$/.test(raw.id)) {
    issues.push({ path: 'id', message: 'id 必须是 3-40 位小写字母/数字/下划线' });
  } else if (!raw.id.startsWith('ai_')) {
    issues.push({ path: 'id', message: '提案 id 必须以 ai_ 开头' });
  }
  if (!CATEGORIES.includes(raw.category as EventCategory)) {
    issues.push({ path: 'category', message: 'category 不在事件类别白名单内' });
  }
  if (typeof raw.title !== 'string' || raw.title.length === 0 || raw.title.length > MAX_TITLE_LEN) {
    issues.push({ path: 'title', message: `title 必须是 1-${MAX_TITLE_LEN} 字符的文本` });
  }
  if (typeof raw.text !== 'string' || raw.text.length === 0 || raw.text.length > MAX_TEXT_LEN) {
    issues.push({ path: 'text', message: `text 必须是 1-${MAX_TEXT_LEN} 字符的文本` });
  }
  if (!isInt(raw.weight, 1, MAX_WEIGHT)) {
    issues.push({ path: 'weight', message: `weight 必须是 1-${MAX_WEIGHT} 的整数` });
  }
  if (raw.minRealm !== undefined && !isInt(raw.minRealm, 0, 9)) {
    issues.push({ path: 'minRealm', message: 'minRealm 必须在 0 到 9 之间' });
  }
  if (raw.maxRealm !== undefined && !isInt(raw.maxRealm, 0, 9)) {
    issues.push({ path: 'maxRealm', message: 'maxRealm 必须在 0 到 9 之间' });
  }
  if (typeof raw.minRealm === 'number' && typeof raw.maxRealm === 'number' && raw.minRealm > raw.maxRealm) {
    issues.push({ path: 'maxRealm', message: 'minRealm 不能大于 maxRealm' });
  }
  if (raw.tileTypes !== undefined) {
    if (!Array.isArray(raw.tileTypes) || raw.tileTypes.length === 0) {
      issues.push({ path: 'tileTypes', message: 'tileTypes 必须是非空数组' });
    } else {
      for (const tt of raw.tileTypes) {
        if (!TILE_TYPES.includes(tt as TileType)) {
          issues.push({ path: 'tileTypes', message: `地格类型不在白名单内：${String(tt)}` });
        }
      }
    }
  }
  if (raw.tags !== undefined) {
    if (!Array.isArray(raw.tags) || raw.tags.some((t) => typeof t !== 'string' || t.length === 0 || t.length > 20)) {
      issues.push({ path: 'tags', message: 'tags 必须是短字符串数组' });
    } else if (raw.tags.length > 4) {
      issues.push({ path: 'tags', message: 'tags 最多 4 个' });
    }
  }
  const options: EventOption[] = [];
  if (!Array.isArray(raw.options)) {
    issues.push({ path: 'options', message: 'options 必须是数组' });
  } else {
    if (raw.options.length < MIN_OPTIONS || raw.options.length > MAX_OPTIONS) {
      issues.push({ path: 'options', message: `options 数量必须在 ${MIN_OPTIONS} 到 ${MAX_OPTIONS} 之间` });
    }
    raw.options.forEach((o, i) => {
      const parsed = checkOption(o, `options[${i}]`, issues);
      if (parsed) options.push(parsed);
    });
    const optIds = new Set(options.map((o) => o.id));
    if (optIds.size !== options.length) {
      issues.push({ path: 'options', message: '选项 id 必须唯一' });
    }
    for (const o of options) {
      if (!o.cost && !o.check && !o.success && !o.failure) {
        issues.push({ path: `options.${o.id}`, message: '每个选项至少需要有一个效果' });
      }
      if (options.every((x) => x.success?.death || x.failure?.death)) {
        issues.push({ path: 'options', message: '所有选项都致死，必须保留至少一个非死亡选项' });
      }
    }
  }
  if (issues.length > 0) return { ok: false, issues };
  const template: EventTemplate = {
    id: raw.id as string,
    category: raw.category as EventCategory,
    title: raw.title as string,
    text: raw.text as string,
    weight: raw.weight as number,
    options,
  };
  if (raw.minRealm !== undefined) template.minRealm = raw.minRealm as number;
  if (raw.maxRealm !== undefined) template.maxRealm = raw.maxRealm as number;
  if (raw.tileTypes !== undefined) template.tileTypes = raw.tileTypes as TileType[];
  if (raw.tags !== undefined) template.tags = raw.tags as string[];
  return { ok: true, template };
}

/** 已校验提案池（模块级，纯数据；只允许经 registerProposal 写入） */
const pool: EventTemplate[] = [];

export interface ProposalMeta {
  source: 'local' | 'ai';
  createdTurn: number;
}

const metaById = new Map<string, ProposalMeta>();
const rawById = new Map<string, unknown>();
export const PROPOSAL_STORAGE_KEY = 'wanjie-ai-proposals-v1';

function poolStorage(): Storage | null {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    /* ignore */
  }
  return null;
}

/** 把当前提案池（含来源 meta 与原始模板）持久化到 localStorage；不触碰 GameState */
export function saveProposalsToStorage(): void {
  const st = poolStorage();
  if (!st) return;
  try {
    const items = pool.map((t) => ({ raw: rawById.get(t.id) ?? t, meta: metaById.get(t.id) ?? { source: 'local', createdTurn: 0 } }));
    st.setItem(PROPOSAL_STORAGE_KEY, JSON.stringify(items));
  } catch {
    /* ignore */
  }
}

/** 读取持久化提案池并对每条重新过白名单校验；失败条目直接丢弃 */
export function loadProposalsFromStorage(): number {
  const st = poolStorage();
  if (!st) return 0;
  let items: unknown;
  try {
    const raw = st.getItem(PROPOSAL_STORAGE_KEY);
    if (!raw) return 0;
    items = JSON.parse(raw);
  } catch {
    return 0;
  }
  if (!Array.isArray(items)) return 0;
  let added = 0;
  for (const item of items) {
    if (!isRecord(item)) continue;
    const res = validateProposal(item.raw);
    if (!res.ok) continue;
    const t = res.template;
    const existing = pool.findIndex((p) => p.id === t.id);
    if (existing >= 0) pool[existing] = t;
    else { pool.push(t); added += 1; }
    rawById.set(t.id, item.raw);
    const meta = isRecord(item.meta) ? item.meta : {};
    metaById.set(t.id, {
      source: meta.source === 'ai' ? 'ai' : 'local',
      createdTurn: typeof meta.createdTurn === 'number' && Number.isFinite(meta.createdTurn) ? meta.createdTurn : 0,
    });
  }
  return added;
}

/** 清空并从存储重载（供回放会话保证提案池一致） */
export function hydrateProposals(): number {
  pool.length = 0;
  metaById.clear();
  rawById.clear();
  return loadProposalsFromStorage();
}

/** 按 id 查找已登记的提案（供引擎与界面在事件结算时回查） */
export function findProposal(id: string): EventTemplate | undefined {
  return pool.find((p) => p.id === id);
}

export interface RegisterOutcome {
  accepted: boolean;
  issues?: ProposalIssue[];
  templateId?: string;
}

/** 校验并登记一条提案；失败不改池、不改游戏状态 */
export function registerProposal(raw: unknown, opts?: Partial<ProposalMeta>): RegisterOutcome {
  const res = validateProposal(raw);
  if (!res.ok) return { accepted: false, issues: res.issues };
  const t = res.template;
  const existing = pool.findIndex((p) => p.id === t.id);
  if (existing >= 0) pool[existing] = t;
  else pool.push(t);
  metaById.set(t.id, {
    source: opts?.source ?? 'local',
    createdTurn: typeof opts?.createdTurn === 'number' ? opts.createdTurn : 0,
  });
  rawById.set(t.id, raw);
  saveProposalsToStorage();
  return { accepted: true, templateId: t.id };
}

/** 读取提案登记来源（不暴露给顶层白名单字段，避免 AI 输出污染） */
export function proposalMetaOf(id: string): ProposalMeta | undefined {
  return metaById.get(id);
}

/** 清理过期提案（按创建回合 + ttl 判定）；返回被清除的 id */
export function pruneProposals(turn: number, ttl = 60): string[] {
  const removed: string[] = [];
  for (let i = pool.length - 1; i >= 0; i--) {
    const m = metaById.get(pool[i].id);
    if (m && turn - m.createdTurn > ttl) {
      removed.push(pool[i].id);
      metaById.delete(pool[i].id);
      rawById.delete(pool[i].id);
      pool.splice(i, 1);
    }
  }
  if (removed.length > 0) saveProposalsToStorage();
  return removed;
}

export function clearProposals(): void {
  pool.length = 0;
  metaById.clear();
  rawById.clear();
  const st = poolStorage();
  try { st?.removeItem(PROPOSAL_STORAGE_KEY); } catch { /* ignore */ }
}

export function registeredProposals(): EventTemplate[] {
  return [...pool];
}

/** 引擎取提案池用：返回浅拷贝，避免外部改写 */
export function proposalCandidates(): EventTemplate[] {
  return [...pool];
}

/** 按提案类别取候选（目前仅事件类提案进入引擎池，其余类别保留接口给后续 P20+） */
export function proposalCandidatesFor(kind: 'event' | 'npc_plan' | 'world' | 'narrative'): EventTemplate[] {
  if (kind === 'event') return [...pool];
  return [];
}

/** 校验一条事件模板（与 validateProposal 同义、供外部语义清晰调用） */
export function validateEventTemplate(raw: unknown): ProposalResult {
  return validateProposal(raw);
}

/** 工具函数：供调试与测试判断某 id 是否是提案 */
export function isProposalId(id: string): boolean {
  return id.startsWith('ai_');
}

/** 只读统计：是否存在可用的已校验提案（不触碰状态） */
export function hasProposals(): boolean {
  return pool.length > 0;
}

/** 供 UI/诊断读取：提案效果字段白名单（冻结副本） */
export function proposalSchema(): { effectWhitelist: readonly string[]; attrs: readonly string[]; categories: readonly string[]; tileTypes: readonly string[] } {
  return {
    effectWhitelist: [...EFFECT_WHITELIST],
    attrs: [...ATTR_KEYS],
    categories: [...CATEGORIES],
    tileTypes: [...TILE_TYPES],
  };
}

/** 判断提案是否会在当前状态下可抽取（复用 storyteller 过滤前的最基本条件） */
export function isRealmEligible(template: EventTemplate, realmId: number): boolean {
  if (template.minRealm !== undefined && realmId < template.minRealm) return false;
  if (template.maxRealm !== undefined && realmId > template.maxRealm) return false;
  return true;
}

/** 仅做类型收口：白名单键枚举 */
export type { WhitelistedEffectKey };
export type ProposalTemplate = EventTemplate;
