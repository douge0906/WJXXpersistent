// 万劫问仙 · AI 统一接口层类型
// 设计原则：游戏内所有叙事（事件、对话、NPC、因果、剧情）只能经由本接口调用大模型生成；
// 无预写剧本兜底——调用失败即抛错并由界面提示重试。

export type AiMessageRole = 'system' | 'user' | 'assistant';

export interface AiMessage {
  role: AiMessageRole;
  content: string;
}

export type AiTaskKind =
  | 'event'
  | 'dialogue'
  | 'npc'
  | 'causality'
  | 'story'
  | 'combat'
  | 'beast'
  | 'image'
  | 'test';

export interface AiRequest {
  kind: AiTaskKind;
  messages: AiMessage[];
  temperature?: number;
  maxTokens?: number;
  /** 期望模型返回 JSON 对象（由 runtime 解析校验） */
  json?: boolean;
  signal?: AbortSignal;
}

export interface AiUsage {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

export interface AiResponse {
  text: string;
  model: string;
  provider: string;
  usage?: AiUsage;
  ms: number;
  /** 本次结果来自短时缓存 */
  cached?: boolean;
}

export interface AiLogRecord {
  id: string;
  kind: string;
  prompt: string;
  response: string;
  ok: boolean;
  error?: string;
  ms: number;
  at: number;
}

export type AiErrorCode =
  | 'NOT_CONFIGURED'
  | 'UNAUTHORIZED'
  | 'RATE_LIMITED'
  | 'NETWORK'
  | 'TIMEOUT'
  | 'SERVER'
  | 'BAD_REQUEST'
  | 'INVALID_JSON'
  | 'INVALID_SCHEMA'
  | 'ABORTED';

export class AiError extends Error {
  code: AiErrorCode;
  status?: number;
  detail?: string;

  constructor(code: AiErrorCode, message: string, opts: { status?: number; detail?: string } = {}) {
    super(message);
    this.name = 'AiError';
    this.code = code;
    this.status = opts.status;
    this.detail = opts.detail;
  }

  get retryable(): boolean {
    return this.code === 'RATE_LIMITED' || this.code === 'NETWORK' || this.code === 'TIMEOUT' || this.code === 'SERVER';
  }
}

export function isRetryableCode(code: AiErrorCode): boolean {
  return code === 'RATE_LIMITED' || code === 'NETWORK' || code === 'TIMEOUT' || code === 'SERVER';
}

export interface AiProvider {
  readonly id: string;
  readonly name: string;
  chat(req: AiRequest): Promise<AiResponse>;
}
