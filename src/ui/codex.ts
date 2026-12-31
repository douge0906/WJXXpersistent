// 万劫问仙 · 仙途图鉴弹窗（跨轮回累计发现）
import {
  CODEX_CATEGORIES,
  CODEX_ENTRIES,
  codexProgress,
  isCodexKnown,
  type CodexCategoryId,
} from '../core/codex';
import type { MetaState } from '../core/types';
import { button, el } from './dom';

export interface CodexHandlers {
  meta: MetaState;
  onClose(): void;
}

export function createCodexModal(handlers: CodexHandlers): { root: HTMLDivElement; destroy(): void } {
  const { meta } = handlers;
  let activeTab: CodexCategoryId = CODEX_CATEGORIES[0].id;

  const progress = codexProgress(meta);
  const progressEl = el('div', {
    className: 'codex-progress',
    attrs: { id: 'codex-progress' },
    text: `已收录 ${progress.found} / ${progress.total}`,
  });
  const tabRow = el('div', { className: 'codex-tabs', attrs: { id: 'codex-tabs' } });
  const listEl = el('div', { className: 'codex-grid', attrs: { id: 'codex-grid' } });

  function renderTabs(): void {
    while (tabRow.firstChild) tabRow.removeChild(tabRow.firstChild);
    for (const cat of CODEX_CATEGORIES) {
      const p = progress.byCategory[cat.id];
      const btn = button(
        `${cat.name} ${p.found}/${p.total}`,
        `btn btn-small ${activeTab === cat.id ? 'btn-primary' : 'btn-ghost'}`,
        () => {
          activeTab = cat.id;
          renderTabs();
          renderList();
        },
        { id: `codex-tab-${cat.id}`, type: 'button' },
      );
      tabRow.appendChild(btn);
    }
  }

  function renderList(): void {
    while (listEl.firstChild) listEl.removeChild(listEl.firstChild);
    const entries = CODEX_ENTRIES.filter((e) => e.category === activeTab);
    for (const entry of entries) {
      const known = isCodexKnown(meta, entry.id);
      listEl.appendChild(
        el('div', {
          className: `codex-entry ${known ? 'known' : 'unknown'}`,
          attrs: { 'data-entry-id': entry.id },
        }, [
          el('div', { className: 'codex-entry-name', text: known ? entry.name : '？？？' }),
          el('div', { className: 'codex-entry-desc', text: known ? entry.desc : '尚未收录，待你亲历。' }),
        ]),
      );
    }
  }

  renderTabs();
  renderList();

  const modal = el('div', { className: 'modal codex-modal', attrs: { id: 'codex-modal' } }, [
    el('div', { className: 'modal-title', text: '仙途图鉴' }),
    el('div', {
      className: 'modal-subtitle',
      text: '轮回不灭，所见所识皆录入图鉴，跨前世累计。',
    }),
    progressEl,
    tabRow,
    listEl,
    el('div', { className: 'modal-actions' }, [
      button('关闭', 'btn btn-small btn-primary', () => handlers.onClose(), { id: 'btn-codex-close' }),
    ]),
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
