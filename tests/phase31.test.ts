import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_AI_CONFIG, chatEndpoint, effectiveChatEndpoint, normalizeAiConfig } from '../src/ai/config';

const g = globalThis as { location?: unknown };

afterEach(() => {
  delete g.location;
});

function setLocation(origin: string, hostname: string, protocol = 'http:'): void {
  g.location = { origin, hostname, protocol };
}

describe('阶段31 · 美术升级与本地 AI 同源代理', () => {
  it('非浏览器环境按直连端点处理', () => {
    const cfg = normalizeAiConfig({ provider: 'opencode' });
    expect(effectiveChatEndpoint(cfg)).toBe('https://opencode.ai/zen/go/v1/chat/completions');
    expect(effectiveChatEndpoint(cfg)).toBe(chatEndpoint(cfg));
  });

  it('本地预览使用默认 OpenCode 端点时改走同源代理', () => {
    setLocation('http://127.0.0.1:5180', '127.0.0.1');
    const cfg = normalizeAiConfig({ provider: 'opencode', apiKey: 'k' });
    expect(effectiveChatEndpoint(cfg)).toBe('http://127.0.0.1:5180/ai-proxy/chat/completions');
  });

  it('localhost 同样走同源代理', () => {
    setLocation('http://localhost:5180', 'localhost');
    const cfg = normalizeAiConfig({ provider: 'opencode', apiKey: 'k' });
    expect(effectiveChatEndpoint(cfg)).toBe('http://localhost:5180/ai-proxy/chat/completions');
  });

  it('自定义接口地址保持直连', () => {
    setLocation('http://127.0.0.1:5180', '127.0.0.1');
    const cfg = normalizeAiConfig({ provider: 'opencode', baseUrl: 'https://my.proxy.example/v1', apiKey: 'k' });
    expect(effectiveChatEndpoint(cfg)).toBe('https://my.proxy.example/v1/chat/completions');
  });

  it('非 opencode 提供商不代理', () => {
    setLocation('http://127.0.0.1:5180', '127.0.0.1');
    const cfg = normalizeAiConfig({ provider: 'openai-compat', baseUrl: DEFAULT_AI_CONFIG.baseUrl, apiKey: 'k' });
    expect(effectiveChatEndpoint(cfg)).toBe(chatEndpoint(cfg));
  });

  it('线上域名保持直连', () => {
    setLocation('https://game.example.com', 'game.example.com', 'https:');
    const cfg = normalizeAiConfig({ provider: 'opencode', apiKey: 'k' });
    expect(effectiveChatEndpoint(cfg)).toBe('https://opencode.ai/zen/go/v1/chat/completions');
  });
});
