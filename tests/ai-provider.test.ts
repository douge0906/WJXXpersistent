// P19 · AI 提供方适配层测试（mock fetch，不联网）
import { describe, it, expect, afterEach } from 'vitest';
import {
  RuleProvider,
  OpenAICompatProvider,
  OllamaProvider,
  DshProvider,
  createProvider,
  generateWithTimeout,
  extractJson,
  sanitizeEndpoint,
} from '../src/ai/providers';

const realFetch = globalThis.fetch;

function mockFetch(handler: (url: string, init?: RequestInit) => Promise<any>) {
  (globalThis as any).fetch = (url: any, init?: RequestInit) => handler(String(url), init);
}

afterEach(() => {
  (globalThis as any).fetch = realFetch;
});

describe('P19 · 提供方与解析', () => {
  it('extractJson 容忍围栏与前后说明', () => {
    expect(extractJson('{"a":1}')).toEqual({ a: 1 });
    expect(extractJson('```json\n{"a":2}\n```')).toEqual({ a: 2 });
    expect(extractJson('说明文字 {"a":3} 结尾')).toEqual({ a: 3 });
    expect(extractJson('not json')).toBeNull();
    expect(extractJson('')).toBeNull();
  });

  it('sanitizeEndpoint 只接受 http/https 且长度受限', () => {
    expect(sanitizeEndpoint('https://api.example.com/v1/')).toBe('https://api.example.com/v1');
    expect(sanitizeEndpoint('http://127.0.0.1:11434')).toBe('http://127.0.0.1:11434');
    expect(sanitizeEndpoint('javascript:alert(1)')).toBe('');
    expect(sanitizeEndpoint('file:///etc/passwd')).toBe('');
    expect(sanitizeEndpoint('')).toBe('');
    expect(sanitizeEndpoint('https://' + 'a'.repeat(400))).toBe('');
  });

  it('createProvider 按模式与端点选择，非法配置回落 RuleProvider', () => {
    expect(createProvider({ mode: 'rule' })).toBeInstanceOf(RuleProvider);
    expect(createProvider({ mode: 'openai', endpoint: 'https://api.example.com/v1' })).toBeInstanceOf(OpenAICompatProvider);
    expect(createProvider({ mode: 'ollama', endpoint: 'http://localhost:11434' })).toBeInstanceOf(OllamaProvider);
    expect(createProvider({ mode: 'dsh', endpoint: 'http://127.0.0.1:53072/ai' })).toBeInstanceOf(DshProvider);
    expect(createProvider({ mode: 'openai', endpoint: 'bad' })).toBeInstanceOf(RuleProvider);
    expect(createProvider({ mode: 'evil' as any, endpoint: 'https://x.com' })).toBeInstanceOf(RuleProvider);
  });

  it('RuleProvider 永不联网、永不出提案', async () => {
    const p = new RuleProvider();
    expect(p.online).toBe(false);
    expect(await generateWithTimeout(p, { system: 's', user: 'u' })).toBeNull();
  });

  it('OpenAI 兼容：解析 choices[0].message.content 的 JSON', async () => {
    let seenBody: any = null;
    mockFetch(async (_url, init) => {
      seenBody = JSON.parse(String(init?.body ?? '{}'));
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({
          choices: [{ message: { content: '```json\n{"kind":"world","templateId":"we_qi_flow","reason":"灵气回升"}\n```' } }],
        }),
      };
    });
    const p = createProvider({ mode: 'openai', endpoint: 'https://api.example.com/v1', model: 'm1' });
    const out = await p.generate({ system: 'sys', user: 'usr', maxTokens: 123 });
    expect(out).toEqual({ kind: 'world', templateId: 'we_qi_flow', reason: '灵气回升' });
    expect(seenBody.model).toBe('m1');
    expect(seenBody.messages[0]).toEqual({ role: 'system', content: 'sys' });
    expect(seenBody.messages[1]).toEqual({ role: 'user', content: 'usr' });
  });

  it('Ollama：自动补 /api/chat 并解析 response 文本', async () => {
    let calledUrl = '';
    mockFetch(async (url) => {
      calledUrl = url;
      return { ok: true, status: 200, text: async () => JSON.stringify({ response: '{"kind":"npc_plan","priority":0.5}' }) };
    });
    const p = createProvider({ mode: 'ollama', endpoint: 'http://localhost:11434', model: 'qwen' });
    const out = await p.generate({ system: 's', user: 'u' });
    expect(calledUrl).toBe('http://localhost:11434/api/chat');
    expect(out).toEqual({ kind: 'npc_plan', priority: 0.5 });
  });

  it('DSH 宿主：POST 结构化字段并解包 payload', async () => {
    mockFetch(async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}'));
      expect(body.system).toBe('s');
      expect(body.user).toBe('u');
      return { ok: true, status: 200, text: async () => JSON.stringify({ content: '{"title":"t","body":"b","choicesLabels":["a","b"]}' }) };
    });
    const p = createProvider({ mode: 'dsh', endpoint: 'http://127.0.0.1:53072/ai' });
    const out = await p.generate({ system: 's', user: 'u' });
    expect(out).toEqual({ title: 't', body: 'b', choicesLabels: ['a', 'b'] });
  });

  it('HTTP 错误 / 非法 JSON / 抛错 → generateWithTimeout 返回 null（不抛出）', async () => {
    mockFetch(async () => ({ ok: false, status: 500, text: async () => 'err' }));
    const p = createProvider({ mode: 'openai', endpoint: 'https://api.example.com/v1' });
    expect(await generateWithTimeout(p, { system: 's', user: 'u' })).toBeNull();
    mockFetch(async () => ({ ok: true, status: 200, text: async () => '不是 JSON' }));
    expect(await generateWithTimeout(p, { system: 's', user: 'u' })).toBeNull();
    mockFetch(async () => { throw new Error('network down'); });
    expect(await generateWithTimeout(p, { system: 's', user: 'u' })).toBeNull();
  });

  it('超时中止并返回 null，不等待挂起的请求', async () => {
    mockFetch(() => new Promise(() => { /* 永不 resolve */ }));
    const p = createProvider({ mode: 'openai', endpoint: 'https://api.example.com/v1' });
    const t0 = Date.now();
    const out = await generateWithTimeout(p, { system: 's', user: 'u' }, 30);
    expect(out).toBeNull();
    expect(Date.now() - t0).toBeLessThan(1000);
  });

  it('fetch 不存在时返回 null，不抛出', async () => {
    (globalThis as any).fetch = undefined;
    const p = createProvider({ mode: 'openai', endpoint: 'https://api.example.com/v1' });
    expect(await generateWithTimeout(p, { system: 's', user: 'u' })).toBeNull();
  });
});
