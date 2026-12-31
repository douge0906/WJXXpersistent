// 万劫问仙 · 洞府面板：品阶晋升、灵田播种与收获（规则见 core/cave）
import { button, el, clear } from './dom';
import type { GameState } from '../core/types';
import {
  ensureCave, caveDef, caveNextCostText, cavePlant, caveHarvest, caveMatureIn,
  upgradeCave, CAVE_CROPS, CAVE_LEVELS, type CaveResult,
} from '../core/cave';
import { inventoryLabel } from '../core/arts';

export interface CaveModalOptions {
  state: GameState;
  onChange(msg: string): void;
  onClose(): void;
}

export interface CaveModalHandle {
  root: HTMLDivElement;
  destroy(): void;
}

const PLOT_NAMES = ['一畦', '二畦', '三畦', '四畦'];

export function createCaveModal(opts: CaveModalOptions): CaveModalHandle {
  const { state } = opts;
  ensureCave(state);
  const messageEl = el('div', { className: 'cave-message modal-message', attrs: { id: 'cave-message' } });
  const bodyEl = el('div', { className: 'cave-body', attrs: { id: 'cave-body' } });

  function showMessage(text: string): void {
    messageEl.textContent = text;
  }

  function act(res: CaveResult): void {
    showMessage(res.msg);
    if (res.ok) opts.onChange(res.msg);
    render();
  }

  function render(): void {
    const cave = ensureCave(state);
    const def = caveDef(state);
    clear(bodyEl);
    const head = el('div', { className: 'cave-head' }, [
      el('span', { text: `「${def.name}」` }),
      el('span', { text: `灵石：${state.character.spiritStones}` }),
      el('span', { text: `聚灵阵修为 ×${def.arrayMult}` }),
      el('span', { text: `丹房品质 +${def.alchemyBonus}%` }),
    ]);
    bodyEl.appendChild(head);
    cave.plots.forEach((plot, idx) => {
      const card = el('div', { className: 'cave-plot' });
      card.appendChild(el('div', { className: 'cave-plot-name', text: `灵田${PLOT_NAMES[idx] ?? idx + 1}` }));
      if (!plot.crop) {
        const row = el('div', { className: 'cave-row' });
        for (const crop of CAVE_CROPS) {
          row.appendChild(button(`播${inventoryLabel(crop)}×1`, 'btn btn-small', () => act(cavePlant(state, idx, crop)), { id: `btn-cave-plant-${idx}-${crop}` }));
        }
        card.appendChild(row);
        card.appendChild(el('div', { className: 'cave-plot-hint', text: '行囊灵草播种，成熟后收获入囊。' }));
      } else {
        const remain = caveMatureIn(state, plot);
        card.appendChild(el('div', {
          className: 'cave-plot-crop',
          text: remain > 0 ? `${inventoryLabel(plot.crop)} 生长中（约 ${Math.ceil(remain / 1000)} 秒）` : `${inventoryLabel(plot.crop)} 已成熟，可采摘！`,
        }));
        card.appendChild(button('采摘收获', 'btn btn-small btn-primary', () => act(caveHarvest(state, idx)), { id: `btn-cave-harvest-${idx}` }));
      }
      bodyEl.appendChild(card);
    });
    const upCard = el('div', { className: 'cave-upgrade' });
    if (cave.level < CAVE_LEVELS.length - 1) {
      const next = CAVE_LEVELS[cave.level + 1];
      upCard.appendChild(el('div', { className: 'cave-upgrade-name', text: `晋升「${next.name}」：${caveNextCostText(state)}` }));
      upCard.appendChild(el('div', { className: 'cave-upgrade-desc', text: `${next.desc}灵田 ${next.plots} 畦 · 聚灵阵 ×${next.arrayMult} · 丹房 +${next.alchemyBonus}%` }));
      upCard.appendChild(button('晋升洞府', 'btn btn-small btn-primary', () => act(upgradeCave(state)), { id: 'btn-cave-upgrade' }));
    } else {
      upCard.appendChild(el('div', { className: 'cave-upgrade-name', text: '已臻紫府仙宫极境' }));
    }
    bodyEl.appendChild(upCard);
  }

  render();
  showMessage('安家立业，灵田在畦。晋升品阶可开垦更多灵田。');

  const root = el('div', { className: 'modal-backdrop' }, [
    el('div', { className: 'modal cave-modal', attrs: { id: 'cave-modal' } }, [
      el('div', { className: 'modal-title', text: '洞府' }),
      el('div', { className: 'modal-subtitle', text: '安家于山水之间，播种灵草、聚灵修行、开炉炼丹' }),
      bodyEl,
      messageEl,
      el('div', { className: 'modal-actions' }, [
        button('离开洞府', 'btn', () => opts.onClose(), { id: 'btn-cave-close' }),
      ]),
    ]),
  ]);
  return { root, destroy: () => root.remove() };
}
