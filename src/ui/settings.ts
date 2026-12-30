// 万劫问仙 · 天机设置（AI 接口配置 / 游戏设置）与 AI 日志
import {
  AI_PROVIDER_LABELS,
  clearAiConfig,
  normalizeAiConfig,
  type AiConfig,
  type AiProviderId,
} from '../ai/config';
import { AiError } from '../ai/types';
import type { AiRuntime } from '../ai/runtime';
import { loadSettings, saveSettings, type FontSizeKey, type GameSettings } from '../core/settings';
import { button, el } from './dom';
import { SUPPORTED_MODELS_HINT } from './settings-hint';

export interface SettingsHandlers {
  onClose(): void;
  onSaved(config: AiConfig, settings: GameSettings): void;
}

function field(label: string, control: HTMLElement, hint?: string): HTMLElement {
  const kids: HTMLElement[] = [el('label', { text: label }), control];
  if (hint) kids.push(el('div', { className: 'hint', text: hint }));
  return el('div', { className: 'field-row' }, [el('label', { text: label }), el('div', { className: 'field-control' }, [control])]);
}

export function createSettingsModal(runtime: AiRuntime, handlers: SettingsHandlers): { root: HTMLDivElement; destroy(): void } {
  const current = runtime.getConfig();
  const settings = loadSettings();
  let working: AiConfig = { ...current };

  const providerSelect = el('select', {
    className: 'input',
    attrs: { id: 'input-ai-provider' },
    on: {
      change: (ev) => {
        working.provider = (ev.target as HTMLSelectElement).value as AiProviderId;
        if (working.provider === 'opencode' && !working.baseUrl) working.baseUrl = 'https://opencode.ai/zen/go/v1';
      },
    },
  });
  (Object.keys(AI_PROVIDER_LABELS) as AiProviderId[]).forEach((id) => {
    providerSelect.appendChild(
      el('option', { attrs: { value: id, selected: id === working.provider }, text: AI_PROVIDER_LABELS[id] }),
    );
  });

  const baseUrlInput = el('input', {
    className: 'input',
    attrs: { type: 'text', id: 'input-ai-baseurl', value: working.baseUrl, placeholder: 'https://opencode.ai/zen/go/v1' },
    on: {
      input: (ev) => {
        working.baseUrl = (ev.target as HTMLInputElement).value;
      },
    },
  });

  const modelInput = el('input', {
    className: 'input',
    attrs: { type: 'text', id: 'input-ai-model', value: working.model, placeholder: 'deepseek-v4.1-flash' },
    on: {
      input: (ev) => {
        working.model = (ev.target as HTMLInputElement).value;
      },
    },
  });

  const apiKeyInput = el('input', {
    className: 'input',
    attrs: { type: 'password', id: 'input-ai-apikey', value: working.apiKey, placeholder: 'API Key', autocomplete: 'off' },
    on: {
      input: (ev) => {
        working.apiKey = (ev.target as HTMLInputElement).value;
      },
    },
  });

  const tempInput = el('input', {
    className: 'input',
    attrs: { type: 'number', id: 'input-ai-temperature', min: 0, max: 2, step: 0.1, value: working.temperature },
    on: {
      input: (ev) => {
        working.temperature = Number((ev.target as HTMLInputElement).value);
      },
    },
  });

  const maxTokensInput = el('input', {
    className: 'input',
    attrs: { type: 'number', id: 'input-ai-maxtokens', min: 64, max: 8192, step: 64, value: working.maxTokens },
    on: {
      input: (ev) => {
        working.maxTokens = Number((ev.target as HTMLInputElement).value);
      },
    },
  });

  const timeoutInput = el('input', {
    className: 'input',
    attrs: { type: 'number', id: 'input-ai-timeout', min: 5000, max: 180000, step: 1000, value: working.timeoutMs },
    on: {
      input: (ev) => {
        working.timeoutMs = Number((ev.target as HTMLInputElement).value);
      },
    },
  });

  const concurrencyInput = el('input', {
    className: 'input',
    attrs: { type: 'number', id: 'input-ai-concurrency', min: 1, max: 6, step: 1, value: working.concurrency },
    on: {
      input: (ev) => {
        working.concurrency = Number((ev.target as HTMLInputElement).value);
      },
    },
  });

  const testOutput = el('div', { className: 'hint', attrs: { id: 'ai-test-output' } });

  const testBtn = button(
    '测试连接',
    'btn btn-small',
    async () => {
      const next = normalizeAiConfig(working);
      runtime.setConfig(next);
      testOutput.textContent = '正在连接天机……';
      testOutput.style.color = '';
      const started = performance.now();
      try {
        const reply = await runtime.runText('test', {
          messages: [{ role: 'user', content: '请只回复四个字：天机已通' }],
          maxTokens: 64,
          temperature: 0,
        });
        const ms = Math.round(performance.now() - started);
        testOutput.textContent = `连接成功（${ms}ms）：${reply.slice(0, 80)}`;
        testOutput.style.color = '#9ad88a';
      } catch (err) {
        const e = err instanceof AiError ? err : new AiError('NETWORK', String(err));
        testOutput.textContent = `连接失败 [${e.code}]：${e.message}`;
        testOutput.style.color = '#ff9a80';
      }
    },
    { id: 'btn-ai-test' },
  );

  // 游戏设置
  const soundCheck = el('input', {
    attrs: { type: 'checkbox', id: 'check-sound' },
    on: {
      change: (ev) => {
        settings.sound = (ev.target as HTMLInputElement).checked;
      },
    },
  });
  if (settings.sound) soundCheck.setAttribute('checked', 'checked');

  const fontSelect = el('select', {
    className: 'input',
    attrs: { id: 'select-font-scale' },
    on: {
      change: (ev) => {
        settings.fontScale = (ev.target as HTMLSelectElement).value as FontSizeKey;
      },
    },
  });
  for (const [value, label] of [
    ['small', '小'],
    ['normal', '标准'],
    ['large', '大'],
  ]) {
    fontSelect.appendChild(el('option', { attrs: { value, selected: settings.fontScale === value }, text: label }));
  }

  const errorLine = el('div', { className: 'error-box', attrs: { id: 'settings-error' } });
  errorLine.style.display = 'none';

  const saveBtn = button(
    '保存设置',
    'btn btn-primary btn-small',
    () => {
      const next = normalizeAiConfig(working);
      errorLine.style.display = 'none';
      if (next.provider !== 'mock' && !next.baseUrl) {
        errorLine.textContent = '接口地址不能为空。';
        errorLine.style.display = '';
        return;
      }
      runtime.setConfig(next);
      runtime.saveConfig();
      saveSettings(settings);
      handlers.onSaved(next, settings);
      handlers.onClose();
    },
    { id: 'btn-settings-save' },
  );

  const clearBtn = button(
    '清除 AI 配置',
    'btn btn-small btn-danger',
    () => {
      clearAiConfig();
      working = normalizeAiConfig({});
      runtime.setConfig(working);
      providerSelect.value = working.provider;
      baseUrlInput.value = working.baseUrl;
      modelInput.value = working.model;
      apiKeyInput.value = '';
      testOutput.textContent = '已清除本机保存的 AI 配置。';
    },
    { id: 'btn-settings-clear' },
  );

  const closeBtn = button('关闭', 'btn btn-small btn-ghost', () => handlers.onClose(), { id: 'btn-settings-close' });

  const modal = el('div', { className: 'modal', attrs: { id: 'settings-modal' } }, [
    el('div', { className: 'modal-title', text: '天机设置' }),
    el('div', { className: 'modal-subtitle', text: 'AI 统一接口层：可配置模型与密钥。所有剧情、事件、对话均由大模型实时生成，不设兜底。' }),
    el('div', { className: 'section-title', text: '模型与密钥' }),
    field('接口类型', providerSelect),
    field('接口地址', baseUrlInput, 'OpenAI 兼容地址，系统会自动拼接 /chat/completions'),
    field('模型', modelInput, SUPPORTED_MODELS_HINT),
    field('密钥', apiKeyInput, '仅保存在本机浏览器 localStorage，不会上传到任何第三方。'),
    field('温度', tempInput),
    field('最大输出', maxTokensInput),
    field('超时(ms)', timeoutInput),
    field('并发数', concurrencyInput),
    el('div', { className: 'btn-row' }, [testBtn, clearBtn]),
    testOutput,
    el('div', { className: 'section-title', text: '游戏设置' }),
    field('音效', soundCheck),
    field('字号', fontSelect),
    errorLine,
    el('div', { className: 'modal-actions' }, [saveBtn, closeBtn]),
  ]);

  const root = el('div', {
    className: 'modal-backdrop',
    on: {
      click: (ev) => {
        if (ev.target === root) handlers.onClose();
      },
    },
  }, [modal]);

  return { root, destroy: () => root.remove() };
}

/** AI 日志弹窗 */
export function createLogModal(runtime: AiRuntime, onClose: () => void): { root: HTMLDivElement; destroy(): void } {
  const logs = runtime.getLogs().slice().reverse();
  const box = el('div', { className: 'ai-log-box', attrs: { id: 'ai-log-box' } });
  if (logs.length === 0) {
    box.textContent = '（暂无 AI 调用记录）';
  } else {
    for (const l of logs) {
      const time = new Date(l.at).toLocaleTimeString();
      const head = el('div', {
        className: l.ok ? 'ai-log-ok' : 'ai-log-fail',
        text: `[${time}] ${l.kind} · ${l.ok ? `成功 ${l.ms}ms` : `失败 ${l.error ?? ''}`}`,
      });
      box.appendChild(head);
      box.appendChild(el('div', { text: `提示：${l.prompt.replace(/\s+/g, ' ').slice(0, 160)}` }));
      box.appendChild(el('div', { text: `回复：${(l.response || '').replace(/\s+/g, ' ').slice(0, 220)}` }));
      box.appendChild(el('div', { text: '────' }));
    }
  }

  const modal = el('div', { className: 'modal', attrs: { id: 'ai-log-modal' } }, [
    el('div', { className: 'modal-title', text: 'AI 日志' }),
    el('div', { className: 'modal-subtitle', text: `最近 ${logs.length} 条（共保留 100 条环形记录）` }),
    box,
    el('div', { className: 'modal-actions' }, [
      button(
        '清空日志',
        'btn btn-small btn-danger',
        () => {
          runtime.clearLogs();
          box.textContent = '（日志已清空）';
        },
        { id: 'btn-log-clear' },
      ),
      button('关闭', 'btn btn-small btn-primary', () => onClose(), { id: 'btn-log-close' }),
    ]),
  ]);

  const root = el('div', {
    className: 'modal-backdrop',
    on: {
      click: (ev) => {
        if (ev.target === root) onClose();
      },
    },
  }, [modal]);

  return { root, destroy: () => root.remove() };
}
