// 万劫问仙 · 修炼面板（阶段 17）：闭关档位、灵根/体质进度、心魔一览
import { REALMS } from '../core/constants';
import { constitutionDef, nextConstitution, spiritRootByName } from '../core/character';
import { DEMON_BLOCK_THRESHOLD, SECLUSION_TIERS, ensureCultivation, innerDemonOf, rootCultivationMult } from '../core/cultivation';
import type { GameState } from '../core/types';
import { button, el } from './dom';

export interface SeclusionModalOptions {
  state: GameState;
  /** 执行闭关（规则层），返回给玩家看的消息 */
  onSeclude(tierId: string): string;
  onClose(): void;
}

export interface SeclusionModalHandle {
  root: HTMLDivElement;
  destroy(): void;
}

function bar(label: string, value: number, max: number, cls: string): HTMLDivElement {
  const pct = Math.max(0, Math.min(100, max > 0 ? (value / max) * 100 : 0));
  return el('div', { className: 'seclusion-bar-row' }, [
    el('span', { className: 'seclusion-bar-label', text: label }),
    el('div', { className: 'seclusion-bar' }, [
      el('div', { className: `seclusion-bar-fill ${cls}`, attrs: { style: `width:${pct.toFixed(1)}%` } }),
    ]),
    el('span', { className: 'seclusion-bar-value', text: `${Math.round(value)}` }),
  ]);
}

export function createSeclusionModal(opts: SeclusionModalOptions): SeclusionModalHandle {
  const { state } = opts;
  ensureCultivation(state);
  const c = state.character;
  const messageEl = el('div', { className: 'modal-message', attrs: { id: 'seclusion-message' } });
  const body = el('div', { className: 'seclusion-body' });

  function showMessage(text: string): void {
    messageEl.textContent = text;
    messageEl.classList.add('has-message');
  }

  function render(): void {
    const demon = innerDemonOf(state);
    const rootDef = spiritRootByName(c.spiritRoot);
    const consDef = constitutionDef(c.constitution);
    const nextCons = nextConstitution(c.constitution);
    const need = REALMS[Math.min(c.realmIndex, REALMS.length - 1)].cultivationNeeded;
    body.textContent = '';
    body.appendChild(
      el('div', { className: 'seclusion-status' }, [
        el('div', { className: 'seclusion-line', text: `境界修为 ${c.cultivation} / ${need}（破境所需）` }),
        el('div', {
          className: 'seclusion-line',
          text: `${c.spiritRoot}（修行 ×${rootCultivationMult(state).toFixed(2)}） · ${consDef.name}（${consDef.desc}）`,
        }),
        bar('心魔', demon, 100, demon >= DEMON_BLOCK_THRESHOLD ? 'demon-danger' : demon >= 60 ? 'demon-warn' : 'demon-ok'),
        bar('灵根淬炼', c.rootProgress ?? 0, 100, 'root-fill'),
        bar('体质淬炼', c.constitutionProgress ?? 0, 100, 'cons-fill'),
        el('div', {
          className: 'seclusion-line muted',
          text:
            demon >= DEMON_BLOCK_THRESHOLD
              ? `心魔已至 ${Math.round(demon)}，破境被阻！采集、探索、胜战皆可消解心魔。`
              : nextCons
                ? `下一阶体质「${nextCons.name}」：气血 +${Math.round(nextCons.hpBonus * 100)}% / 灵力 +${Math.round(nextCons.mpBonus * 100)}%。灵根升阶亦需淬炼圆满。`
                : '体质已至道体之境，灵根在望天灵根。',
        }),
        el('div', { className: 'seclusion-line muted', text: `参考：${rootDef.desc}` }),
      ]),
    );
    const tierWrap = el('div', { className: 'seclusion-tiers' });
    for (const tier of SECLUSION_TIERS) {
      tierWrap.appendChild(
        el('div', { className: 'seclusion-tier' }, [
          el('div', { className: 'seclusion-tier-desc', text: `${tier.name}：${tier.desc}` }),
          button(`闭关（${tier.years >= 1 ? `${tier.years} 年` : '一月'}）`, 'btn btn-small btn-primary', () => {
            const msg = opts.onSeclude(tier.id);
            showMessage(msg);
            render();
          }, { id: `btn-seclude-${tier.id}` }),
        ]),
      );
    }
    body.appendChild(tierWrap);
  }

  render();

  const modal = el('div', { className: 'modal seclusion-modal', attrs: { id: 'seclusion-modal' } }, [
    el('div', { className: 'modal-title', text: '修炼 · 闭关参悟' }),
    el('div', { className: 'modal-subtitle', text: '闭关能涨修为、淬灵根、炼体质，但心魔会随岁月累积——满则走火入魔。' }),
    body,
    messageEl,
    el('div', { className: 'modal-actions' }, [
      button('离关', 'btn', () => opts.onClose(), { id: 'btn-seclusion-close' }),
    ]),
  ]);
  const root = el('div', { className: 'modal-backdrop' }, [modal]);
  return {
    root: root as HTMLDivElement,
    destroy: () => root.remove(),
  };
}
