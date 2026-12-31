// 万劫问仙 · AI 内容弹窗（加载 / 错误 / 遭遇 / 地标 / 结果 / 对话）
// 无兜底：加载失败只展示错误原因、重试与设置入口，不填充任何预写剧情。
import type { AiError } from '../ai/types';
import type { EncounterChoice, NpcDef } from '../ai/schemas';
import { button, el } from './dom';

/** 按 NPC 身份关键词挑选立绘（掌门/长老/宗主→宗门长老；掌柜/商人/坊→行商；其余→主角青年立绘） */
function npcPortraitFor(npc: NpcDef): string {
  const text = `${npc.title}${npc.name}${npc.personality}`;
  if (/掌门|长老|宗主|宗主|护法|传功/.test(text)) return 'portrait_sect_master';
  if (/商人|掌柜|坊|商队|摊|贩/.test(text)) return 'portrait_merchant';
  return 'portrait_hero';
}

function backdrop(id: string, children: HTMLElement[]): HTMLDivElement {
  return el('div', { className: 'modal-backdrop' }, [el('div', { className: 'modal', attrs: { id } }, children)]);
}

/** 天机推演中 */
export function buildLoadingModal(text: string): HTMLDivElement {
  return backdrop('ai-loading-modal', [
    el('div', { className: 'modal-title', text: '天机推演' }),
    el('div', { className: 'loading-text', text, attrs: { id: 'ai-loading-text' } }),
    el('div', { className: 'hint', text: '正在请大模型推演此刻的世界……' }),
  ]);
}

export interface ErrorModalHandlers {
  onRetry(): void;
  onSettings(): void;
  onClose(): void;
}

/** AI 失败（无兜底） */
export function buildErrorModal(err: AiError, handlers: ErrorModalHandlers): HTMLDivElement {
  return backdrop('ai-error-modal', [
    el('div', { className: 'modal-title', text: '天机受阻' }),
    el('div', { className: 'error-box', attrs: { id: 'ai-error-box' } }, [
      el('div', { className: 'error-code', text: err.code }),
      el('div', { text: err.message }),
    ]),
    el('div', {
      className: 'hint',
      text: '本游戏不设预写剧情兜底：请检查天机设置中的接口、模型与密钥后重试。',
    }),
    el('div', { className: 'modal-actions' }, [
      button('重试', 'btn btn-small btn-primary', () => handlers.onRetry(), { id: 'btn-ai-retry' }),
      button('天机设置', 'btn btn-small', () => handlers.onSettings(), { id: 'btn-ai-settings' }),
      button('关闭', 'btn btn-small btn-ghost', () => handlers.onClose(), { id: 'btn-ai-close' }),
    ]),
  ]);
}

export interface EncounterModalOptions {
  title: string;
  text: string;
  choices: EncounterChoice[];
  onChoose(choice: EncounterChoice): void;
}

export function buildEncounterModal(opts: EncounterModalOptions): HTMLDivElement {
  const list = el('div', { className: 'choice-list' });
  opts.choices.forEach((c, i) => {
    list.appendChild(
      button(
        '',
        'choice-btn',
        () => opts.onChoose(c),
        { id: `choice-${c.id}`, 'data-choice-id': c.id },
      ),
    );
    const btn = list.lastElementChild as HTMLButtonElement;
    btn.appendChild(el('span', { className: 'choice-label', text: `${i + 1}. ${c.label}` }));
    if (c.hint) btn.appendChild(el('span', { className: 'choice-hint', text: c.hint }));
  });
  return backdrop('encounter-modal', [
    el('div', { className: 'modal-title', text: opts.title, attrs: { id: 'encounter-title' } }),
    el('div', { className: 'modal-text', text: opts.text, attrs: { id: 'encounter-text' } }),
    list,
  ]);
}

export interface StoryAction {
  label: string;
  id?: string;
  className?: string;
  onClick(): void;
}

export interface StoryModalOptions {
  id?: string;
  title: string;
  text: string;
  rumor?: string;
  actions: StoryAction[];
}

export function buildStoryModal(opts: StoryModalOptions): HTMLDivElement {
  const actions = el('div', { className: 'modal-actions' });
  for (const a of opts.actions) {
    actions.appendChild(button(a.label, a.className ?? 'btn btn-small', () => a.onClick(), { id: a.id }));
  }
  const kids: HTMLElement[] = [
    el('div', { className: 'modal-title', text: opts.title }),
    el('div', { className: 'modal-text', text: opts.text }),
  ];
  if (opts.rumor) kids.push(el('div', { className: 'hint', text: `传闻：${opts.rumor}` }));
  kids.push(actions);
  return backdrop(opts.id ?? 'story-modal', kids);
}

export interface OutcomeModalOptions {
  title?: string;
  text: string;
  effects: string[];
  onClose(): void;
}

export function buildOutcomeModal(opts: OutcomeModalOptions): HTMLDivElement {
  const effectTags = el('div', { className: 'effects-list', attrs: { id: 'outcome-effects' } });
  if (opts.effects.length === 0) {
    effectTags.appendChild(el('span', { className: 'effect-tag', text: '无即时变化' }));
  } else {
    for (const line of opts.effects) {
      const neg = line.includes('-');
      effectTags.appendChild(el('span', { className: `effect-tag${neg ? ' neg' : ''}`, text: line }));
    }
  }
  return backdrop('outcome-modal', [
    el('div', { className: 'modal-title', text: opts.title ?? '因果已定' }),
    el('div', { className: 'modal-text', text: opts.text, attrs: { id: 'outcome-text' } }),
    effectTags,
    el('div', { className: 'modal-actions' }, [
      button('继续前行', 'btn btn-small btn-primary', () => opts.onClose(), { id: 'btn-outcome-close' }),
    ]),
  ]);
}

export interface DialogueModalOptions {
  npc: NpcDef;
  onSend(text: string): Promise<{ reply: string; memory?: string } | null>;
  onClose(): void;
}

export interface DialogueModalHandle {
  root: HTMLDivElement;
  setBusy(busy: boolean): void;
  showError(message: string | null): void;
}

export function buildDialogueModal(opts: DialogueModalOptions): DialogueModalHandle {
  const history = el('div', { className: 'dialogue-history', attrs: { id: 'dialogue-history' } });
  const errorBox = el('div', { className: 'error-box', attrs: { id: 'dialogue-error' } });
  errorBox.style.display = 'none';
  const input = el('input', {
    className: 'input',
    attrs: { type: 'text', id: 'dialogue-input', maxlength: 120, placeholder: `对 ${opts.npc.name} 说些什么……` },
  });
  const sendBtn = button('交谈', 'btn btn-small btn-primary', () => void submit(), { id: 'btn-dialogue-send' });
  const closeBtn = button('结束交谈', 'btn btn-small btn-ghost', () => opts.onClose(), { id: 'btn-dialogue-close' });

  let busy = false;
  const append = (speaker: 'npc' | 'player', text: string): void => {
    history.appendChild(
      el('div', {
        className: `dialogue-line ${speaker}`,
        text: `${speaker === 'npc' ? opts.npc.name : '你'}：${text}`,
      }),
    );
    history.scrollTop = history.scrollHeight;
  };
  append('npc', opts.npc.greeting);

  const setBusy = (v: boolean): void => {
    busy = v;
    sendBtn.disabled = v;
    input.disabled = v;
    sendBtn.textContent = v ? '推演…' : '交谈';
  };

  async function submit(): Promise<void> {
    if (busy) return;
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    errorBox.style.display = 'none';
    append('player', text);
    setBusy(true);
    try {
      const res = await opts.onSend(text);
      if (res) append('npc', res.reply);
      else setBusy(false);
    } catch (err) {
      showError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      void submit();
    }
  });

  function showError(message: string | null): void {
    if (!message) {
      errorBox.style.display = 'none';
      errorBox.textContent = '';
      return;
    }
    errorBox.style.display = '';
    errorBox.textContent = message;
  }

  const npcPortrait = npcPortraitFor(opts.npc);
  const root = backdrop('dialogue-modal', [
    el('div', { className: 'dialogue-portrait' }, [
      Object.assign(document.createElement('img'), { src: `/assets/gen/${npcPortrait}.png`, alt: opts.npc.name }),
    ]),
    el('div', { className: 'modal-title', text: `${opts.npc.name} · ${opts.npc.title}` }),
    el('div', { className: 'modal-subtitle', text: opts.npc.personality }),
    history,
    el('div', { className: 'field-row dialogue-input-row' }, [
      el('div', { className: 'field-control' }, [input]),
      sendBtn,
    ]),
    errorBox,
    el('div', { className: 'modal-actions' }, [closeBtn]),
  ]);

  return { root, setBusy, showError };
}
