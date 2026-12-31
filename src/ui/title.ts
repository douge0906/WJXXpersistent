// 万劫问仙 · 标题界面
import { button, el } from './dom';
import type { GameState } from '../core/types';
import { realmName } from '../core/constants';

export const BUILD_LABEL = '构建 v0.29 · 万劫问仙 P28 · 半立体 3D · 真美术接入';

export interface TitleHandlers {
  save: GameState | null;
  onNew(): void;
  onContinue(): void;
  onSettings(): void;
  onLogs(): void;
  onAssets(): void;
}

export function createTitleScreen(handlers: TitleHandlers): HTMLDivElement {
  const saveLine = handlers.save
    ? `${handlers.save.character.name} · ${realmName(handlers.save.character.realmIndex)} · 已探地标 ${handlers.save.discoveredPoiIds.length} 处`
    : '尚无存档';

  const actions = el('div', { className: 'title-actions' }, [
    button('踏入仙途', 'btn btn-primary', () => handlers.onNew(), { id: 'btn-new-game' }),
    button('继续前尘', 'btn', () => handlers.onContinue(), { id: 'btn-continue', disabled: !handlers.save }),
    button('天机设置', 'btn btn-ghost', () => handlers.onSettings(), { id: 'btn-title-settings' }),
    button('AI 日志', 'btn btn-ghost', () => handlers.onLogs(), { id: 'btn-title-logs' }),
    button('美术工坊', 'btn btn-ghost', () => handlers.onAssets(), { id: 'btn-title-assets' }),
  ]);

  return el('div', { className: 'screen title-screen' }, [
    el('div', { className: 'title-card' }, [
      el('div', { className: 'title-main', text: '万劫问仙' }),
      el('div', { className: 'title-sub', text: '半立体开放世界 · AI 实时生成 · 修仙沙盒' }),
      el('div', { className: 'title-desc', text: '天地无有定稿，所遇之人、所见之事、所结之因果，皆于此刻生于大模型。' }),
      actions,
      el('div', { className: 'title-footer' }, [
        el('div', { text: `前尘：${saveLine}` }),
        el('div', { text: BUILD_LABEL }),
      ]),
    ]),
  ]);
}
