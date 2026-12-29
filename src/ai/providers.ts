// 万劫问仙 · AI 提供方适配层（P19）
// 只负责发请求与取回 JSON/文本；不接触 GameState，不做任何数值裁决。
// 任何网络异常/非 JSON/超时都抛出或返回 null，由 runtime 捕获并回落本地规则。

export type ProviderKind = 'rule' | 'openai' | 'ollama' | 'dsh';

export interface ProviderConfig {
  mode: ProviderKind;
  /** OpenAI 兼容端点，或 Ollama 地址，或 DSH 宿主地址 */
  endpoint?: string;
  model?: string;
  apiKey?: string;
}

export interface AIProvider {
  readonly id: string;
  readonly kind: ProviderKind;
  /** 是否可联网（RuleProvider 恒为 false） */
  readonly online: boolean;
  /** 发送一次生成请求，返回解析后的 JSON 对象（或纯文本）；失败抛出 */
  generate(req: { system: string; user: string; maxTokens?: number; signal?: AbortSignal }): Promise<unknown>;
}

export const PROVIDER_KINDS: readonly ProviderKind[] = ['rule', 'openai', 'ollama', 'dsh'] as const;

/** 只接受 http/https 的端点；其余一律视作无效 */
export function sanitizeEndpoint(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const t = raw.trim();
  if (t.length === 0 || t.length > 300) return '';
  if (!/^https?:\/\/[^\s/]+/i.test(t)) return '';
  return t.replace(/\/+$/, '');
}

function getFetch(): typeof fetch | null {
  const f = (globalThis as { fetch?: typeof fetch }).fetch;
  return typeof f === 'function' ? f : null;
}

/** 本地规则提供方：不联网，永远不出提案，保证离线可玩 */
export class RuleProvider implements AIProvider {
  readonly id = 'rule';
  readonly kind: ProviderKind = 'rule';
  readonly online = false;
  async generate(): Promise<unknown> {
    return null;
  }
}

/** 从模型文本里稳健提取第一个 JSON 对象（容忍 ```json 围栏与前后说明） */
export function extractJson(text: string): unknown {
  const t = text.trim();
  if (t.length === 0) return null;
  try {
    return JSON.parse(t);
  } catch {
    /* fall through */
  }
  const fenced = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    try {
      return JSON.parse(fenced[1].trim());
    } catch {
      /* fall through */
    }
  }
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(t.slice(start, end + 1));
    } catch {
      /* fall through */
    }
  }
  return null;
}

interface ChatRequest {
  system: string;
  user: string;
  maxTokens?: number;
  signal?: AbortSignal;
}

async function readText(res: unknown): Promise<string> {
  const r = res as { ok?: boolean; status?: number; text?: () => Promise<string>; json?: () => Promise<unknown> };
  if (r && r.ok === false) throw new Error(`HTTP ${r.status ?? 0}`);
  if (r && typeof r.text === 'function') return await r.text();
  if (r && typeof r.json === 'function') return JSON.stringify(await r.json());
  return String(res ?? '');
}

function pickChatContent(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return typeof payload === 'string' ? payload : '';
  const p = payload as Record<string, unknown>;
  const choices = p.choices as Array<{ message?: { content?: unknown } }> | undefined;
  if (Array.isArray(choices) && choices.length > 0) {
    const content = choices[0]?.message?.content;
    if (typeof content === 'string') return content;
  }
  if (p.message && typeof p.message === 'object') {
    const c = (p.message as { content?: unknown }).content;
    if (typeof c === 'string') return c;
  }
  if (typeof p.response === 'string') return p.response;
  if (typeof p.content === 'string') return p.content;
  return JSON.stringify(payload);
}

/** OpenAI 兼容 Chat Completions（/v1/chat/completions） */
export class OpenAICompatProvider implements AIProvider {
  readonly id: string;
  readonly kind: ProviderKind = 'openai';
  readonly online = true;
  constructor(private readonly cfg: Required<Pick<ProviderConfig, 'endpoint'>> & ProviderConfig) {
    this.id = `openai:${cfg.model || 'default'}`;
  }
  async generate(req: ChatRequest): Promise<unknown> {
    const f = getFetch();
    if (!f) throw new Error('fetch 不可用');
    const res = await f(this.cfg.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(this.cfg.apiKey ? { Authorization: `Bearer ${this.cfg.apiKey}` } : {}),
      },
      signal: req.signal,
      body: JSON.stringify({
        model: this.cfg.model || 'default',
        temperature: 0.7,
        max_tokens: req.maxTokens ?? 400,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: req.system },
          { role: 'user', content: req.user },
        ],
      }),
    });
    const text = await readText(res);
    return extractJson(pickChatContent(extractJson(text) ?? text));
  }
}

/** Ollama 本地模型（/api/chat） */
export class OllamaProvider implements AIProvider {
  readonly id: string;
  readonly kind: ProviderKind = 'ollama';
  readonly online = true;
  constructor(private readonly cfg: Required<Pick<ProviderConfig, 'endpoint'>> & ProviderConfig) {
    this.id = `ollama:${cfg.model || 'default'}`;
  }
  async generate(req: ChatRequest): Promise<unknown> {
    const f = getFetch();
    if (!f) throw new Error('fetch 不可用');
    const url = this.cfg.endpoint.endsWith('/api/chat') ? this.cfg.endpoint : `${this.cfg.endpoint}/api/chat`;
    const res = await f(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: req.signal,
      body: JSON.stringify({
        model: this.cfg.model || 'default',
        stream: false,
        format: 'json',
        options: { num_predict: req.maxTokens ?? 400 },
        messages: [
          { role: 'system', content: req.system },
          { role: 'user', content: req.user },
        ],
      }),
    });
    const text = await readText(res);
    return extractJson(pickChatContent(extractJson(text) ?? text));
  }
}

/** DSH 宿主代理端点（POST JSON {system,user,maxTokens}） */
export class DshProvider implements AIProvider {
  readonly id: string;
  readonly kind: ProviderKind = 'dsh';
  readonly online = true;
  constructor(private readonly cfg: Required<Pick<ProviderConfig, 'endpoint'>> & ProviderConfig) {
    this.id = 'dsh:host';
  }
  async generate(req: ChatRequest): Promise<unknown> {
    const f = getFetch();
    if (!f) throw new Error('fetch 不可用');
    const res = await f(this.cfg.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: req.signal,
      body: JSON.stringify({
        model: this.cfg.model || undefined,
        system: req.system,
        user: req.user,
        maxTokens: req.maxTokens ?? 400,
      }),
    });
    const text = await readText(res);
    const payload = extractJson(pickChatContent(extractJson(text) ?? text)) ?? extractJson(text);
    return payload;
  }
}

/** 按配置创建提供方；端点不合法或模式为 rule 时回落 RuleProvider */
export function createProvider(config: Partial<ProviderConfig>): AIProvider {
  const mode = (config.mode ?? 'rule') as ProviderKind;
  if (mode === 'rule' || !PROVIDER_KINDS.includes(mode)) return new RuleProvider();
  const endpoint = sanitizeEndpoint(config.endpoint);
  if (!endpoint) return new RuleProvider();
  const full: Required<Pick<ProviderConfig, 'endpoint'>> & ProviderConfig = { ...config, mode, endpoint };
  if (mode === 'openai') return new OpenAICompatProvider(full);
  if (mode === 'ollama') return new OllamaProvider(full);
  return new DshProvider(full);
}

/** 一次性生成：带整体超时（毫秒），超时返回 null；永不抛出 */
export async function generateWithTimeout(
  provider: AIProvider,
  req: ChatRequest,
  timeoutMs = 8000,
): Promise<unknown> {
  if (!provider.online) return null;
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      timedOut = true;
      ctrl?.abort();
      resolve(null);
    }, timeoutMs);
  });
  try {
    const generation = provider.generate({ ...req, signal: ctrl?.signal ?? req.signal });
    const result = await Promise.race([generation, timeoutPromise]);
    return timedOut ? null : (result ?? null);
  } catch {
    return null;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
