// 万劫问仙 · 宗门弹窗（拜入宗门 / 宗门任务 / 贡献位阶 / 宗门大比 / 藏经阁）
// 只负责表现与点击；贡献、物品扣除、奖励等判定全部走 core/sect 与 core/techniques 的确定性规则函数。
import {
  territoryRaidCheck,
  sectRegard, SECT_SWITCH_COST, rivalEnvoyPower, sectChallenge, sectGift, rivalOf,
  attackTerritory,
  collectTerritory,
  ensureSectTerritories,
  TERRITORIES,
  territoryDefense,
  territoryPending,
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
import {
  MAX_ACTIVE_TECHNIQUES,
  availableTechniques,
  canLearnTechnique,
  equipTechnique,
  learnTechnique,
  techniqueBonuses,
  unequipTechnique,
} from '../core/techniques';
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

type SectTab = 'main' | 'library';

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

function bonusText(state: GameState): string {
  const b = techniqueBonuses(state);
  const parts: string[] = [];
  if (b.attack > 0) parts.push(`攻击 +${b.attack}`);
  if (b.hpMaxPct > 0) parts.push(`气血上限 +${Math.round(b.hpMaxPct * 100)}%`);
  if (b.mpMaxPct > 0) parts.push(`灵力上限 +${Math.round(b.mpMaxPct * 100)}%`);
  if (b.cultivationPct > 0) parts.push(`修为获取 +${Math.round(b.cultivationPct * 100)}%`);
  if (b.gatherBonus > 0) parts.push(`采集 +${b.gatherBonus}`);
  return parts.length > 0 ? parts.join(' · ') : '尚未运转功法';
}

export function createSectModal(opts: SectModalOptions): SectModalHandle {
  const { state } = opts;
  let message = '';
  let tournamentLog: string[] = [];
  let activeTab: SectTab = 'main';

  const headEl = el('div', { className: 'sect-head', attrs: { id: 'sect-head' } });
  const tabsEl = el('div', { className: 'sect-tabs', attrs: { id: 'sect-tabs' } });
  const bodyEl = el('div', { className: 'sect-body', attrs: { id: 'sect-body' } });
  const messageEl = el('div', { className: 'sect-message', attrs: { id: 'sect-message' } });

  const root = el('div', { className: 'modal-backdrop' }, [
    el('div', { className: 'modal sect-modal', attrs: { id: 'sect-modal' } }, [
      el('div', { className: 'modal-title', text: '宗门' }),
      el('div', {
        className: 'modal-subtitle',
        text: '择一处师门，接宗门任务、积贡献、晋位阶，于大比中一较高下，并可入藏经阁修习功法。',
      }),
      headEl,
      tabsEl,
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
    bodyEl.appendChild(el('div', { className: 'sect-section-title', text: '三宗门庭' }));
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
                state.sect?.id === def.id ? '本宗门下' : state.sect?.id ? `转投他门（${SECT_SWITCH_COST} 灵石）` : '拜入宗门',
                'btn btn-small btn-primary',
                () => {
                  const res = joinSect(state, def.id);
                  tournamentLog = [];
                  report(res.msg);
                },
                { id: `btn-sect-join-${def.id}`, disabled: state.sect?.id === def.id },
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

  function renderTabs(): void {
    tabsEl.appendChild(
      button(
        '宗门事务',
        `sect-tab${activeTab === 'main' ? ' active' : ''}`,
        () => {
          activeTab = 'main';
          render();
        },
        { id: 'sect-tab-main' },
      ),
    );
    tabsEl.appendChild(
      button(
        '藏经阁',
        `sect-tab${activeTab === 'library' ? ' active' : ''}`,
        () => {
          activeTab = 'library';
          render();
        },
        { id: 'sect-tab-library' },
      ),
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


  function renderTerritory(): void {
    if (!state.sect?.id) return;
    ensureSectTerritories(state);
    territoryRaidCheck(state);
    const power = tournamentPower(state);
    bodyEl.appendChild(el('div', { className: 'sect-section-title', text: '领地争夺' }));
    const wrap = el('div', { className: 'sect-territories', attrs: { id: 'sect-territories' } });
    wrap.appendChild(el('div', {
      className: 'sect-territory-desc',
      text: `出征无主之地为宗门开疆：胜则纳入治下，每日产出灵石（最多积压七日）。当前战力：${power}。`,
    }));
    const raidMsg = state.flags.territoryRaidMsg;
    if (typeof raidMsg === 'string' && raidMsg) {
      wrap.appendChild(el('div', { className: 'sect-raid-msg', attrs: { id: 'sect-raid-msg' }, text: raidMsg }));
    }
    for (const def of TERRITORIES) {
      const held = (state.sect.territoriesHeld ?? []).includes(def.id);
      const row = el('div', { className: `sect-territory-row${held ? ' held' : ''}` }, [
        el('span', {
          className: 'sect-territory-name',
          text: `${def.name}（防务 ${territoryDefense(state, def.id)} · 日产 ${def.incomePerDay} 灵石）${held ? ' · 已掌控' : ''}`,
        }),
      ]);
      if (!held) {
        row.appendChild(button('出征', 'btn btn-small btn-primary', () => report(attackTerritory(state, def.id).msg), { id: `btn-territory-attack-${def.id}` }));
      }
      wrap.appendChild(row);
    }
    const pending = territoryPending(state);
    wrap.appendChild(el('div', { className: 'sect-card-foot' }, [
      button(`收取收益（${pending} 灵石）`, 'btn btn-small', () => report(collectTerritory(state).msg), { id: 'btn-territory-collect', disabled: pending <= 0 }),
    ]));
    bodyEl.appendChild(wrap);
  }


  function renderRegard(): void {
    const sect = state.sect;
    bodyEl.appendChild(el('div', { className: 'sect-section-title', text: '三宗声望' }));
    const wrap = el('div', { className: 'sect-regard', attrs: { id: 'sect-regard' } });
    wrap.appendChild(el('div', {
      className: 'sect-territory-desc',
      text: '完成任务与大比可提升本宗声望；声望越高，坊市购价越优（最高 -20%）。转投他门须献礼 50 灵石，原宗声望 -20。',
    }));
    for (const d of SECTS) {
      const v = sectRegard(state, d.id);
      const mine = sect?.id === d.id;
      wrap.appendChild(
        el('div', { className: `sect-regard-row${mine ? ' mine' : ''}` }, [
          el('span', { text: `${d.name}${mine ? '（本宗）' : ''}` }),
          el('span', { attrs: { id: `sect-regard-${d.id}` }, text: `${v}` }),
        ]),
      );
    }
    const rival = rivalOf(state);
    if (sect?.id && rival && sectRegard(state, rival.id) <= -50) {
      wrap.appendChild(
        button(`迎战「${rival.name}」使者（战力 ${rivalEnvoyPower(state, rival.id)}）`, 'btn btn-small btn-primary', () => report(sectChallenge(state).msg), { id: 'btn-sect-challenge' }),
      );
    }
    const friend = SECTS.filter((d) => d.id !== sect?.id).sort((a, b) => sectRegard(state, b.id) - sectRegard(state, a.id))[0];
    if (sect?.id && friend && sectRegard(state, friend.id) >= 60) {
      wrap.appendChild(
        button(`收下「${friend.name}」结盟大礼`, 'btn btn-small btn-primary', () => report(sectGift(state).msg), { id: 'btn-sect-gift' }),
      );
    }
    bodyEl.appendChild(wrap);
  }

  function renderLibrary(): void {
    const list = availableTechniques(state);
    const learned = state.techniques?.learned ?? [];
    const equipped = state.techniques?.equipped ?? [];
    const total = list.length;
    const learnedCount = list.filter((t) => learned.includes(t.id)).length;
    bodyEl.appendChild(
      el('div', {
        className: 'tech-summary',
        attrs: { id: 'tech-summary' },
        text: `已习得 ${learnedCount} / ${total} · 正在运转 ${equipped.length} / ${MAX_ACTIVE_TECHNIQUES} · ${bonusText(state)}`,
      }),
    );
    if (!state.sect?.id) {
      bodyEl.appendChild(
        el('div', {
          className: 'tech-tip',
          attrs: { id: 'tech-tip' },
          text: '尚未拜入宗门：通用功法虽可修习，但仍需以宗门贡献换取，先拜入师门再做任务积攒贡献吧。',
        }),
      );
    }
    for (const def of list) {
      const isLearned = learned.includes(def.id);
      const isEquipped = equipped.includes(def.id);
      const check = canLearnTechnique(state, def.id);
      const cls = `tech-card${isLearned ? ' learned' : ''}${isEquipped ? ' equipped' : ''}`;
      const actions: HTMLElement[] = [];
      if (!isLearned) {
        actions.push(
          button(
            '修习',
            'btn btn-small btn-primary',
            () => {
              const res = learnTechnique(state, def.id);
              report(res.msg);
            },
            { id: `btn-tech-learn-${def.id}`, disabled: !check.ok },
          ),
        );
      } else if (isEquipped) {
        actions.push(
          button(
            '收功',
            'btn btn-small',
            () => {
              const res = unequipTechnique(state, def.id);
              report(res.msg);
            },
            { id: `btn-tech-unequip-${def.id}` },
          ),
        );
      } else {
        actions.push(
          button(
            '运转',
            'btn btn-small btn-primary',
            () => {
              const res = equipTechnique(state, def.id);
              report(res.msg);
            },
            { id: `btn-tech-equip-${def.id}`, disabled: equipped.length >= MAX_ACTIVE_TECHNIQUES },
          ),
        );
      }
      bodyEl.appendChild(
        el(
          'div',
          {
            className: cls,
            attrs: { 'data-tech': def.id },
          },
          [
            el('div', { className: 'tech-card-head' }, [
              el('img', {
                className: 'tech-card-icon',
                attrs: { src: `/assets/gen/${def.icon}.png`, alt: def.name },
              }),
              el('div', { className: 'tech-card-text' }, [
                el('div', { className: 'tech-card-name' }, [
                  el('span', { text: def.name }),
                  el('span', { className: `tech-card-tier tier-${def.tier}`, text: def.tierLabel }),
                  el('span', { className: 'tech-card-sect', text: def.sectLabel }),
                ]),
                el('div', { className: 'tech-card-effect', text: def.effectText }),
              ]),
            ]),
            el('div', { className: 'tech-card-desc', text: def.desc }),
            el('div', { className: 'tech-card-foot' }, [
              el('div', {
                className: 'tech-card-cost',
                text: `修习需贡献 ${def.cost}`,
              }),
              el(
                'div',
                {
                  className: 'tech-card-hint',
                  attrs: { id: `tech-hint-${def.id}` },
                  text: isLearned ? (isEquipped ? '运转中' : '已习得，可择机运转') : check.hint,
                },
              ),
              el('div', { className: 'tech-card-actions' }, actions),
            ]),
          ],
        ),
      );
    }
  }

  function render(): void {
    while (headEl.firstChild) headEl.removeChild(headEl.firstChild);
    while (tabsEl.firstChild) tabsEl.removeChild(tabsEl.firstChild);
    while (bodyEl.firstChild) bodyEl.removeChild(bodyEl.firstChild);
    renderHead();
    renderTabs();
    if (activeTab === 'library') {
      renderLibrary();
    } else {
      const def = sectDef(state.sect?.id ?? null);
      if (!def) {
        renderJoin();
      } else {
        renderQuests();
        renderTournament();
    renderTerritory();
    renderRegard();
        renderJoin();
      }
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
