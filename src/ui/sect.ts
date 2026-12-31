// 万劫问仙 · 宗门弹窗（拜入宗门 / 宗门任务 / 贡献位阶 / 宗门大比）
// 只负责表现与点击；贡献、物品扣除、奖励等判定全部走 core/sect 的确定性规则函数。
import {
  SECTS,
  SECT_QUESTS,
  SECT_RANKS,
  holdTournament,
  joinSect,
  sectDef,
  sectQuestCheck,
  sectRankOf,
  takeSectQuest,
  tournamentCooldownLeft,
  tournamentPower,
  type SectDef,
  type SectQuestDef,
} from '../core/sect';
import { ITEM_DEFS } from '../core/arts';
import type { GameState } from '../core/types';
import { button, el } from './dom';

export interface SectModalOptions {
  state: GameState;
  /** 每次宗门操作后回调（存档、音效、提示），参数为本次提示文本 */
  onChange(message: string): void;
  onClose(): void;
}

export interface SectModalHandle {
  root: HTMLDivElement;
  destroy(): void;
}

function requirementText(q: SectQuestDef): string {
  if (!q.require) return '';
  if (q.require.kind === 'item') {
    return `需上交：${ITEM_DEFS[q.require.id].name} ×${q.require.count}`;
  }
  return `需上交：任意丹药 ×${q.require.count}`;
}

function giftText(def: SectDef): string {
  return def.gift.map((g) => `${ITEM_DEFS[g.id].name} ×${g.count}`).join('、');
}

export function createSectModal(opts: SectModalOptions): SectModalHandle {
  const { state } = opts;
  let message = '';
  let tournamentLog: string[] = [];

  const headEl = el('div', { className: 'sect-head', attrs: { id: 'sect-head' } });
  const bodyEl = el('div', { className: 'sect-body', attrs: { id: 'sect-body' } });
  const messageEl = el('div', { className: 'sect-message', attrs: { id: 'sect-message' } });

  const root = el('div', { className: 'modal-backdrop' }, [
    el('div', { className: 'modal sect-modal', attrs: { id: 'sect-modal' } }, [
      el('div', { className: 'modal-title', text: '宗门' }),
      el('div', {
        className: 'modal-subtitle',
        text: '择一处师门，接宗门任务、积贡献、晋位阶，并于大比中一较高下。',
      }),
      headEl,
      bodyEl,
      messageEl,
      el('div', { className: 'modal-actions' }, [
        button('离开宗门', 'btn btn-small btn-ghost', () => opts.onClose(), {
          id: 'btn-sect-close',
        }),
      ]),
    ]),
  ]);

  const report = (text: string): void => {
    message = text;
    opts.onChange(text);
    render();
  };

  function renderJoin(): void {
    for (const def of SECTS) {
      bodyEl.appendChild(
        el(
          'div',
          {
            className: 'sect-card',
            attrs: { 'data-sect': def.id },
            style: { borderColor: def.color },
          },
          [
            el('div', { className: 'sect-card-head' }, [
              el('img', {
                className: 'sect-card-icon',
                attrs: { src: `/assets/gen/${def.icon}.png`, alt: def.name },
              }),
              el('div', { className: 'sect-card-text' }, [
                el('div', { className: 'sect-card-name', text: def.name }),
                el('div', { className: 'sect-card-motto', text: def.motto }),
              ]),
            ]),
            el('div', { className: 'sect-card-desc', text: def.desc }),
            el('div', { className: 'sect-card-meta', text: `所长：${def.focus}` }),
            el('div', { className: 'sect-card-meta', text: `入门赠礼：灵石 +30、${giftText(def)}` }),
            el('div', { className: 'sect-card-foot' }, [
              button(
                '拜入宗门',
                'btn btn-small btn-primary',
                () => {
                  const res = joinSect(state, def.id);
                  tournamentLog = [];
                  report(res.msg);
                },
                { id: `btn-sect-join-${def.id}` },
              ),
            ]),
          ],
        ),
      );
    }
  }

  function renderHead(): void {
    const def = sectDef(state.sect?.id ?? null);
    if (!def) {
      headEl.appendChild(
        el('div', {
          className: 'sect-empty',
          attrs: { id: 'sect-empty' },
          text: '尚未拜入宗门。三宗各有传承，入门皆有赠礼。',
        }),
      );
      return;
    }
    const contribution = state.sect?.contribution ?? 0;
    const rank = sectRankOf(contribution);
    const next = rank + 1 < SECT_RANKS.length ? SECT_RANKS[rank + 1] : null;
    const progressBar = el('div', { className: 'sect-rank-bar' }, [
      el('div', { className: 'sect-rank-bar-fill', attrs: { style: 'width: 0%' } }),
    ]);
    const fill = progressBar.firstElementChild as HTMLElement | null;
    if (next) {
      const prev = SECT_RANKS[rank].minContribution;
      const span = Math.max(1, next.minContribution - prev);
      const pct = Math.max(0, Math.min(100, Math.round(((contribution - prev) / span) * 100)));
      if (fill) fill.style.width = `${pct}%`;
    } else if (fill) {
      fill.style.width = '100%';
    }
    headEl.appendChild(
      el('div', { className: 'sect-identity' }, [
        el('img', {
          className: 'sect-card-icon',
          attrs: { src: `/assets/gen/${def.icon}.png`, alt: def.name },
        }),
        el('div', { className: 'sect-identity-text' }, [
          el('div', { className: 'sect-name', attrs: { id: 'sect-name' }, text: def.name }),
          el('div', { className: 'sect-motto', text: def.motto }),
        ]),
      ]),
    );
    headEl.appendChild(
      el('div', { className: 'sect-status-row' }, [
        el('span', { className: 'sect-rank', attrs: { id: 'sect-rank' }, text: `位阶：${SECT_RANKS[rank].name}` }),
        el('span', {
          className: 'sect-contribution',
          attrs: { id: 'sect-contribution' },
          text: `贡献：${contribution}`,
        }),
        el('span', {
          className: 'sect-stones',
          attrs: { id: 'sect-stones' },
          text: `灵石：${state.character.spiritStones}`,
        }),
      ]),
    );
    headEl.appendChild(progressBar);
    headEl.appendChild(
      el('div', {
        className: 'sect-rank-next',
        attrs: { id: 'sect-rank-next' },
        text: next
          ? `距「${next.name}」还需 ${Math.max(0, next.minContribution - contribution)} 贡献`
          : '已至宗门位阶之巅',
      }),
    );
  }

  function renderQuests(): void {
    bodyEl.appendChild(el('div', { className: 'sect-section-title', text: '宗门任务' }));
    for (const q of SECT_QUESTS) {
      const check = sectQuestCheck(state, q.id);
      const req = requirementText(q);
      bodyEl.appendChild(
        el(
          'div',
          {
            className: `sect-quest${check.ok ? '' : ' locked'}`,
            attrs: { 'data-quest': q.id },
          },
          [
            el('div', { className: 'sect-quest-main' }, [
              el('div', { className: 'sect-quest-title', text: q.title }),
              el('div', { className: 'sect-quest-desc', text: q.desc }),
              el('div', {
                className: 'sect-quest-reward',
                text: `奖励：贡献 +${q.contribution} · 灵石 +${q.stones} · 修为 +${q.cultivation}${req ? ` · ${req}` : ''}`,
              }),
              el('div', {
                className: 'sect-quest-hint',
                attrs: { id: `sect-quest-hint-${q.id}` },
                text: check.hint,
              }),
            ]),
            button(
              '接取',
              'btn btn-small btn-primary',
              () => {
                const res = takeSectQuest(state, q.id);
                report(res.msg);
              },
              { id: `btn-sect-quest-${q.id}`, disabled: !check.ok },
            ),
          ],
        ),
      );
    }
  }

  function renderTournament(): void {
    const left = tournamentCooldownLeft(state);
    const power = tournamentPower(state);
    bodyEl.appendChild(el('div', { className: 'sect-section-title', text: '宗门大比' }));
    bodyEl.appendChild(
      el(
        'div',
        { className: 'sect-tournament', attrs: { id: 'sect-tournament' } },
        [
          el('div', {
            className: 'sect-tournament-desc',
            text: `连战三场，胜场越多赏赐越丰（每胜：贡献 +25、灵石 +30、修为 +10；三胜夺魁另加贡献 +15、灵石 +20、修为 +5）。当前战力：${power}。`,
          }),
          tournamentLog.length > 0
            ? el('div', {
                className: 'sect-tournament-log',
                attrs: { id: 'sect-tournament-log' },
                text: tournamentLog.join('\n'),
              })
            : el('div', { className: 'sect-tournament-log', attrs: { id: 'sect-tournament-log' } }),
          el('div', { className: 'sect-tournament-result', attrs: { id: 'sect-tournament-result' }, text: message }),
          el('div', { className: 'sect-card-foot' }, [
            button(
              left > 0 ? `大比方歇（${Math.ceil(left / 1000)} 息）` : '参加宗门大比',
              'btn btn-small btn-primary',
              () => {
                const res = holdTournament(state);
                tournamentLog = res.log;
                report(res.msg);
              },
              { id: 'btn-sect-tournament', disabled: left > 0 },
            ),
          ]),
        ],
      ),
    );
  }

  function render(): void {
    while (headEl.firstChild) headEl.removeChild(headEl.firstChild);
    while (bodyEl.firstChild) bodyEl.removeChild(bodyEl.firstChild);
    renderHead();
    const def = sectDef(state.sect?.id ?? null);
    if (!def) {
      renderJoin();
    } else {
      renderQuests();
      renderTournament();
    }
    messageEl.textContent = message;
    messageEl.className = `sect-message${message ? ' has-message' : ''}`;
  }

  render();

  return {
    root,
    destroy: () => root.remove(),
  };
}
