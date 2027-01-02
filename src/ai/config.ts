// 万劫问仙 · AI 统一接口层配置（可配置模型与密钥）
import { AI_CONFIG_KEY } from '../core/constants';

export type AiProviderId = 'opencode' | 'openai-compat' | 'mock';

export interface AiConfig {
  provider: AiProviderId;
  /** OpenAI 兼容风格的基础地址，例如 https://opencode.ai/zen/go/v1 */
  baseUrl: string;
  model: string;
  apiKey: string;
  /** 单次请求温度 */
  temperature: number;
  /** 单次最大输出 token */
  maxTokens: number;
  /** 请求超时（毫秒） */
  timeoutMs: number;
  /** 同时进行中的请求上限 */
  concurrency: number;
}

export const AI_PROVIDER_LABELS: Record<AiProviderId, string> = {
  opencode: 'OpenCode Go',
  'openai-compat': 'OpenAI 兼容接口',
  mock: '测试模拟（仅测试）',
};

export const DEFAULT_AI_CONFIG: AiConfig = {
  provider: 'opencode',
  baseUrl: 'https://opencode.ai/zen/go/v1',
  model: 'deepseek-v4.1-flash',
  apiKey: '',
  temperature: 0.8,
  maxTokens: 900,
  timeoutMs: 45000,
  concurrency: 2,
};

function clampInt(v: unknown, lo: number, hi: number, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : NaN;
  if (Number.isNaN(n)) return fallback;
  return Math.max(lo, Math.min(hi, n));
}

function clampNum(v: unknown, lo: number, hi: number, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : NaN;
  if (Number.isNaN(n)) return fallback;
  return Math.max(lo, Math.min(hi, n));
}

/** 合并默认值并做范围校验；空 baseUrl 在 opencode 提供商下回落到默认地址 */
export function normalizeAiConfig(partial: Partial<AiConfig> | null | undefined): AiConfig {
  const p = partial ?? {};
  const provider: AiProviderId =
    p.provider === 'opencode' || p.provider === 'openai-compat' || p.provider === 'mock'
      ? p.provider
      : DEFAULT_AI_CONFIG.provider;
  const baseUrlRaw = typeof p.baseUrl === 'string' ? p.baseUrl.trim() : '';
  const baseUrl = baseUrlRaw.replace(/\/+$/, '') || (provider === 'opencode' ? DEFAULT_AI_CONFIG.baseUrl : '');
  return {
    provider,
    baseUrl,
    model: (typeof p.model === 'string' && p.model.trim()) || DEFAULT_AI_CONFIG.model,
    apiKey: typeof p.apiKey === 'string' ? p.apiKey.trim() : '',
    temperature: clampNum(p.temperature, 0, 2, DEFAULT_AI_CONFIG.temperature),
    maxTokens: clampInt(p.maxTokens, 64, 8192, DEFAULT_AI_CONFIG.maxTokens),
    timeoutMs: clampInt(p.timeoutMs, 5000, 180000, DEFAULT_AI_CONFIG.timeoutMs),
    concurrency: clampInt(p.concurrency, 1, 6, DEFAULT_AI_CONFIG.concurrency),
  };
}

/** 从环境变量读取开发期默认密钥（VITE_AI_API_KEY），避免把密钥写进仓库 */
export function envApiKey(): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    return env?.VITE_AI_API_KEY?.trim() ?? '';
  } catch {
    return '';
  }
}

export function loadAiConfig(): AiConfig {
  let stored: Partial<AiConfig> | null = null;
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(AI_CONFIG_KEY);
      if (raw) stored = JSON.parse(raw) as Partial<AiConfig>;
    }
  } catch {
    stored = null;
  }
  const merged = normalizeAiConfig(stored ?? {});
  if (!merged.apiKey) merged.apiKey = envApiKey();
  return merged;
}

export function saveAiConfig(config: AiConfig): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(normalizeAiConfig(config)));
    }
  } catch {
    /* 存储不可用时忽略；界面仍会提示未保存 */
  }
}

export function clearAiConfig(): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(AI_CONFIG_KEY);
  } catch {
    /* ignore */
  }
}

/** 判断配置是否可直接发起请求（mock 用于测试） */
export function isAiConfigUsable(config: AiConfig): boolean {
  if (config.provider === 'mock') return true;
  return Boolean(config.baseUrl && config.model && config.apiKey);
}

export function chatEndpoint(config: AiConfig): string {
  const base = config.baseUrl.replace(/\/+$/, '');
  if (base.endsWith('/chat/completions')) return base;
  return `${base}/chat/completions`;
}

/** 浏览器经本地 Vite 预览/开发服务器访问时，默认 OpenCode 端点改走同源代理 */
export function effectiveChatEndpoint(config: AiConfig): string {
  try {
    const loc = (globalThis as { location?: Location }).location;
    if (
      loc &&
      config.provider === 'opencode' &&
      config.baseUrl.replace(/\/+$/, '') === DEFAULT_AI_CONFIG.baseUrl &&
      (loc.hostname === '127.0.0.1' || loc.hostname === 'localhost') &&
      (loc.protocol === 'http:' || loc.protocol === 'https:')
    ) {
      return `${loc.origin}/ai-proxy/chat/completions`;
    }
  } catch {
    /* 非浏览器环境按直连处理 */
  }
  return chatEndpoint(config);
}
