import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import {
  DEFAULT_AI_CONFIG,
  chatEndpoint,
  clearAiConfig,
  isAiConfigUsable,
  loadAiConfig,
  normalizeAiConfig,
  saveAiConfig,
} from '../src/ai/config';
import { AI_CONFIG_KEY } from '../src/core/constants';

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string): string | null {
    return this.map.has(k) ? (this.map.get(k) as string) : null;
  }
  setItem(k: string, v: string): void {
    this.map.set(k, String(v));
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
  clear(): void {
    this.map.clear();
  }
}

describe('AI 配置 · normalize / load / save', () => {
  let original: unknown;
  beforeEach(() => {
    original = (globalThis as any).localStorage;
    (globalThis as any).localStorage = new MemoryStorage();
  });
  afterEach(() => {
    (globalThis as any).localStorage = original;
  });

  it('默认配置指向 OpenCode Go 与 deepseek-v4.1-flash', () => {
    expect(DEFAULT_AI_CONFIG.provider).toBe('opencode');
    expect(DEFAULT_AI_CONFIG.baseUrl).toBe('https://opencode.ai/zen/go/v1');
    expect(DEFAULT_AI_CONFIG.model).toBe('deepseek-v4.1-flash');
    expect(chatEndpoint(DEFAULT_AI_CONFIG)).toBe('https://opencode.ai/zen/go/v1/chat/completions');
  });

  it('normalize 会校验 provider、baseUrl 与数值范围', () => {
    const c = normalizeAiConfig({
      provider: 'bogus' as any,
      baseUrl: ' https://example.com/v1/// ',
      temperature: 9,
      maxTokens: 1,
      timeoutMs: 10,
      concurrency: 99,
    });
    expect(c.provider).toBe('opencode');
    expect(c.baseUrl).toBe('https://example.com/v1');
    expect(c.temperature).toBe(2);
    expect(c.maxTokens).toBe(64);
    expect(c.timeoutMs).toBe(5000);
    expect(c.concurrency).toBe(6);
    expect(c.model).toBe(DEFAULT_AI_CONFIG.model);
  });

  it('opencode 提供商在 baseUrl 为空时回落默认地址；openai-compat 则保持为空', () => {
    expect(normalizeAiConfig({ provider: 'opencode', baseUrl: '' }).baseUrl).toBe(DEFAULT_AI_CONFIG.baseUrl);
    expect(normalizeAiConfig({ provider: 'openai-compat', baseUrl: '' }).baseUrl).toBe('');
  });

  it('save / load 走 localStorage，密钥可原样读回', () => {
    const cfg = normalizeAiConfig({
      provider: 'openai-compat',
      baseUrl: 'http://127.0.0.1:1234/v1',
      model: 'local-model',
      apiKey: 'sk-test-key',
      temperature: 0.3,
      maxTokens: 512,
    });
    saveAiConfig(cfg);
    expect(JSON.parse(localStorage.getItem(AI_CONFIG_KEY) as string).apiKey).toBe('sk-test-key');
    const loaded = loadAiConfig();
    expect(loaded.provider).toBe('openai-compat');
    expect(loaded.baseUrl).toBe('http://127.0.0.1:1234/v1');
    expect(loaded.model).toBe('local-model');
    expect(loaded.apiKey).toBe('sk-test-key');
    expect(loaded.temperature).toBe(0.3);
    expect(loaded.maxTokens).toBe(512);
  });

  it('clearAiConfig 后恢复默认值', () => {
    saveAiConfig(normalizeAiConfig({ model: 'x', apiKey: 'k' }));
    clearAiConfig();
    expect(localStorage.getItem(AI_CONFIG_KEY)).toBeNull();
    expect(loadAiConfig().model).toBe(DEFAULT_AI_CONFIG.model);
  });

  it('损坏的 localStorage 数据不会导致崩溃', () => {
    localStorage.setItem(AI_CONFIG_KEY, '{not-json');
    const loaded = loadAiConfig();
    expect(loaded.provider).toBe('opencode');
    expect(loaded.model).toBe('deepseek-v4.1-flash');
  });

  it('isAiConfigUsable：需要 baseUrl/model/apiKey，mock 除外', () => {
    expect(isAiConfigUsable(normalizeAiConfig({ apiKey: '' }))).toBe(false);
    expect(isAiConfigUsable(normalizeAiConfig({ apiKey: 'k' }))).toBe(true);
    expect(isAiConfigUsable(normalizeAiConfig({ provider: 'openai-compat', baseUrl: '', apiKey: 'k' }))).toBe(false);
    expect(isAiConfigUsable(normalizeAiConfig({ provider: 'mock', apiKey: '' }))).toBe(true);
  });
});
