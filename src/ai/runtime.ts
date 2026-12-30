// 万劫问仙 · AI 运行时（队列 / 重试 / JSON 解析校验 / 日志 / 缓存）
// 无兜底原则：任何失败都抛 AiError，由调用方在界面展示错误原因、重试与设置入口。
import { hashString } from '../core/rng';
import {
  DEFAULT_AI_CONFIG,
  isAiConfigUsable,
  loadAiConfig,
  normalizeAiConfig,
  saveAiConfig,
  type AiConfig,
} from './config';
import { createProvider, type ProviderOptions } from './providers';
import {
  AiError,
  isRetryableCode,
  type AiLogRecord,
  type AiProvider,
  type AiRequest,
  type AiResponse,
  type AiTaskKind,
} from './types';

export interface RuntimeOptions {
  config?: AiConfig;
  provider?: AiProvider;
  providerOptions?: ProviderOptions;
  /** 重试间隔基数（毫秒），测试中可设小值 */
  retryDelayMs?: number;
  /** 缓存有效期（毫秒），0 表示不缓存 */
  cacheTtlMs?: number;
  /** 日志环形容量 */
  logCapacity?: number;
}

const DEFAULT_CACHE_TTL = 5 * 60 * 1000;
const MAX_LOG = 100;

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** 从模型输出中提取 JSON 对象（容忍 ```json 代码块与前后说明文字） */
export function extractJson(raw: string): string {
  const text = raw.trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1].trim()) return fenced[1].trim();
  const first = text.indexOf('{');
  const last = text.lastIndexOf('}');
  if (first >= 0 && last > first) return text.slice(first, last + 1);
  return text;
}

export function parseJsonText(raw: string): unknown {
  return JSON.parse(extractJson(raw));
}

/**
 * AI 运行时：
 * - 并发队列（默认并发数来自 config.concurrency）
 * - 可重试错误（429/网络/超时/5xx）自动重试最多 2 次
 * - runJson 解析 + 校验失败时附带错误原因再请求一次修复
 * - 请求/响应写入环形日志
 * - 5 分钟内相同请求命中缓存
 */
export class AiRuntime {
  private config: AiConfig;
  private provider: AiProvider;
  private providerOptions: ProviderOptions;
  private logs: AiLogRecord[] = [];
  private cache = new Map<string, { at: number; response: AiResponse }>();
  private active = 0;
  private waiters: Array<() => void> = [];
  private readonly retryDelayMs: number;
  private readonly cacheTtlMs: number;
  private readonly logCapacity: number;
  private readonly providerFixed: boolean;
  /** 实际发起的请求次数（测试观测用） */
  calls = 0;

  constructor(opts: RuntimeOptions = {}) {
    this.config = normalizeAiConfig(opts.config ?? loadAiConfig());
    this.providerOptions = opts.providerOptions ?? {};
    this.providerFixed = Boolean(opts.provider);
    this.provider = opts.provider ?? createProvider(this.config, this.providerOptions);
    this.retryDelayMs = opts.retryDelayMs ?? 700;
    this.cacheTtlMs = opts.cacheTtlMs ?? DEFAULT_CACHE_TTL;
    this.logCapacity = opts.logCapacity ?? MAX_LOG;
  }

  getConfig(): AiConfig {
    return { ...this.config };
  }

  isConfigured(): boolean {
    return isAiConfigUsable(this.config);
  }

  setConfig(next: Partial<AiConfig>): AiConfig {
    this.config = normalizeAiConfig({ ...this.config, ...next });
    if (!this.providerFixed) {
      this.provider = createProvider(this.config, this.providerOptions);
    }
    this.cache.clear();
    return { ...this.config };
  }

  /** 仅测试：替换 Provider */
  setProvider(provider: AiProvider): void {
    this.provider = provider;
  }

  getProvider(): AiProvider {
    return this.provider;
  }

  saveConfig(): void {
    saveAiConfig(this.config);
  }

  getLogs(): AiLogRecord[] {
    return this.logs.map((l) => ({ ...l }));
  }

  clearLogs(): void {
    this.logs = [];
  }

  clearCache(): void {
    this.cache.clear();
  }

  private log(entry: AiLogRecord): void {
    this.logs.push(entry);
    if (this.logs.length > this.logCapacity) {
      this.logs.splice(0, this.logs.length - this.logCapacity);
    }
  }

  private async acquire(): Promise<void> {
    const limit = Math.max(1, this.config.concurrency || 1);
    if (this.active < limit) {
      this.active += 1;
      return;
    }
    await new Promise<void>((resolve) => {
      this.waiters.push(() => {
        this.active += 1;
        resolve();
      });
    });
  }

  private release(): void {
    this.active = Math.max(0, this.active - 1);
    const next = this.waiters.shift();
    if (next) next();
  }

  private cacheKey(req: AiRequest): string {
    return `${req.kind}|${req.json ? 'json' : 'text'}|${req.temperature ?? ''}|${req.maxTokens ?? ''}|${req.messages
      .map((m) => `${m.role}:${m.content}`)
      .join('\n')}`;
  }

  /** 发起一次原始请求（带并发控制、重试、日志、缓存） */
  async run(req: AiRequest): Promise<AiResponse> {
    if (!isAiConfigUsable(this.config) && this.config.provider !== 'mock') {
      throw new AiError('NOT_CONFIGURED', 'AI 未配置：请在设置中填写接口地址、模型与密钥。');
    }
    const key = this.cacheKey(req);
    const cached = this.cache.get(key);
    if (cached && Date.now() - cached.at < this.cacheTtlMs) {
      return { ...cached.response, cached: true };
    }

    const maxAttempts = 3;
    let lastError: AiError | null = null;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      await this.acquire();
      this.calls += 1;
      try {
        const res = await this.provider.chat(req);
        this.log({
          id: `ai_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e6).toString(36)}`,
          kind: req.kind,
          prompt: req.messages.map((m) => m.content).join('\n').slice(0, 4000),
          response: res.text.slice(0, 4000),
          ok: true,
          ms: res.ms,
          at: Date.now(),
        });
        this.cache.set(key, { at: Date.now(), response: res });
        return res;
      } catch (err) {
        const aiErr =
          err instanceof AiError
            ? err
            : new AiError('NETWORK', err instanceof Error ? err.message : String(err));
        lastError = aiErr;
        this.log({
          id: `ai_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e6).toString(36)}`,
          kind: req.kind,
          prompt: req.messages.map((m) => m.content).join('\n').slice(0, 4000),
          response: '',
          ok: false,
          error: `${aiErr.code}: ${aiErr.message}`,
          ms: 0,
          at: Date.now(),
        });
        if (attempt < maxAttempts && isRetryableCode(aiErr.code) && !req.signal?.aborted) {
          await sleep(this.retryDelayMs * attempt);
          continue;
        }
        throw aiErr;
      } finally {
        this.release();
      }
    }
    throw lastError ?? new AiError('NETWORK', 'AI 请求失败');
  }

  /** 生成纯文本 */
  async runText(kind: AiTaskKind, req: Omit<AiRequest, 'kind'>): Promise<string> {
    const res = await this.run({ ...req, kind });
    return res.text.trim();
  }

  /**
   * 生成并校验 JSON：
   * 解析/校验失败时，把错误原因附在对话里再请求一次修复；仍失败则抛 INVALID_JSON / INVALID_SCHEMA。
   */
  async runJson<T>(
    kind: AiTaskKind,
    req: Omit<AiRequest, 'kind'>,
    validate: (value: unknown) => T,
  ): Promise<{ data: T; text: string }> {
    const first = await this.run({ ...req, kind, json: true });
    const firstAttempt = this.tryParse<T>(first.text, validate);
    if (firstAttempt.ok) return { data: firstAttempt.data, text: first.text };

    // 修复重试一次：把错误原因和上一次输出交给模型
    const repairMessages = [
      ...req.messages,
      { role: 'assistant' as const, content: first.text },
      {
        role: 'user' as const,
        content: `你上一次的输出不符合要求（${firstAttempt.error}）。请只返回一个合法的 JSON 对象，不要包含多余解释。`,
      },
    ];
    const second = await this.run({ ...req, kind, json: true, messages: repairMessages });
    const secondAttempt = this.tryParse<T>(second.text, validate);
    if (secondAttempt.ok) return { data: secondAttempt.data, text: second.text };
    if (secondAttempt.errorType === 'schema') {
      throw new AiError('INVALID_SCHEMA', `AI 输出未通过格式校验：${secondAttempt.error}`, { detail: second.text.slice(0, 500) });
    }
    throw new AiError('INVALID_JSON', `AI 输出不是合法 JSON：${secondAttempt.error}`, { detail: second.text.slice(0, 500) });
  }

  private tryParse<T>(
    text: string,
    validate: (value: unknown) => T,
  ): { ok: true; data: T } | { ok: false; error: string; errorType: 'json' | 'schema' } {
    let parsed: unknown;
    try {
      parsed = parseJsonText(text);
    } catch (err) {
      return { ok: false, error: `JSON 解析失败：${err instanceof Error ? err.message : String(err)}`, errorType: 'json' };
    }
    try {
      const data = validate(parsed);
      return { ok: true, data };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err), errorType: 'schema' };
    }
  }
}

let singleton: AiRuntime | null = null;

export function getAiRuntime(): AiRuntime {
  if (!singleton) singleton = new AiRuntime();
  return singleton;
}

/** 仅测试：替换单例 */
export function setAiRuntimeForTest(runtime: AiRuntime | null): void {
  singleton = runtime;
}

/** 重置为加载本地配置的新单例（设置面板保存后调用） */
export function resetAiRuntime(): AiRuntime {
  singleton = new AiRuntime();
  return singleton;
}

export { DEFAULT_AI_CONFIG };
export type { AiConfig };
export { createProvider };
export { hashString };
