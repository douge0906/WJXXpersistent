// 万劫问仙 · 金手指面板（阶段16：开局随机抽取的六条路线，玩法各异）
// 只负责表现与点击；主动技能 / 系统任务 / 灵田全部走 core/golden 的确定性规则函数。
import type { GameState } from '../core/types';
import { ITEM_DEFS } from '../core/arts';
import {
  SPACE_GROW_MS,
  bottleRipen,
  claimSystemTask,
  elderConsult,
  fingerIdOf,
  fingerOf,
  isPigHidden,
  pigToggle,
  signIn,
  spaceHarvest,
  spacePlant,
  spacePlots,
  systemTasks,
  type FingerResult,
} from '../core/golden';
import { button, clear, el } from './dom';

export interface GoldenModalOptions {
  state: GameState;
  /** 规则层改动状态后的回调（存档、刷新 HUD、见闻由上层处理） */
  onChanged(message: string): void;
  onClose(): void;
}

export interface GoldenModalHandle {
  root: HTMLDivElement;
  destroy(): void;
}

const HERB_KEYS = ['herb_dew', 'herb_fire', 'herb_ice', 'herb_sun'] as const;

function herbName(key: string): string {
  return (ITEM_DEFS as Record<string, { name: string } | undefined>)[key]?.name ?? key;
}

export function createGoldenModal(opts: GoldenModalOptions): GoldenModalHandle {
  const { state } = opts;
  const finger = fingerOf(state);
  const fingerId = fingerIdOf(state);
  const bodyEl = el('div', { className: 'golden-body', attrs: { id: 'golden-body' } });
  const messageEl = el('div', { className: 'golden-message', attrs: { id: 'golden-message' } });

  const showMessage = (text: string): void => {
    messageEl.textContent = text;
    messageEl.classList.toggle('has-message', Boolean(text));
  };

  const apply = (res: FingerResult): void => {
    showMessage(res.msg);
    if (res.ok) {
      opts.onChanged(res.msg);
      render();
    }
  };

  const actButton = (label: string, id: string, run: () => FingerResult) =>
    button(label, 'btn btn-small btn-primary', () => apply(run()), { id });

  const renderSpace = (): void => {
    const plots = spacePlots(state);
    plots.forEach((plot, i) => {
      const rows: HTMLElement[] = [
        el('div', {
          className: 'golden-plot-title',
          text: plot.crop
            ? `第 ${i + 1} 畦 · ${herbName(plot.crop)}`
            : `第 ${i + 1} 畦 · 空田`,
        }),
      ];
      if (plot.crop) {
        const remain = plot.plantedAt + SPACE_GROW_MS - state.playTimeMs;
        if (remain <= 0) {
          rows.push(
            el('div', { className: 'golden-plot-hint', text: '灵草已熟，收获可得三倍。' }),
            actButton(`收获 ${herbName(plot.crop)} ×3`, `btn-plot-harvest-${i}`, () =>
              spaceHarvest(state, i),
            ),
          );
        } else {
          rows.push(
            el('div', {
              className: 'golden-plot-hint',
              text: `生长中，约 ${Math.ceil(remain / 1000)} 秒后成熟。`,
            }),
          );
        }
      } else {
        for (const herb of HERB_KEYS) {
          const owned = state.inventory?.[herb] ?? 0;
          rows.push(
            button(
              `播种${herbName(herb)}（持有 ${owned}）`,
              'btn btn-small',
              () => apply(spacePlant(state, i, herb)),
              { id: `btn-plot-plant-${i}-${herb}`, disabled: owned < 1 },
            ),
          );
        }
      }
      bodyEl.appendChild(
        el('div', {
          className: 'golden-plot',
          attrs: { 'data-plot': String(i) },
        }, rows),
      );
    });
  };

  const renderSystem = (): void => {
    for (const task of systemTasks(state)) {
      bodyEl.appendChild(
        el('div', {
          className: `system-task${task.claimable ? ' claimable' : ''}`,
          attrs: { 'data-task': task.id },
        }, [
          el('div', { className: 'system-task-text' }, [
            el('div', { className: 'system-task-label', text: task.label }),
            el('div', {
              className: 'system-task-progress',
              text: `进度 ${task.progress}/${task.target} · 奖励 ${task.rewardDesc}`,
            }),
          ]),
          button(task.claimable ? '领取奖励' : '进行中', 'btn btn-small btn-primary', () =>
            apply(claimSystemTask(state, task.id)),
            { id: `btn-system-claim-${task.id}`, disabled: !task.claimable },
          ),
        ]),
      );
    }
    bodyEl.appendChild(
      el('div', {
        className: 'golden-hint',
        text: '采集、探索地标、赚取灵石皆会推进任务进度，在此领取奖励。',
      }),
    );
  };

  const render = (): void => {
    clear(bodyEl);
    if (!finger) {
      bodyEl.appendChild(
        el('div', {
          className: 'golden-empty',
          text: '你尚未觉醒任何金手指，机缘未至。',
        }),
      );
      return;
    }
    bodyEl.appendChild(
      el('div', { className: 'golden-head' }, [
        el('div', { className: 'golden-name', attrs: { id: 'finger-name' }, text: finger.name }),
        el('div', { className: 'golden-desc', text: finger.desc }),
        el('div', { className: 'golden-passive text-muted', text: finger.passive }),
      ]),
    );
    switch (fingerId) {
      case 'elder':
        bodyEl.appendChild(
          el('div', { className: 'golden-actions' }, [
            actButton('请教墨尘子', 'btn-finger-consult', () => elderConsult(state)),
          ]),
        );
        break;
      case 'signin': {
        const streak = typeof state.flags?.signStreak === 'number' ? state.flags.signStreak : 0;
        bodyEl.appendChild(
          el('div', { className: 'golden-hint', text: `当前连签 ${streak} 日，连签越久奖励越丰，第七日另有大奖。` }),
        );
        bodyEl.appendChild(
          el('div', { className: 'golden-actions' }, [
            actButton('每日签到', 'btn-finger-signin', () => signIn(state)),
          ]),
        );
        break;
      }
      case 'bottle':
        bodyEl.appendChild(
          el('div', { className: 'golden-actions' }, [
            actButton('催熟灵液', 'btn-finger-ripen', () => bottleRipen(state)),
          ]),
        );
        break;
      case 'space':
        renderSpace();
        break;
      case 'system':
        renderSystem();
        break;
      case 'pig': {
        const hidden = isPigHidden(state);
        bodyEl.appendChild(
          el('div', {
            className: 'golden-hint',
            text: hidden
              ? '藏锋示弱中：敌人轻你三分，出手却可造成三成额外伤害。'
              : '锋芒毕露：不再藏拙，伤害回复寻常。',
          }),
        );
        bodyEl.appendChild(
          el('div', { className: 'golden-actions' }, [
            actButton(hidden ? '亮出锋芒' : '藏锋示弱', 'btn-finger-pig', () => pigToggle(state)),
          ]),
        );
        break;
      }
      default:
        break;
    }
  };

  const modal = el('div', { className: 'modal golden-modal', attrs: { id: 'golden-modal' } }, [
    el('div', { className: 'modal-title', text: '天赋金手指' }),
    el('div', {
      className: 'modal-subtitle',
      text: '开局随机抽得的机缘，六条路线各行其道；此物只属于你这一世。',
    }),
    bodyEl,
    messageEl,
    el('div', { className: 'modal-actions' }, [
      button('收起面板', 'btn btn-small btn-primary', () => opts.onClose(), { id: 'btn-golden-close' }),
    ]),
  ]);

  const root = el('div', { className: 'modal-backdrop' }, [modal]);
  render();
  return { root, destroy: () => root.remove() };
}
