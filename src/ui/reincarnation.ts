// 万劫问仙 · 轮回传承弹窗与坐化结算弹窗
import {
  LEGACY_TALENTS,
  REINCARNATION_SHOP,
  buyShopItem,
  canBuyShopItem,
  canUnlockTalent,
  hasTalent,
  pastLifeLabel,
  shopCost,
  shopLevel,
  unlockTalent,
} from '../core/reincarnation';
import { realmName } from '../core/constants';
import type { MetaState, PastLife } from '../core/types';
import { button, el } from './dom';

export interface ReincarnationHandlers {
  meta: MetaState;
  onChanged?(message: string): void;
  onClose(): void;
}

/** 轮回传承面板：传承点、前世记录、可解锁天赋 */
export function createReincarnationModal(handlers: ReincarnationHandlers): { root: HTMLDivElement; destroy(): void } {
  const { meta } = handlers;
  const modal = el('div', { className: 'modal reincarnation-modal', attrs: { id: 'reincarnation-modal' } });
  const root = el('div', {
    className: 'modal-backdrop',
    on: {
      click: (ev) => {
        if (ev.target === root) handlers.onClose();
      },
    },
  }, [modal]);

  const render = (): void => {
    while (modal.firstChild) modal.removeChild(modal.firstChild);
    modal.appendChild(el('div', { className: 'modal-title', text: '轮回传承' }));
    modal.appendChild(
      el('div', {
        className: 'modal-subtitle',
        text: '一世终了，余荫不散。传承点可解锁永久天赋，下一世开局自动生效。',
      }),
    );
    modal.appendChild(
      el('div', {
        className: 'reincarnation-points',
        attrs: { id: 'reincarnation-points' },
        text: `可用传承点：${meta.legacyPoints} · 累世所得：${meta.legacyTotal} · 转世次数：${meta.runs}`,
      }),
    );

    modal.appendChild(el('div', { className: 'section-title', text: '传承天赋' }));
    const talents = el('div', { className: 'talent-list', attrs: { id: 'talent-list' } });
    for (const t of LEGACY_TALENTS) {
      const owned = hasTalent(meta, t.id);
      const can = canUnlockTalent(meta, t.id);
      const btn = button(
        owned ? '已领悟' : `领悟（${t.cost} 点）`,
        `btn btn-small ${owned ? 'btn-ghost' : can ? 'btn-primary' : 'btn-ghost'}`,
        () => {
          const res = unlockTalent(meta, t.id);
          handlers.onChanged?.(res.msg);
          render();
        },
        { id: `btn-talent-${t.id}`, disabled: owned || !can, type: 'button' },
      );
      talents.appendChild(
        el('div', { className: `talent-item ${owned ? 'owned' : ''}`, attrs: { 'data-talent-id': t.id } }, [
          el('div', { className: 'talent-text' }, [
            el('div', { className: 'talent-name', text: `${t.name} · ${t.cost} 点` }),
            el('div', { className: 'talent-desc', text: t.desc }),
          ]),
          btn,
        ]),
      );
    }
    modal.appendChild(talents);

    modal.appendChild(el('div', { className: 'section-title', text: '轮回商铺（逐级永久生效）' }));
    const shopList = el('div', { className: 'talent-list', attrs: { id: 'shop-list' } });
    for (const item of REINCARNATION_SHOP) {
      const level = shopLevel(meta, item.id);
      const maxed = level >= item.maxLevel;
      const cost = shopCost(item, level);
      const can = canBuyShopItem(meta, item.id);
      const btn = button(
        maxed ? '已满级' : `购入（${cost} 点）`,
        `btn btn-small ${can ? 'btn-primary' : 'btn-ghost'}`,
        () => {
          const res = buyShopItem(meta, item.id);
          handlers.onChanged?.(res.msg);
          render();
        },
        { id: `btn-shop-${item.id}`, disabled: maxed || !can, type: 'button' },
      );
      shopList.appendChild(
        el('div', { className: `talent-item ${maxed ? 'owned' : ''}`, attrs: { 'data-shop-id': item.id } }, [
          el('div', { className: 'talent-text' }, [
            el('div', { className: 'talent-name', text: `${item.name} · ${level}/${item.maxLevel} 级` }),
            el('div', { className: 'talent-desc', text: item.desc }),
          ]),
          btn,
        ]),
      );
    }
    modal.appendChild(shopList);

    modal.appendChild(el('div', { className: 'section-title', text: '前世记录' }));
    const lives = el('div', { className: 'past-life-list', attrs: { id: 'past-life-list' } });
    if (meta.pastLives.length === 0) {
      lives.appendChild(el('div', { className: 'hint', text: '尚无前世，此生即是第一世。' }));
    } else {
      for (const life of meta.pastLives.slice().reverse()) {
        lives.appendChild(
          el('div', { className: 'past-life-item' }, [
            el('div', { text: pastLifeLabel(life) }),
            el('div', { className: 'hint', text: `终因：${life.cause}` }),
          ]),
        );
      }
    }
    modal.appendChild(lives);
    modal.appendChild(el('div', { className: 'modal-actions' }, [
      button('关闭', 'btn btn-small btn-primary', () => handlers.onClose(), { id: 'btn-reincarnation-close' }),
    ]));
  };

  render();
  return { root, destroy: () => root.remove() };
}

export interface DeathHandlers {
  life: PastLife;
  meta: MetaState;
  /** 转世：前往创角开始新一世 */
  onReincarnate(): void;
  /** 回到标题 */
  onTitle(): void;
}

/** 坐化 / 寿元耗尽弹窗 */
export function createDeathModal(handlers: DeathHandlers): { root: HTMLDivElement; destroy(): void } {
  const { life } = handlers;
  const modal = el('div', { className: 'modal death-modal', attrs: { id: 'death-modal' } }, [
    el('div', { className: 'modal-title', text: '一世终了' }),
    el('div', {
      className: 'modal-subtitle',
      text: `「${life.name}」于 ${life.age} 岁坐化，止步${realmName(life.realmIndex)}境。`,
    }),
    el('div', { className: 'death-cause', text: `终因：${life.cause}` }),
    el('div', {
      className: 'death-summary',
      attrs: { id: 'death-summary' },
      text: `此生探得地标 ${life.discoverCount} 处，结算传承点 +${life.legacy}（当前可用 ${handlers.meta.legacyPoints} 点）。`,
    }),
    el('div', {
      className: 'hint',
      text: '轮回不灭：已收录的图鉴与已领悟的传承天赋将随你进入下一世。',
    }),
    el('div', { className: 'modal-actions' }, [
      button('轮回转世', 'btn btn-small btn-primary', () => handlers.onReincarnate(), { id: 'btn-reincarnate' }),
      button('回到标题', 'btn btn-small btn-ghost', () => handlers.onTitle(), { id: 'btn-death-close' }),
    ]),
  ]);
  const root = el('div', { className: 'modal-backdrop' }, [modal]);
  return { root, destroy: () => root.remove() };
}
