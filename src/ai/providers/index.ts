// 万劫问仙 · Provider 工厂
import type { AiConfig } from '../config';
import type { AiProvider } from '../types';
import { MockAiProvider, type MockResponder } from './mock';
import { OpenAICompatProvider, type FetchLike } from './openai-compat';

export interface ProviderOptions {
  fetchImpl?: FetchLike;
  sessionId?: string;
  /** 仅测试：注入 MockAiProvider 的应答器 */
  mockResponder?: MockResponder;
}

export function createProvider(config: AiConfig, opts: ProviderOptions = {}): AiProvider {
  if (config.provider === 'mock') {
    return new MockAiProvider(opts.mockResponder);
  }
  return new OpenAICompatProvider(config, { fetchImpl: opts.fetchImpl, sessionId: opts.sessionId });
}

export { MockAiProvider, OpenAICompatProvider };
export type { FetchLike, MockResponder };
