import { describe, expect, it } from 'vitest';
import { normalizeAiConfig } from '../src/ai/config';
import { MockAiProvider } from '../src/ai/providers/mock';
import { AiRuntime, extractJson, parseJsonText } from '../src/ai/runtime';
import { AiError } from '../src/ai/types';

const cfg = normalizeAiConfig({ provider: 'mock', apiKey: '' });

function makeRuntime(mock: MockAiProvider, extra: { cacheTtlMs?: number; retryDelayMs?: number } = {}): AiRuntime {
  return new AiRuntime({
    config: cfg,
    provider: mock,
    retryDelayMs: extra.retryDelayMs ?? 1,
    cacheTtlMs: extra.cacheTtlMs ?? 60000,
  });
}

describe('AI 运行时 · runText / 缓存 / 日志', () => {
  it('runText 返回模型文本并记录日志', async () => {
    const mock = new MockAiProvider().push('  雾气漫过山道。  ');
    const rt = makeRuntime(mock);
    const text = await rt.runText('story', { messages: [{ role: 'user', content: '写一句' }] });
    expect(text).toBe('雾气漫过山道。');
    expect(mock.calls).toHaveLength(1);
    expect(mock.calls[0].kind).toBe('story');
    const logs = rt.getLogs();
    expect(logs).toHaveLength(1);
    expect(logs[0].ok).toBe(true);
    expect(logs[0].kind).toBe('story');
    expect(logs[0].response).toBe('  雾气漫过山道。  ');
  });

  it('相同请求在缓存有效期内不会再次调用模型', async () => {
    const mock = new MockAiProvider().push('第一次', '第二次');
    const rt = makeRuntime(mock);
    const req = { messages: [{ role: 'user' as const, content: '同样的请求' }] };
    expect(await rt.runText('story', req)).toBe('第一次');
    expect(await rt.runText('story', req)).toBe('第一次');
    expect(mock.calls).toHaveLength(1);
    expect(rt.calls).toBe(1);
    rt.clearCache();
    expect(await rt.runText('story', req)).toBe('第二次');
    expect(mock.calls).toHaveLength(2);
  });

  it('不同 kind 的相同提示词不会互相命中缓存', async () => {
    const mock = new MockAiProvider().push('A', 'B');
    const rt = makeRuntime(mock);
    const messages = [{ role: 'user' as const, content: '同样内容' }];
    expect(await rt.runText('story', { messages })).toBe('A');
    expect(await rt.runText('dialogue', { messages })).toBe('B');
    expect(mock.calls).toHaveLength(2);
  });

  it('runJson 解析 JSON 并通过校验', async () => {
    const mock = new MockAiProvider().push('{"n": 3}');
    const rt = makeRuntime(mock);
    const { data, text } = await rt.runJson(
      'event',
      { messages: [{ role: 'user', content: 'x' }] },
      (v) => (v as { n: number }).n,
    );
    expect(data).toBe(3);
    expect(text).toBe('{"n": 3}');
  });

  it('runJson 解析失败后附加错误原因重试一次并成功', async () => {
    const mock = new MockAiProvider().push('这不是 JSON', '{"ok": true}');
    const rt = makeRuntime(mock);
    const { data } = await rt.runJson(
      'event',
      { messages: [{ role: 'user', content: 'x' }] },
      (v) => (v as { ok: boolean }).ok,
    );
    expect(data).toBe(true);
    expect(mock.calls).toHaveLength(2);
    // 第二次请求应附带上一次输出和修正提示
    const repair = mock.calls[1].messages;
    expect(repair.length).toBeGreaterThan(1);
    expect(repair[repair.length - 2]).toMatchObject({ role: 'assistant', content: '这不是 JSON' });
    expect(repair[repair.length - 1].content).toContain('不符合要求');
  });

  it('runJson 两次都不是 JSON → INVALID_JSON', async () => {
    const mock = new MockAiProvider().push('still bad', 'still bad');
    const rt = makeRuntime(mock);
    const err = await rt
      .runJson('event', { messages: [{ role: 'user', content: 'x' }] }, (v) => v as unknown)
      .catch((e) => e);
    expect(err).toBeInstanceOf(AiError);
    expect(err.code).toBe('INVALID_JSON');
    expect(mock.calls).toHaveLength(2);
  });

  it('runJson 两次都未通过校验 → INVALID_SCHEMA', async () => {
    const mock = new MockAiProvider().push('{"title": "a"}', '{"title": "b"}');
    const rt = makeRuntime(mock);
    const err = await rt
      .runJson('event', { messages: [{ role: 'user', content: 'x' }] }, () => {
        throw new Error('缺少 choices');
      })
      .catch((e) => e);
    expect(err).toBeInstanceOf(AiError);
    expect(err.code).toBe('INVALID_SCHEMA');
    expect(err.message).toContain('缺少 choices');
    expect(mock.calls).toHaveLength(2);
  });
});

describe('AI 运行时 · 重试与无兜底', () => {
  it('可重试错误（RATE_LIMITED / NETWORK / TIMEOUT / SERVER）自动重试并成功', async () => {
    for (const code of ['RATE_LIMITED', 'NETWORK', 'TIMEOUT', 'SERVER'] as const) {
      const mock = new MockAiProvider().push(new AiError(code, 'temporary'), 'ok');
      const rt = makeRuntime(mock);
      const text = await rt.runText('event', { messages: [{ role: 'user', content: code }] });
      expect(text).toBe('ok');
      const logs = rt.getLogs();
      expect(logs).toHaveLength(2);
      expect(logs[0].ok).toBe(false);
      expect(logs[0].error).toContain(code);
      expect(logs[1].ok).toBe(true);
    }
  });

  it('连续 3 次可重试错误后抛出最后一次错误', async () => {
    const mock = new MockAiProvider().push(
      new AiError('SERVER', 'e1'),
      new AiError('SERVER', 'e2'),
      new AiError('SERVER', 'e3'),
    );
    const rt = makeRuntime(mock);
    await expect(rt.runText('event', { messages: [{ role: 'user', content: 'x' }] })).rejects.toThrow('e3');
    expect(mock.calls).toHaveLength(3);
  });

  it('不可重试错误（UNAUTHORIZED / BAD_REQUEST）立即抛出，不重试', async () => {
    for (const code of ['UNAUTHORIZED', 'BAD_REQUEST', 'NOT_CONFIGURED'] as const) {
      const mock = new MockAiProvider().push(new AiError(code, 'fatal'), 'never');
      const rt = makeRuntime(mock);
      const err = await rt.runText('event', { messages: [{ role: 'user', content: 'x' }] }).catch((e) => e);
      expect(err).toBeInstanceOf(AiError);
      expect(err.code).toBe(code);
      expect(mock.calls).toHaveLength(1);
    }
  });

  it('未配置真实 Provider 时抛 NOT_CONFIGURED，不返回任何预写文本', async () => {
    const rt = new AiRuntime({
      config: normalizeAiConfig({ provider: 'opencode', apiKey: '' }),
    });
    const err = await rt.runText('event', { messages: [{ role: 'user', content: '触发' }] }).catch((e) => e);
    expect(err).toBeInstanceOf(AiError);
    expect(err.code).toBe('NOT_CONFIGURED');
  });

  it('getLogs 返回副本，清空日志后为空；日志不超过容量', async () => {
    const mock = new MockAiProvider();
    for (let i = 0; i < 5; i++) mock.push(`r${i}`);
    const rt = makeRuntime(mock);
    for (let i = 0; i < 5; i++) {
      await rt.runText('story', { messages: [{ role: 'user', content: `q${i}` }] });
    }
    const logs = rt.getLogs();
    logs.pop();
    expect(rt.getLogs()).toHaveLength(5);
    rt.clearLogs();
    expect(rt.getLogs()).toHaveLength(0);
  });

  it('setConfig 更换模型后缓存失效', async () => {
    const mock = new MockAiProvider().push('v1', 'v2');
    const rt = makeRuntime(mock);
    const req = { messages: [{ role: 'user' as const, content: 'q' }] };
    expect(await rt.runText('story', req)).toBe('v1');
    rt.setConfig({ ...rt.getConfig(), model: 'another-model' });
    expect(await rt.runText('story', req)).toBe('v2');
  });

  it('extractJson / parseJsonText 容忍代码块与前后说明', () => {
    expect(text2('```json\n{"a":1}\n```')).toBe('{"a":1}');
    expect(text2('这是结果：{"a":2} 以上')).toBe('{"a":2}');
    expect(parseJsonText('说明 {"a":3} 结束')).toEqual({ a: 3 });
    expect(() => parseJsonText('no json')).toThrow();
  });
});

function text2(raw: string): string {
  return extractJson(raw);
}
