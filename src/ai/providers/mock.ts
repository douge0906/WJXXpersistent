// 万劫问仙 · 测试用 MockAiProvider（仅测试注入，不是运行时兜底）
import { AiError, type AiProvider, type AiRequest, type AiResponse } from '../types';

export type MockResponder = (req: AiRequest) => string | Promise<string>;

/**
 * 测试与模拟专用：
 * - 传入 responder 时，每次调用由它生成文本；
 * - 或者在 queue 中按顺序放入字符串（作为返回内容）或 Error（作为失败抛出）；
 * - 队列为空且无 responder 时抛 NETWORK 错误，绝不返回预写剧情。
 */
export class MockAiProvider implements AiProvider {
  readonly id = 'mock';
  readonly name = '测试模拟（仅测试）';
  calls: AiRequest[] = [];
  private queue: Array<string | Error> = [];
  private responder?: MockResponder;

  constructor(responder?: MockResponder) {
    this.responder = responder;
  }

  push(...responses: Array<string | Error>): this {
    this.queue.push(...responses);
    return this;
  }

  setResponder(responder: MockResponder | undefined): void {
    this.responder = responder;
  }

  reset(): void {
    this.calls = [];
    this.queue = [];
  }

  async chat(req: AiRequest): Promise<AiResponse> {
    const started = Date.now();
    this.calls.push(req);
    const next = this.queue.shift();
    if (next instanceof Error) {
      throw next;
    }
    let text: string;
    if (typeof next === 'string') {
      text = next;
    } else if (this.responder) {
      text = await this.responder(req);
    } else {
      throw new AiError('NETWORK', 'MockAiProvider 队列为空：测试未提供响应。');
    }
    return {
      text,
      model: 'mock-model',
      provider: 'mock',
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      ms: Date.now() - started,
    };
  }
}
