// 万劫问仙 · 破境与天劫弹窗
import { REALMS, realmName } from '../core/constants';
import {
  TRIBULATION_GUARD_MP,
  breakthroughStatus,
  completeTribulation,
  createTribulation,
  takeTribulationWave,
  tribulationWaveDamage,
  chooseGuardian,
  clearPendingGuardian,
  guardianOptions,
  pendingGuardianReduce,
  type TribulationState,
} from '../core/breakthrough';
import { forceBreakthrough } from '../core/game';
import type { GameState } from '../core/types';
import { button, el } from './dom';

export interface BreakthroughHandlers {
  state: GameState;
  /** 传承天赋「雷劫不侵」减伤比例（0–0.4） */
  talentReduce?: number;
  /** 破境 / 渡劫进度变化（用于存档、音效、toast） */
  onChanged(message: string, kind?: 'breakthrough' | 'fail'): void;
  onClose(): void;
}

export function createBreakthroughModal(handlers: BreakthroughHandlers): { root: HTMLDivElement; destroy(): void } {
  const { state } = handlers;
  let trib: TribulationState | null = null;
  let resultMsg = '';
  let guardianReduce = 0;

  const modal = el('div', { className: 'modal breakthrough-modal', attrs: { id: 'breakthrough-modal' } });
  const root = el('div', {
    className: 'modal-backdrop',
    on: {
      click: (ev) => {
        if (ev.target === root) handlers.onClose();
      },
    },
  }, [modal]);

  function render(): void {
    while (modal.firstChild) modal.removeChild(modal.firstChild);
    const status = breakthroughStatus(state);
    const c = state.character;

    modal.appendChild(el('div', { className: 'modal-title', text: '破境问道' }));
    modal.appendChild(
      el('div', {
        className: 'modal-subtitle',
        text: `当前境界：${realmName(c.realmIndex)} · 修为 ${c.cultivation}/${status.maxed ? '圆满' : status.need}`,
      }),
    );

    if (status.maxed) {
      modal.appendChild(el('div', { className: 'hint', text: '你已立于渡劫之境，前路未定。' }));
      modal.appendChild(el('div', { className: 'modal-actions' }, [
        button('关闭', 'btn btn-small btn-ghost', () => handlers.onClose(), { id: 'btn-breakthrough-close' }),
      ]));
      return;
    }

    // 进度条
    const pct = Math.max(0, Math.min(100, Math.round((c.cultivation / Math.max(1, status.need)) * 100)));
    modal.appendChild(
      el('div', { className: 'breakthrough-bar' }, [
        el('div', { className: 'breakthrough-bar-fill', style: { width: `${pct}%` } }),
      ]),
    );

    if (trib) {
      modal.appendChild(
        el('div', {
          className: 'breakthrough-info',
          attrs: { id: 'tribulation-status' },
          text: `天劫：${realmName(trib.targetRealm)} · 已抗 ${trib.cleared}/${trib.waves} 道天雷 · 气血 ${trib.hp}/${c.maxHp} · 灵力 ${trib.mp}/${c.maxMp}`,
        }),
      );
      const logBox = el('div', { className: 'tribulation-log', attrs: { id: 'tribulation-log' } });
      for (const line of trib.log) logBox.appendChild(el('div', { text: line }));
      modal.appendChild(logBox);

      if (!trib.finished) {
        const nextDmg = tribulationWaveDamage(state, trib.cleared);
        modal.appendChild(
          el('div', {
            className: 'hint',
            text: `下一道天雷约 ${nextDmg} 点伤害。运功抵御消耗 ${TRIBULATION_GUARD_MP} 灵力，伤害减半；硬抗不耗灵力。`,
          }),
        );
        modal.appendChild(el('div', { className: 'btn-row' }, [
          button('运功抵御', 'btn btn-small btn-primary', () => onWave('guard'), {
            id: 'btn-tribulation-guard',
            disabled: trib.mp < TRIBULATION_GUARD_MP,
          }),
          button('硬抗', 'btn btn-small', () => onWave('resist'), { id: 'btn-tribulation-resist' }),
        ]));
      } else {
        modal.appendChild(
          el('div', {
            className: `breakthrough-result ${trib.success ? 'success' : 'fail'}`,
            attrs: { id: 'tribulation-result' },
            text: resultMsg,
          }),
        );
        modal.appendChild(el('div', { className: 'modal-actions' }, [
          button('关闭', 'btn btn-small btn-primary', () => handlers.onClose(), { id: 'btn-breakthrough-close' }),
        ]));
      }
      return;
    }

    if (!status.ready) {
      modal.appendChild(
        el('div', {
          className: 'breakthrough-info',
          text: `修为尚未圆满，尚需 ${Math.max(0, status.need - c.cultivation)} 点修为方可冲击「${status.nextRealm}」。`,
        }),
      );
      modal.appendChild(el('div', { className: 'modal-actions' }, [
        button('破境', 'btn btn-small btn-primary', () => undefined, { id: 'btn-breakthrough-go', disabled: true }),
        button('关闭', 'btn btn-small btn-ghost', () => handlers.onClose(), { id: 'btn-breakthrough-close' }),
      ]));
      return;
    }

    if (status.needsTribulation) {
      modal.appendChild(
        el('div', {
          className: 'breakthrough-info',
          text: `欲入「${status.nextRealm}」，须先渡过 ${tribulationWavesFor(state)} 道天雷。雷劫无情，气血耗尽则渡劫失败、散去三成修为。`,
        }),
      );
      modal.appendChild(el('div', { className: 'breakthrough-info', attrs: { id: 'guardian-picker' }, text: '渡劫护法（可选，选定后点引雷渡劫）：' }));
      const guardRow = el('div', { className: 'btn-row' });
      for (const opt of guardianOptions(state)) {
        const selected = state.flags.pendingGuardian === opt.id;
        guardRow.appendChild(button(`${opt.name}${selected ? '（已定）' : ''}`, `btn btn-small${selected ? ' btn-primary' : ''}`, () => {
          const res = chooseGuardian(state, opt.id);
          handlers.onChanged(res.msg);
          if (res.ok) render();
        }, { id: `btn-guard-${opt.id}`, disabled: !opt.available }));
      }
      modal.appendChild(guardRow);
      modal.appendChild(el('div', { className: 'modal-actions' }, [
        button('引雷渡劫', 'btn btn-small btn-primary', () => onStartTribulation(), { id: 'btn-tribulation-start' }),
        button('关闭', 'btn btn-small btn-ghost', () => handlers.onClose(), { id: 'btn-breakthrough-close' }),
      ]));
      return;
    }

    modal.appendChild(
      el('div', { className: 'breakthrough-info', text: `修为已足，可即刻破境，踏入「${status.nextRealm}」。` }),
    );
    modal.appendChild(el('div', { className: 'modal-actions' }, [
      button('破境', 'btn btn-small btn-primary', () => onDirectBreakthrough(), { id: 'btn-breakthrough-go' }),
      button('关闭', 'btn btn-small btn-ghost', () => handlers.onClose(), { id: 'btn-breakthrough-close' }),
    ]));
  }

  function tribulationWavesFor(st: GameState): number {
    return createTribulation(st).waves;
  }

  function onDirectBreakthrough(): void {
    const realm = forceBreakthrough(state);
    if (!realm) return;
    const msg = `境界突破 → ${realm}`;
    handlers.onChanged(msg, 'breakthrough');
    handlers.onClose();
  }

  function onStartTribulation(): void {
    guardianReduce = pendingGuardianReduce(state);
    const picked = clearPendingGuardian(state);
    trib = createTribulation(state);
    if (picked && guardianReduce > 0) {
      trib.log.push(`护法已定：天雷伤害 -${Math.round(guardianReduce * 100)}%。`);
    }
    handlers.onChanged('天劫将至……', 'breakthrough');
    render();
  }

  function onWave(action: 'guard' | 'resist'): void {
    if (!trib) return;
    const step = takeTribulationWave(state, trib, action, { talentReduce: handlers.talentReduce ?? 0, guardianReduce });
    handlers.onChanged(step.msg, step.finished && !step.success ? 'fail' : 'breakthrough');
    if (trib.finished) {
      if (trib.success) {
        const realm = completeTribulation(state, trib);
        resultMsg = realm ? `天劫已渡，雷云散尽，破境 → ${realm}！` : '天劫已渡，但境界已至尽头。';
        if (realm) handlers.onChanged(`境界突破 → ${realm}`, 'breakthrough');
      } else {
        resultMsg = '天雷难当，渡劫失败：气血只剩 1，修为散去三成。休整之后再来。';
      }
    }
    render();
  }

  render();
  return { root, destroy: () => root.remove() };
}

/** 境界描述（供图鉴 / 测试查询） */
export function realmCount(): number {
  return REALMS.length;
}
