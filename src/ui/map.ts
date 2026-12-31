// 万劫问仙 · 世界地图弹窗（全图地形、地标、玩家位置与图例）
import type { GameState } from '../core/types';
import { BIOME_DEFS, BIOME_ORDER, POI_DEFS, biomeAt, type World } from '../world/world';
import { button, el } from './dom';

const MAP_SIZE = 560;

function hexCss(n: number): string {
  return `#${n.toString(16).padStart(6, '0')}`;
}

export function createMapModal(
  world: World,
  state: GameState,
  onClose: () => void,
): { root: HTMLDivElement; destroy(): void } {
  const canvas = el('canvas', {
    className: 'map-canvas',
    attrs: { id: 'map-canvas', width: MAP_SIZE, height: MAP_SIZE },
  });
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const scale = MAP_SIZE / world.width;
    for (let y = 0; y < world.height; y++) {
      for (let x = 0; x < world.width; x++) {
        const b = biomeAt(world, x, y);
        ctx.fillStyle = hexCss(BIOME_DEFS[b].color);
        ctx.fillRect(Math.floor(x * scale), Math.floor(y * scale), Math.ceil(scale) + 0.5, Math.ceil(scale) + 0.5);
      }
    }
    // 地标
    for (const poi of world.pois) {
      const discovered = state.discoveredPoiIds.includes(poi.id);
      const visited = state.visitedPoiIds.includes(poi.id);
      const px = (poi.x + 0.5) * scale;
      const py = (poi.y + 0.5) * scale;
      ctx.beginPath();
      ctx.arc(px, py, discovered ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fillStyle = discovered ? hexCss(POI_DEFS[poi.kind].color) : 'rgba(210, 205, 195, 0.6)';
      ctx.fill();
      ctx.strokeStyle = visited ? '#f5d27a' : discovered ? '#f2e8d0' : 'rgba(30,30,30,0.6)';
      ctx.lineWidth = visited ? 2 : 1;
      ctx.stroke();
      // 传送阵：外圈光环表示是否已激活（亲身到访过即可互通）
      if (poi.kind === 'teleport') {
        ctx.beginPath();
        ctx.arc(px, py, visited ? 9 : 6.5, 0, Math.PI * 2);
        ctx.strokeStyle = visited ? '#8fe0ff' : 'rgba(143, 224, 255, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      if (discovered) {
        ctx.font = '11px "Microsoft YaHei", sans-serif';
        ctx.fillStyle = '#120e0a';
        ctx.fillText(poi.name, px + 7, py + 4);
        ctx.fillStyle = '#f7e9cc';
        ctx.fillText(poi.name, px + 6, py + 3);
      }
    }
    // 玩家
    const px = (state.position.x / world.width) * MAP_SIZE;
    const py = (state.position.y / world.height) * MAP_SIZE;
    ctx.beginPath();
    ctx.arc(px, py, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#1a1208';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  const biomeLegend = el('div', { className: 'map-legend' });
  for (const b of BIOME_ORDER) {
    biomeLegend.appendChild(
      el('span', { className: 'legend-item' }, [
        el('span', { className: 'legend-dot', style: { background: hexCss(BIOME_DEFS[b].color) } }),
        el('span', { text: BIOME_DEFS[b].name }),
      ]),
    );
  }
  const poiLegend = el('div', { className: 'map-legend' });
  for (const kind of Object.keys(POI_DEFS) as Array<keyof typeof POI_DEFS>) {
    poiLegend.appendChild(
      el('span', { className: 'legend-item' }, [
        el('span', { className: 'legend-dot', style: { background: hexCss(POI_DEFS[kind].color) } }),
        el('span', {
          text:
            POI_DEFS[kind].label +
            (POI_DEFS[kind].hostile ? '（险）' : '') +
            (kind === 'teleport' ? '（到访激活）' : ''),
        }),
      ]),
    );
  }

  const modal = el('div', { className: 'modal map-modal', attrs: { id: 'map-modal' } }, [
    el('div', { className: 'modal-title', text: '山河全图' }),
    el('div', {
      className: 'modal-subtitle',
      text: `种子 ${world.seed} · 尺寸 ${world.width}×${world.height} · 已发现地标 ${state.discoveredPoiIds.length}/${world.pois.length}`,
    }),
    canvas,
    biomeLegend,
    poiLegend,
    el('div', { className: 'modal-actions' }, [
      button('关闭地图', 'btn btn-small btn-primary', () => onClose(), { id: 'btn-map-close' }),
    ]),
  ]);
  const root = el('div', { className: 'modal-backdrop' }, [modal]);
  return { root, destroy: () => root.remove() };
}
