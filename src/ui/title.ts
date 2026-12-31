// 万劫问仙 · 标题界面（多档存档 + 轮回传承 + 图鉴入口）
import { button, el } from './dom';
import { realmName } from '../core/constants';
import type { SaveSlotSummary } from '../core/save';
import type { MetaState } from '../core/types';
import { codexProgress } from '../core/codex';

export const BUILD_LABEL = '构建 v0.35 · 万劫问仙 P28 · 半立体 3D · 藏经阁功法';

export interface TitleHandlers {
  slots: SaveSlotSummary[];
  activeSlot: number;
  meta: MetaState;
  /** 新开一局；slot 省略时自动选空卷 */
  onNew(slot?: number): void;
  /** 续玩某卷；slot 省略时续最近一卷 */
  onContinue(slot?: number): void;
  onDelete(slot: number): void;
  onSettings(): void;
  onLogs(): void;
  onAssets(): void;
  onReincarnation(): void;
  onCodex(): void;
}

function formatPlayTime(ms: number): string {
  const min = Math.floor(ms / 60000);
  if (min < 60) return `${min} 分钟`;
  return `${Math.floor(min / 60)} 小时 ${min % 60} 分`;
}

function formatTime(ts: number): string {
  if (!ts) return '';
  const d = new Date(ts);
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function createTitleScreen(handlers: TitleHandlers): HTMLDivElement {
  const hasAnySave = handlers.slots.some((s) => s.exists);
  const meta = handlers.meta;
  const progress = codexProgress(meta);

  // ---------- 多档存档卷 ----------
  const slotList = el('div', { className: 'title-slots', attrs: { id: 'title-slots' } });
  for (const slot of handlers.slots) {
    const card = el('div', {
      className: `title-slot ${slot.exists ? 'exists' : 'empty'} ${slot.slot === handlers.activeSlot ? 'active' : ''}`,
      attrs: { 'data-slot': slot.slot },
    });
    card.appendChild(
      el('div', { className: 'title-slot-head' }, [
        el('span', { className: 'title-slot-no', text: `存档 ${slot.slot}` }),
        slot.exists
          ? el('span', { className: 'title-slot-time', text: formatTime(slot.updatedAt) })
          : el('span', { className: 'title-slot-time', text: '空卷' }),
      ]),
    );
    card.appendChild(
      el('div', {
        className: 'title-slot-body',
        text: slot.exists
          ? `${slot.name} · ${slot.realm} · 地标 ${slot.discovered} 处 · ${formatPlayTime(slot.playTimeMs)}`
          : '尚无前尘，可在此卷踏入仙途。',
      }),
    );
    card.appendChild(
      el('div', { className: 'title-slot-actions' }, [
        button('续此卷', 'btn btn-small', () => handlers.onContinue(slot.slot), {
          id: `btn-slot-${slot.slot}-continue`,
          type: 'button',
          disabled: !slot.exists,
        }),
        button(slot.exists ? '重开此卷' : '踏入此卷', 'btn btn-small btn-ghost', () => handlers.onNew(slot.slot), {
          id: `btn-slot-${slot.slot}-new`,
          type: 'button',
        }),
        button('抹去', 'btn btn-small btn-danger', () => handlers.onDelete(slot.slot), {
          id: `btn-slot-${slot.slot}-delete`,
          type: 'button',
          disabled: !slot.exists,
        }),
      ]),
    );
    slotList.appendChild(card);
  }

  const actions = el('div', { className: 'title-actions' }, [
    button('踏入仙途', 'btn btn-primary', () => handlers.onNew(), { id: 'btn-new-game', type: 'button' }),
    button('继续前尘', 'btn', () => handlers.onContinue(), {
      id: 'btn-continue',
      type: 'button',
      disabled: !hasAnySave,
    }),
    button(`轮回传承（${meta.legacyPoints} 点）`, 'btn', () => handlers.onReincarnation(), {
      id: 'btn-title-reincarnation',
      type: 'button',
    }),
    button(`仙途图鉴（${progress.found}/${progress.total}）`, 'btn', () => handlers.onCodex(), {
      id: 'btn-title-codex',
      type: 'button',
    }),
    button('天机设置', 'btn btn-ghost', () => handlers.onSettings(), { id: 'btn-title-settings', type: 'button' }),
    button('AI 日志', 'btn btn-ghost', () => handlers.onLogs(), { id: 'btn-title-logs', type: 'button' }),
    button('美术工坊', 'btn btn-ghost', () => handlers.onAssets(), { id: 'btn-title-assets', type: 'button' }),
  ]);

  const activeSlot = handlers.slots.find((s) => s.slot === handlers.activeSlot);
  const saveLine = activeSlot && activeSlot.exists
    ? `${activeSlot.name} · ${realmName(activeSlot.realmIndex)} · 已探地标 ${activeSlot.discovered} 处`
    : '尚无存档';
  const hasTalentLine = meta.talents.length > 0
    ? `已悟天赋 ${meta.talents.length} 项 · 前世 ${meta.pastLives.length} 世`
    : `前世 ${meta.pastLives.length} 世 · 尚无传承天赋`;

  return el('div', { className: 'screen title-screen' }, [
    el('div', { className: 'title-card' }, [
      el('div', { className: 'title-main', text: '万劫问仙' }),
      el('div', { className: 'title-sub', text: '半立体开放世界 · AI 实时生成 · 修仙沙盒' }),
      el('div', { className: 'title-desc', text: '天地无有定稿，所遇之人、所见之事、所结之因果，皆于此刻生于大模型。' }),
      el('div', { className: 'section-title', text: '三卷前尘' }),
      slotList,
      actions,
      el('div', { className: 'title-footer' }, [
        el('div', { text: `前尘：${saveLine}` }),
        el('div', { text: `${hasTalentLine} · 传承点 ${meta.legacyPoints}` }),
        el('div', { text: BUILD_LABEL }),
      ]),
    ]),
  ]);
}
