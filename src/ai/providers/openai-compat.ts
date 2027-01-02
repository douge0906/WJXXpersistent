// 万劫问仙 · OpenAI 兼容 Provider（OpenCode Go / 自建兼容端点）
import { effectiveChatEndpoint, isAiConfigUsable, type AiConfig } from '../config';
import { AiError, type AiProvider, type AiRequest, type AiResponse, type AiUsage } from '../types';

interface ChatCompletionChoice {
  message?: { content?: string | unknown };
  text?: string;
}

interface ChatCompletionBody {
  choices?: ChatCompletionChoice[];
  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
  model?: string;
  error?: { message?: string; type?: string };
}

function extractContent(content: string | unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string') {
          return (part as { text: string }).text;
        }
        return '';
      })
      .join('');
  }
  return '';
}

function readUsage(usage: ChatCompletionBody['usage']): AiUsage | undefined {
  if (!usage) return undefined;
  return {
    promptTokens: usage.prompt_tokens,
    completionTokens: usage.completion_tokens,
    totalTokens: usage.total_tokens,
  };
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * OpenAI 兼容的对话补全 Provider。
 * 端点：POST `${baseUrl}/chat/completions`
 * 头：Content-Type: application/json、Authorization: Bearer <apiKey>，
 *     opencode 提供商额外带 x-opencode-session: <sessionId>。
 */
export class OpenAICompatProvider implements AiProvider {
  readonly id: string;
  readonly name: string;
  private readonly config: AiConfig;
  private readonly fetchImpl: FetchLike;
  private readonly sessionId: string;

  constructor(config: AiConfig, opts: { fetchImpl?: FetchLike; sessionId?: string } = {}) {
    this.config = config;
    this.fetchImpl = opts.fetchImpl ?? ((input, init) => fetch(input, init));
    this.id = config.provider;
    this.name = config.provider === 'opencode' ? 'OpenCode Go' : 'OpenAI 兼容接口';
    this.sessionId = opts.sessionId ?? `wjxx-${Math.random().toString(36).slice(2, 10)}`;
  }

  async chat(req: AiRequest): Promise<AiResponse> {
    const started = Date.now();
    if (!isAiConfigUsable(this.config)) {
      throw new AiError('NOT_CONFIGURED', 'AI 未配置：请在设置中填写接口地址、模型与密钥。');
    }
    if (req.signal?.aborted) {
      throw new AiError('ABORTED', '请求已取消');
    }

    const controller = new AbortController();
    const onExternalAbort = () => controller.abort();
    req.signal?.addEventListener('abort', onExternalAbort, { once: true });

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${this.config.apiKey}`,
    };
    if (this.config.provider === 'opencode') {
      headers['x-opencode-session'] = this.sessionId;
    }

    const body = {
      model: this.config.model,
      messages: req.messages,
      temperature: req.temperature ?? this.config.temperature,
      max_tokens: req.maxTokens ?? this.config.maxTokens,
      stream: false,
    };

    let timedOut = false;
    let rejectTimeout: ((err: unknown) => void) | null = null;
    const timeoutPromise = new Promise<never>((_, reject) => {
      rejectTimeout = reject;
    });
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
      rejectTimeout?.(new AiError('TIMEOUT', `AI 请求超时（${this.config.timeoutMs}ms）`));
    }, this.config.timeoutMs);

    const fetchPromise = this.fetchImpl(effectiveChatEndpoint(this.config), {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    // 避免超时后迟到的 rejection 变成未处理异常
    fetchPromise.catch(() => {});

    let res: Response;
    try {
      res = await Promise.race([fetchPromise, timeoutPromise]);
    } catch (err) {
      clearTimeout(timer);
      req.signal?.removeEventListener('abort', onExternalAbort);
      if (timedOut) {
        throw new AiError('TIMEOUT', `AI 请求超时（${this.config.timeoutMs}ms）`);
      }
      if (req.signal?.aborted) {
        throw new AiError('ABORTED', '请求已取消');
      }
      const msg = err instanceof Error ? err.message : String(err);
      throw new AiError('NETWORK', `AI 网络请求失败：${msg}`);
    }
    clearTimeout(timer);
    req.signal?.removeEventListener('abort', onExternalAbort);

    const rawText = await res.text();
    let parsed: ChatCompletionBody | null = null;
    try {
      parsed = JSON.parse(rawText) as ChatCompletionBody;
    } catch {
      parsed = null;
    }

    if (!res.ok) {
      const detail = parsed?.error?.message ?? rawText.slice(0, 300);
      if (res.status === 401 || res.status === 403) {
        throw new AiError('UNAUTHORIZED', `AI 鉴权失败（${res.status}）：请检查密钥是否正确或已过期。`, {
          status: res.status,
          detail,
        });
      }
      if (res.status === 429) {
        throw new AiError('RATE_LIMITED', 'AI 请求过于频繁或额度不足（429），请稍后重试。', {
          status: res.status,
          detail,
        });
      }
      if (res.status >= 400 && res.status < 500) {
        throw new AiError('BAD_REQUEST', `AI 请求被拒绝（${res.status}）：${detail}`, { status: res.status, detail });
      }
      throw new AiError('SERVER', `AI 服务异常（${res.status}）：${detail}`, { status: res.status, detail });
    }

    if (!parsed) {
      throw new AiError('SERVER', 'AI 返回了无法解析的响应。', { detail: rawText.slice(0, 300) });
    }
    const choice = parsed.choices?.[0];
    const text = extractContent(choice?.message?.content ?? choice?.text ?? '');
    if (!text.trim()) {
      throw new AiError('SERVER', 'AI 返回内容为空。', { detail: rawText.slice(0, 300) });
    }
    return {
      text,
      model: parsed.model ?? this.config.model,
      provider: this.config.provider,
      usage: readUsage(parsed.usage),
      ms: Date.now() - started,
    };
  }
}
