// 万劫问仙 · 传送阵弹窗（已激活传送阵之间以灵石往来）
// 只负责表现与点击；能否传送、路费与扣费全部走 core/teleport 的确定性规则函数。
import type { GameState } from '../core/types';
import {
  TELEPORT_BASE_COST,
  teleportCheck,
  teleportNodes,
  teleportTo,
  type TeleportNode,
} from '../core/teleport';
import type { World } from '../world/world';
import { button, clear, el } from './dom';

export interface TeleportModalOptions {
  world: World;
  state: GameState;
  /** 当前所立传送阵的地标 id */
  fromPoiId: string;
  /** 传送成功后回调（移动镜头、存档、提示与关闭弹窗由上层处理） */
  onTeleport(target: { id: string; name: string; x: number; y: number }, message: string): void;
  onClose(): void;
}

export interface TeleportModalHandle {
  root: HTMLDivElement;
  destroy(): void;
}

export function createTeleportModal(opts: TeleportModalOptions): TeleportModalHandle {
  const { world, state, fromPoiId } = opts;

  const stonesEl = el('div', { className: 'teleport-stones', attrs: { id: 'teleport-stones' } });
  const listEl = el('div', { className: 'teleport-list', attrs: { id: 'teleport-list' } });
  const messageEl = el('div', { className: 'teleport-message', attrs: { id: 'teleport-message' } });

  const showMessage = (text: string): void => {
    messageEl.textContent = text;
    messageEl.classList.toggle('has-message', Boolean(text));
  };

  const renderNode = (node: TeleportNode): HTMLElement => {
    const check = teleportCheck(state, world, fromPoiId, node.id);
    const status = node.isCurrent ? '当前所在' : node.activated ? '已激活' : '尚未激活';
    const costText = node.isCurrent ? '无须路费' : `路费 ${node.cost} 灵石`;
    const hint = node.isCurrent ? '你正立于阵心。' : check.msg;
    const label = node.isCurrent ? '当前阵位' : '传送至此';
    const btnClass = `btn btn-small${check.ok ? ' btn-primary' : ''}`;
    return el('div', {
      className: `teleport-node${node.isCurrent ? ' current' : ''}${node.activated ? ' activated' : ''}`,
      attrs: { 'data-poi': node.id },
    }, [
      el('img', {
        className: 'teleport-node-icon',
        attrs: { src: '/assets/gen/rune_array.png', alt: '传送阵' },
      }),
      el('div', { className: 'teleport-node-text' }, [
        el('div', { className: 'teleport-node-name', text: node.name }),
        el('div', {
          className: 'teleport-node-status',
          text: `${status} · 相距 ${Math.round(node.distance)} 格 · ${costText}`,
        }),
        el('div', { className: 'teleport-node-hint', text: hint }),
      ]),
      button(label, btnClass, () => {
        const res = teleportTo(state, world, fromPoiId, node.id);
        if (!res.ok) {
          showMessage(res.msg);
          return;
        }
        showMessage(res.msg);
        opts.onTeleport(
          { id: node.id, name: node.name, x: node.x, y: node.y },
          res.msg,
        );
      }, { id: `btn-teleport-${node.id}`, disabled: !check.ok }),
    ]);
  };

  const render = (): void => {
    stonesEl.textContent = `灵石：${state.character.spiritStones}`;
    clear(listEl);
    const nodes = teleportNodes(world, state, fromPoiId);
    if (nodes.length <= 1) {
      listEl.appendChild(
        el('div', {
          className: 'teleport-empty',
          text: '此界尚未寻得其它传送阵，先四处探访，亲身到访过的传送阵会自动激活。',
        }),
      );
    }
    for (const node of nodes) listEl.appendChild(renderNode(node));
  };

  const modal = el('div', { className: 'modal teleport-modal', attrs: { id: 'teleport-modal' } }, [
    el('div', { className: 'modal-title', text: '传送阵' }),
    el('div', {
      className: 'modal-subtitle',
      text: '星移万里，唯亲身到访过之阵彼此通达；启阵需耗灵石，阵远则费多。',
    }),
    stonesEl,
    listEl,
    messageEl,
    el('div', { className: 'modal-actions' }, [
      button('离开传送阵', 'btn btn-small btn-primary', () => opts.onClose(), { id: 'btn-teleport-close' }),
    ]),
  ]);

  const root = el('div', { className: 'modal-backdrop' }, [modal]);
  render();
  messageEl.textContent = `基础路费 ${TELEPORT_BASE_COST} 灵石起，距阵愈远费愈多。`;
  return { root, destroy: () => root.remove() };
}
