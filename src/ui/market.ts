// 万劫问仙 · 坊市弹窗（购买 / 出售）
// 只负责表现与点击；价格、扣除灵石、装备法宝等判定全部走 core/market 的确定性规则函数。
import {
  MARKET_CATEGORY_LABEL,
  MARKET_GOODS,
  buyGood,
  sellItem,
  sellableItems,
  type MarketGood,
} from '../core/market';
import type { GameState } from '../core/types';
import { button, el } from './dom';

export interface MarketModalOptions {
  state: GameState;
  /** 每次交易后回调（存档、刷新 HUD、提示），参数为本次提示文本 */
  onChange(message: string): void;
  onClose(): void;
}

export interface MarketModalHandle {
  root: HTMLDivElement;
  destroy(): void;
}

type MarketTab = 'buy' | 'sell';

const TABS: Array<{ id: MarketTab; label: string }> = [
  { id: 'buy', label: '购买' },
  { id: 'sell', label: '出售' },
];

export function createMarketModal(opts: MarketModalOptions): MarketModalHandle {
  const { state } = opts;
  let activeTab: MarketTab = 'buy';
  let message = '';

  const stonesEl = el('div', {
    className: 'market-stones',
    attrs: { id: 'market-stones' },
  });
  const tabsEl = el('div', { className: 'market-tabs', attrs: { id: 'market-tabs' } });
  const bodyEl = el('div', { className: 'market-body', attrs: { id: 'market-body' } });
  const messageEl = el('div', {
    className: 'market-message',
    attrs: { id: 'market-message' },
  });

  const root = el('div', { className: 'modal-backdrop' }, [
    el('div', { className: 'modal market-modal', attrs: { id: 'market-modal' } }, [
      el('div', { className: 'modal-title', text: '坊市' }),
      el('div', {
        className: 'modal-subtitle',
        text: '灵材丹药符箓法宝俱全；此处物价公道，童叟无欺。',
      }),
      stonesEl,
      tabsEl,
      bodyEl,
      messageEl,
      el('div', { className: 'modal-actions' }, [
        button('离开坊市', 'btn btn-small btn-ghost', () => opts.onClose(), {
          id: 'btn-market-close',
        }),
      ]),
    ]),
  ]);

  const report = (text: string): void => {
    message = text;
    opts.onChange(text);
    render();
  };

  function renderTabs(): void {
    while (tabsEl.firstChild) tabsEl.removeChild(tabsEl.firstChild);
    for (const tab of TABS) {
      tabsEl.appendChild(
        button(
          tab.label,
          `btn btn-small ${activeTab === tab.id ? 'btn-primary' : 'btn-ghost'}`,
          () => {
            activeTab = tab.id;
            message = '';
            render();
          },
          { id: `market-tab-${tab.id}` },
        ),
      );
    }
  }

  function renderGood(good: MarketGood): HTMLDivElement {
    const affordable = state.character.spiritStones >= good.price;
    const card = el(
      'div',
      {
        className: `market-card${affordable ? '' : ' unaffordable'}`,
        attrs: { 'data-good': good.id, 'data-category': good.category },
      },
      [
        el('div', { className: 'market-card-head' }, [
          el('img', {
            className: 'market-card-icon',
            attrs: { src: `/assets/gen/${good.icon}.png`, alt: good.name },
          }),
          el('div', { className: 'market-card-text' }, [
            el('div', { className: 'market-card-name', text: good.name }),
            el('div', {
              className: 'market-card-cat',
              text: `${MARKET_CATEGORY_LABEL[good.category]}${good.category === 'pill' ? ' · 中品' : ''}`,
            }),
          ]),
        ]),
        el('div', { className: 'market-card-desc', text: good.desc }),
        el('div', { className: 'market-card-foot' }, [
          el('span', { className: 'market-card-price', text: `${good.price} 灵石` }),
          button('购买', 'btn btn-small btn-primary', () => {
            const res = buyGood(state, good.id);
            report(res.msg);
          }, { id: `btn-market-buy-${good.id}`, disabled: !affordable }),
        ]),
      ],
    );
    return card;
  }

  function renderBuy(): void {
    for (const good of MARKET_GOODS) {
      bodyEl.appendChild(renderGood(good));
    }
  }

  function renderSell(): void {
    const items = sellableItems(state);
    if (items.length === 0) {
      bodyEl.appendChild(
        el('div', {
          className: 'market-empty',
          attrs: { id: 'market-empty' },
          text: '行囊空空，无物可售。',
        }),
      );
      return;
    }
    for (const item of items) {
      bodyEl.appendChild(
        el(
          'div',
          {
            className: 'market-card',
            attrs: { 'data-sell': item.key, 'data-category': item.category },
          },
          [
            el('div', { className: 'market-card-text' }, [
              el('div', { className: 'market-card-name', text: item.name }),
              el('div', {
                className: 'market-card-cat',
                text: `${MARKET_CATEGORY_LABEL[item.category]} · 持有 ${item.count}`,
              }),
            ]),
            el('div', {
              className: 'market-card-desc',
              text: `回收价 ${item.unitPrice} 灵石 / 件`,
            }),
            el('div', { className: 'market-card-foot' }, [
              el('span', {
                className: 'market-card-price',
                text: `共可得 ${item.unitPrice} 灵石`,
              }),
              button('出售 1 件', 'btn btn-small', () => {
                const res = sellItem(state, item.key, 1);
                report(res.msg);
              }, { id: `btn-market-sell-${item.key}` }),
            ]),
          ],
        ),
      );
    }
  }

  function render(): void {
    stonesEl.textContent = `灵石：${state.character.spiritStones}`;
    renderTabs();
    while (bodyEl.firstChild) bodyEl.removeChild(bodyEl.firstChild);
    bodyEl.className = `market-body ${activeTab}`;
    if (activeTab === 'buy') renderBuy();
    else renderSell();
    messageEl.textContent = message;
    messageEl.className = `market-message${message ? ' has-message' : ''}`;
  }

  render();

  return {
    root,
    destroy: () => root.remove(),
  };
}
