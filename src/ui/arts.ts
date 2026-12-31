// 万劫问仙 · 百艺面板（炼丹 / 炼器 / 符箓 / 阵法 / 御兽 / 背包）
// 只负责表现与小游戏输入；一切判定与结算都调用 core/arts 的确定性规则函数。
import type { GameState } from '../core/types';
import {
  BEAST_BASE,
  BEAST_MAX_CANDIDATES,
  BEAST_MAX_INTIMACY,
  BEAST_NAMES,
  FORMATIONS,
  ITEM_DEFS,
  ITEM_IDS,
  PILLS,
  QUALITY_LABEL,
  RUNE_SET,
  TALISMANS,
  WEAPONS,
  alchemyAttempt,
  clearFormation,
  feedBeast,
  forgeAttempt,
  hasAll,
  inventoryLabel,
  itemCount,
  needText,
  setFormation,
  talismanAttempt,
  talismanCount,
  tameBeast,
  usePill,
  weaponAttackBonus,
  type BeastState,
  type FormationId,
  type ItemId,
  type PillId,
  type TalismanId,
  type WeaponId,
} from '../core/arts';
import {
  BEAST_DEFS,
  BEAST_KINDS,
  beastAttackTotal,
  beastEvolutionCheck,
  beastSkillText,
  beastStable,
  evolveBeast,
  switchBeast,
} from '../core/beasts';
import { ELEMENTS, type Element } from '../core/constants';
import {
  createCustomSpell,
  CUSTOM_MATERIAL,
  CUSTOM_SPELL_FORMS,
  CUSTOM_SPELL_MATERIAL_COST,
  CUSTOM_SPELL_STONE_COST,
  customSpellFormDef,
  ensureCustomSpells,
  forgetCustomSpell,
  MAX_CUSTOM_SPELLS,
  type CustomSpellForm,
} from '../core/customSpells';
import { createRng } from '../core/rng';
import { button, el } from './dom';

type ArtsTab = 'alchemy' | 'forge' | 'talisman' | 'formation' | 'beast' | 'custom' | 'bag';

const TABS: Array<{ id: ArtsTab; label: string }> = [
  { id: 'alchemy', label: '炼丹' },
  { id: 'forge', label: '炼器' },
  { id: 'talisman', label: '符箓' },
  { id: 'formation', label: '阵法' },
  { id: 'beast', label: '御兽' },
  { id: 'custom', label: '自创' },
  { id: 'bag', label: '背包' },
];

export interface ArtsModalOptions {
  state: GameState;
  /** 每次结算或状态改变后回调（用于存档与 HUD 刷新），参数为本次提示文本 */
  onChange(message: string): void;
  /** 请 AI 为灵兽赐名并写传说；未配置 AI 时不提供对应按钮 */
  onRequestLegend?(beast: BeastState): Promise<{ name: string; legend: string } | null>;
  onClose(): void;
}

export interface ArtsModalHandle {
  root: HTMLDivElement;
  destroy(): void;
}

/** 火候 / 锻打时机条：指针在 0–1 间往复，停在中点附近品质越高 */
interface TimingBar {
  el: HTMLDivElement;
  arm(): void;
  stop(): number | null;
  destroy(): void;
}

function createTimingBar(): TimingBar {
  const marker = el('div', { className: 'timing-marker' });
  const target = el('div', { className: 'timing-target' });
  const track = el('div', { className: 'timing-track' }, [target, marker]);
  const root = el('div', { className: 'timing-wrap' }, [track]);
  let armed = false;
  let phase = 0;
  let last = 0;
  let raf = 0;
  let destroyed = false;
  const PERIOD = 1500;

  const tick = (now: number): void => {
    if (destroyed) return;
    if (armed) {
      if (last > 0) phase += (now - last) / PERIOD;
      last = now;
      const tri = phase % 2;
      const t = tri <= 1 ? tri : 2 - tri;
      marker.style.left = `${(t * 100).toFixed(2)}%`;
    } else {
      last = 0;
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  return {
    el: root,
    arm: () => {
      armed = true;
      phase = 0;
      last = 0;
      marker.style.left = '0%';
    },
    stop: () => {
      if (!armed) return null;
      armed = false;
      const pct = parseFloat(marker.style.left);
      return Number.isFinite(pct) ? pct / 100 : 0.5;
    },
    destroy: () => {
      destroyed = true;
      cancelAnimationFrame(raf);
    },
  };
}

export function createArtsModal(opts: ArtsModalOptions): ArtsModalHandle {
  const { state } = opts;
  let activeTab: ArtsTab = 'alchemy';
  let message = '';
  let customElement: Element = state.character.element;
  let customForm: CustomSpellForm = 'bolt';
  let timing: TimingBar | null = null;
  let legendPending = false;

  // 各页签的本地选择状态
  let pillSel: PillId = PILLS[0].id;
  let forgeWeapon: WeaponId = WEAPONS[0].id;
  let forgeHits: number[] = [];
  let taliSel: TalismanId = TALISMANS[0].id;
  let taliInput: string[] = [];

  const tabsEl = el('div', { className: 'arts-tabs' });
  const bodyEl = el('div', { className: 'arts-body', attrs: { id: 'arts-body' } });
  const messageEl = el('div', { className: 'arts-message', attrs: { id: 'arts-message' } });
  const root = el('div', { className: 'modal-backdrop' }, [
    el('div', { className: 'modal arts-modal', attrs: { id: 'arts-modal' } }, [
      el('div', { className: 'modal-title', text: '百艺工坊' }),
      tabsEl,
      bodyEl,
      messageEl,
      el('div', { className: 'modal-actions' }, [
        button('关闭', 'btn btn-small btn-ghost', () => opts.onClose(), { id: 'btn-arts-close' }),
      ]),
    ]),
  ]);

  const teardownTiming = (): void => {
    if (timing) {
      timing.destroy();
      timing = null;
    }
  };

  const report = (text: string): void => {
    message = text;
    opts.onChange(text);
    render();
  };

  const makeHead = (text: string): HTMLElement => el('div', { className: 'arts-section-title', text });

  const makeCard = (active = false): HTMLDivElement => el('div', { className: `arts-card${active ? ' active' : ''}` });
  const addIcon = (card: HTMLDivElement, file: string, alt: string): void => {
    const img = document.createElement('img');
    img.className = 'arts-card-icon';
    img.src = `/assets/gen/${file}.png`;
    img.alt = alt;
    img.loading = 'lazy';
    card.appendChild(img);
  };

  // ---------- 炼丹 ----------
  function renderAlchemy(): void {
    bodyEl.appendChild(makeHead('丹炉 · 选丹方后落火，指针越贴近金线品质越高'));
    for (const pill of PILLS) {
      const card = makeCard(pill.id === pillSel);
      addIcon(card, 'icon_pill', pill.name);
      card.appendChild(el('div', { className: 'arts-card-name', text: pill.name }));
      card.appendChild(el('div', { className: 'arts-card-desc', text: pill.desc }));
      card.appendChild(
        el('div', {
          className: `arts-card-need${hasAll(state, pill.need) ? '' : ' short'}`,
          text: `需：${needText(pill.need)}`,
        }),
      );
      card.appendChild(
        button(pill.id === pillSel ? '已选' : '选择', 'btn btn-small', () => {
          pillSel = pill.id;
          render();
        }, { id: `arts-pill-${pill.id}` }),
      );
      bodyEl.appendChild(card);
    }
    const need = PILLS.find((p) => p.id === pillSel)!;
    const bar = createTimingBar();
    timing?.destroy();
    timing = bar;
    const stopBtn = button('落火', 'btn btn-small btn-primary', () => {
      const t = timing?.stop();
      if (t === null || t === undefined) return;
      const res = alchemyAttempt(state, pillSel, t);
      teardownTiming();
      report(res.msg);
    }, { id: 'btn-alchemy-strike' });
    stopBtn.disabled = !hasAll(state, need.need);
    bodyEl.appendChild(el('div', { className: 'arts-action-row' }, [bar.el, stopBtn]));
    bar.arm();
  }

  // ---------- 炼器 ----------
  function renderForge(): void {
    bodyEl.appendChild(makeHead('锻台 · 选图谱后连落三锤，锤点越稳品质越高'));
    for (const w of WEAPONS) {
      const card = makeCard(w.id === forgeWeapon);
      addIcon(card, 'icon_sword', w.name);
      card.appendChild(el('div', { className: 'arts-card-name', text: w.name }));
      card.appendChild(el('div', { className: 'arts-card-desc', text: w.desc }));
      card.appendChild(
        el('div', {
          className: `arts-card-need${hasAll(state, w.need) ? '' : ' short'}`,
          text: `需：${needText(w.need)}（中品攻击 +${w.bonus}）`,
        }),
      );
      card.appendChild(
        button(w.id === forgeWeapon ? '已选' : '选择', 'btn btn-small', () => {
          forgeWeapon = w.id;
          forgeHits = [];
          render();
        }, { id: `arts-weapon-${w.id}` }),
      );
      bodyEl.appendChild(card);
    }
    const w = WEAPONS.find((x) => x.id === forgeWeapon)!;
    const bar = createTimingBar();
    timing?.destroy();
    timing = bar;
    const strike = button('落锤', 'btn btn-small btn-primary', () => {
      const t = timing?.stop();
      if (t === null || t === undefined) return;
      forgeHits.push(t);
      if (forgeHits.length < 3) {
        report(`落锤 ${forgeHits.length}/3`);
        return;
      }
      const res = forgeAttempt(state, forgeWeapon, forgeHits);
      forgeHits = [];
      teardownTiming();
      report(res.msg);
    }, { id: 'btn-forge-strike' });
    strike.disabled = !hasAll(state, w.need);
    bodyEl.appendChild(el('div', { className: 'arts-action-row' }, [bar.el, strike]));
    bodyEl.appendChild(
      el('div', {
        className: 'arts-pips',
        attrs: { id: 'forge-pips' },
        text: `落锤 ${forgeHits.length}/3：${forgeHits.map((h) => h.toFixed(2)).join(' · ') || '—'}`,
      }),
    );
    bodyEl.appendChild(
      el('div', {
        className: 'hint',
        text: state.arts.weapon
          ? `当前法宝：${QUALITY_LABEL[state.arts.weapon.quality]}${state.arts.weapon.name}（攻击 +${weaponAttackBonus(state)}）`
          : '尚未拥有法宝。',
      }),
    );
    bar.arm();
  }

  // ---------- 符箓 ----------
  function renderTalisman(): void {
    bodyEl.appendChild(makeHead('符台 · 依笔序点出三道符文；错序灵纸自燃'));
    for (const t of TALISMANS) {
      const count = talismanCount(state, t.id);
      const card = makeCard(t.id === taliSel);
      addIcon(card, 'icon_talisman', t.name);
      card.appendChild(el('div', { className: 'arts-card-name', text: `${t.name}　持有 ${count}` }));
      card.appendChild(el('div', { className: 'arts-card-desc', text: t.desc }));
      card.appendChild(
        el('div', {
          className: `arts-card-need${hasAll(state, t.need) ? '' : ' short'}`,
          text: `需：${needText(t.need)}`,
        }),
      );
      card.appendChild(
        button(t.id === taliSel ? '已选' : '选择', 'btn btn-small', () => {
          taliSel = t.id;
          taliInput = [];
          render();
        }, { id: `arts-tali-${t.id}` }),
      );
      bodyEl.appendChild(card);
    }
    const def = TALISMANS.find((t) => t.id === taliSel)!;
    bodyEl.appendChild(el('div', { className: 'hint', text: `笔序：共 ${def.runes.length} 笔，点满三道符文后画符。` }));
    bodyEl.appendChild(
      el('div', {
        className: 'arts-rune-seq',
        attrs: { id: 'arts-rune-seq' },
        text: `已落笔：${taliInput.length > 0 ? taliInput.join(' · ') : '（尚未落笔）'}`,
      }),
    );
    const runesRow = el('div', { className: 'arts-runes' });
    for (const r of RUNE_SET) {
      runesRow.appendChild(
        button(r, 'btn btn-small rune-btn', () => {
          if (taliInput.length >= 3) return;
          taliInput.push(r);
          render();
        }, { id: `rune-${r}` }),
      );
    }
    const confirm = button('画符', 'btn btn-small btn-primary', () => {
      const res = talismanAttempt(state, taliSel, taliInput);
      taliInput = [];
      report(res.msg);
    }, { id: 'btn-talisman-confirm' });
    confirm.disabled = taliInput.length !== 3 || !hasAll(state, def.need);
    const reset = button('重落笔', 'btn btn-small btn-ghost', () => {
      taliInput = [];
      render();
    }, { id: 'btn-talisman-reset' });
    bodyEl.appendChild(runesRow);
    bodyEl.appendChild(el('div', { className: 'arts-action-row' }, [confirm, reset]));
  }

  // ---------- 阵法 ----------
  function renderFormation(): void {
    bodyEl.appendChild(makeHead('阵眼 · 同一时间只能布下一座阵法'));
    for (const f of FORMATIONS) {
      const active = state.arts.formation === f.id;
      const card = makeCard(active);
      addIcon(card, 'rune_array', f.name);
      card.appendChild(el('div', { className: 'arts-card-name', text: `${f.name}${active ? '（生效中）' : ''}` }));
      card.appendChild(el('div', { className: 'arts-card-desc', text: f.desc }));
      card.appendChild(el('div', { className: 'arts-card-need', text: `需：灵晶×${f.crystals}、灵石×${f.stones}` }));
      if (active) {
        card.appendChild(
          button('撤阵', 'btn btn-small btn-ghost', () => {
            clearFormation(state);
            report(`已撤去「${f.name}」`);
          }, { id: `btn-formation-clear-${f.id}` }),
        );
      } else {
        const can = itemCount(state, 'crystal') >= f.crystals && state.character.spiritStones >= f.stones;
        const btn = button('布下', 'btn btn-small btn-primary', () => {
          const res = setFormation(state, f.id as FormationId);
          report(res.msg);
        }, { id: `btn-formation-set-${f.id}` });
        btn.disabled = !can;
        card.appendChild(btn);
      }
      bodyEl.appendChild(card);
    }
  }

  // ---------- 御兽 ----------
  function renderBeast(): void {
    bodyEl.appendChild(makeHead('灵兽栏 · 击倒妖兽获得妖丹，方可尝试驯服'));
    const beast = state.arts.beast;
    if (beast) {
      const def = BEAST_DEFS[beast.kind];
      const card = makeCard(true);
      if (beast.kind === 'wolf' || beast.kind === 'tiger') addIcon(card, `beast_${beast.kind}`, beast.name);
      card.appendChild(
        el('div', {
          className: 'arts-card-name',
          text: `${beast.name}${beast.evolved ? '（已进化）' : ''} · 亲密度 ${beast.intimacy}/${BEAST_MAX_INTIMACY}`,
        }),
      );
      card.appendChild(
        el('div', {
          className: 'arts-card-desc',
          text: `${beast.evolved ? def.evolution.desc : BEAST_BASE[beast.kind].desc}战斗中随主攻击，攻击 +${beastAttackTotal(state)}。`,
        }),
      );
      const skillText = beastSkillText(beast);
      if (skillText) {
        card.appendChild(el('div', { className: 'arts-card-need', text: `兽技 · ${skillText}` }));
      }
      card.appendChild(
        el('div', {
          className: 'arts-card-desc beast-legend',
          text: beast.legend ? `传说：${beast.legend}` : '传说：尚未求取，可请高人赐名并述其来历。',
        }),
      );
      const feedRow = el('div', { className: 'arts-rune-row' });
      const feedItems: ItemId[] = ['herb_dew', 'herb_fire'];
      for (const item of feedItems) {
        const b = button(`喂${ITEM_DEFS[item].name}（${itemCount(state, item)}）`, 'btn btn-small', () => {
          const res = feedBeast(state, item);
          report(res.msg);
        }, { id: `btn-beast-feed-${item}` });
        b.disabled = itemCount(state, item) < 1 || beast.intimacy >= BEAST_MAX_INTIMACY;
        feedRow.appendChild(b);
      }
      card.appendChild(feedRow);

      // 进化
      const evo = def.evolution;
      card.appendChild(
        el('div', {
          className: 'arts-card-need',
          text: `进化需：${evo.materials.map((m) => `${ITEM_DEFS[m.id].name}×${m.count}`).join('、')} · 灵石 ${evo.stones}`,
        }),
      );
      const evoRow = el('div', { className: 'arts-rune-row' });
      const evoBtn = button(
        beast.evolved ? '已至最终形态' : `进化为「${evo.name}」`,
        'btn btn-small btn-primary',
        () => {
          const res = evolveBeast(state);
          report(res.msg);
        },
        { id: 'btn-beast-evolve' },
      );
      evoBtn.disabled = !beastEvolutionCheck(state).ok;
      evoRow.appendChild(evoBtn);
      card.appendChild(evoRow);
      card.appendChild(
        el('div', { className: 'hint', attrs: { id: 'beast-evolve-hint' }, text: beastEvolutionCheck(state).hint }),
      );

      // AI 赐名与传说
      if (opts.onRequestLegend) {
        const legendBtn = button(
          legendPending ? '求取中…' : '请高人赐名',
          'btn btn-small',
          () => {
            if (legendPending || !state.arts.beast) return;
            legendPending = true;
            render();
            void opts.onRequestLegend!(state.arts.beast).then((res) => {
              legendPending = false;
              if (res) {
                const target = state.arts.beast;
                if (target) {
                  target.name = res.name;
                  target.legend = res.legend;
                  const inStable = state.arts.stable.find((b) => b.kind === target.kind);
                  if (inStable) {
                    inStable.name = res.name;
                    inStable.legend = res.legend;
                  }
                }
                report(`灵兽得名「${res.name}」。`);
              } else {
                render();
              }
            });
          },
          { id: 'btn-beast-legend' },
        );
        legendBtn.disabled = legendPending;
        card.appendChild(legendBtn);
      }
      bodyEl.appendChild(card);
    } else {
      bodyEl.appendChild(el('div', { className: 'hint', text: '身边尚无灵兽随行。' }));
    }

    // 兽栏
    const stable = beastStable(state);
    const stableList = stable.filter((b) => b !== state.arts.beast);
    if (stable.length > 0) {
      bodyEl.appendChild(el('div', { className: 'arts-sub', text: `兽栏（${stable.length}/${BEAST_KINDS.length}） · 可随时切换出战` }));
      for (const b of stableList) {
        const card = makeCard();
        if (b.kind === 'wolf' || b.kind === 'tiger') addIcon(card, `beast_${b.kind}`, b.name);
        card.appendChild(
          el('div', {
            className: 'arts-card-name',
            text: `${b.name}${b.evolved ? '（已进化）' : ''} · 亲密度 ${b.intimacy}/${BEAST_MAX_INTIMACY}`,
          }),
        );
        card.appendChild(el('div', { className: 'arts-card-desc', text: beastSkillText(b) }));
        card.appendChild(
          button('换出战', 'btn btn-small', () => {
            const res = switchBeast(state, b.kind);
            report(res.msg);
          }, { id: `btn-beast-switch-${b.kind}` }),
        );
        bodyEl.appendChild(card);
      }
    }

    bodyEl.appendChild(
      el('div', { className: 'arts-sub', text: `可驯候选：${state.arts.candidates.length}/${BEAST_MAX_CANDIDATES}` }),
    );
    if (state.arts.candidates.length === 0) {
      bodyEl.appendChild(el('div', { className: 'hint', text: '在妖穴、灵脉、遗迹击败妖兽后，此处会出现可驯候选。' }));
    }
    for (const kind of state.arts.candidates) {
      const card = makeCard();
      card.appendChild(el('div', { className: 'arts-card-name', text: BEAST_NAMES[kind] }));
      card.appendChild(el('div', { className: 'arts-card-desc', text: BEAST_BASE[kind].desc }));
      card.appendChild(
        el('div', { className: 'arts-card-need short', text: `驯服需：妖丹×1（持有 ${itemCount(state, 'core')}）` }),
      );
      const btn = button('驯服', 'btn btn-small btn-primary', () => {
        // 驯兽掷骰用独立随机源，不扰动世界探索的随机序列
        const res = tameBeast(state, kind, createRng(((Date.now() ^ (state.playTimeMs * 131)) >>> 0) || 1));
        report(res.msg);
      }, { id: `btn-beast-tame-${kind}` });
      btn.disabled = itemCount(state, 'core') < 1;
      card.appendChild(btn);
      bodyEl.appendChild(card);
    }
    bodyEl.appendChild(
      el('div', {
        className: 'hint',
        text: `图鉴：${state.arts.tamed.length > 0 ? state.arts.tamed.map((k) => BEAST_NAMES[k]).join('、') : '尚未驯服任何灵兽'}。灵兽会随主出战，亲密度越高攻击越强，兽技战斗中自动施展。`,
      }),
    );
  }

  // ---------- 背包 ----------
  function renderBag(): void {
    bodyEl.appendChild(makeHead('行囊 · 材料、丹药与符箓'));
    const inv = state.inventory ?? {};
    const keys = Object.keys(inv).filter((k) => (inv[k] ?? 0) > 0);
    if (keys.length === 0) {
      bodyEl.appendChild(el('div', { className: 'hint', text: '行囊空空，去灵田、矿脉或妖兽巢穴采集吧。' }));
      return;
    }
    const list = el('div', { className: 'arts-bag' });
    for (const key of keys) {
      const row = el('div', { className: 'arts-bag-row', attrs: { 'data-item': key } }, [
        el('span', { className: 'arts-bag-name', text: inventoryLabel(key) }),
        el('span', { className: 'arts-bag-count', text: `×${inv[key]}` }),
      ]);
      if (key.startsWith('pill_')) {
        row.appendChild(
          button('服用', 'btn btn-small', () => {
            const res = usePill(state, key);
            report(res.msg);
          }, { id: `btn-use-${key}` }),
        );
      }
      list.appendChild(row);
    }
    bodyEl.appendChild(list);
    const mats = ITEM_IDS.filter((id) => (inv[id] ?? 0) > 0);
    if (mats.length > 0) {
      bodyEl.appendChild(el('div', { className: 'hint', text: mats.map((id) => `${ITEM_DEFS[id].name}×${inv[id]}`).join('、') }));
    }
  }


  // ---------- 自创术法 ----------
  function renderCustomSpells(): void {
    const list = ensureCustomSpells(state);
    if (list.length > 0) {
      const owned = el('div', { className: 'arts-list' });
      for (const sp of list) {
        const form = customSpellFormDef(sp.form);
        owned.appendChild(
          el('div', { className: 'arts-card custom-owned' }, [
            el('div', { className: 'arts-card-title', text: `${sp.name}（槽 ${sp.id === 'custom1' ? '7' : '8'}）` }),
            el('div', { className: 'hint', text: `${ELEMENTS[sp.element].name}行 · ${form.name}形态 · ${form.desc}` }),
            button('忘却此门', 'btn btn-small', () => {
              const res = forgetCustomSpell(state, sp.id);
              message = res.msg;
              if (res.ok) opts.onChange(res.msg);
              render();
            }, { id: `btn-custom-forget-${sp.id}` }),
          ]),
        );
      }
      bodyEl.appendChild(owned);
    }
    if (list.length >= MAX_CUSTOM_SPELLS) {
      bodyEl.appendChild(el('div', { className: 'hint', text: `自创术法槽已满（最多 ${MAX_CUSTOM_SPELLS} 门），忘却一门后可再悟新法。` }));
      return;
    }
    const formEl = el('div', { className: 'custom-form' });
    const nameInput = el('input', {
      className: 'arts-input',
      attrs: { id: 'input-custom-name', maxlength: '12', placeholder: '术法名号（留空自动命名）' },
    });
    formEl.appendChild(el('div', { className: 'hint', text: '悟创自创术法：择五行（决定连携与元素状态）、择形态（决定伤害与耗灵），耗灵石与对应灵材。' }));
    formEl.appendChild(el('div', { className: 'hint', text: '术法名号' }));
    formEl.appendChild(nameInput);
    const elRow = el('div', { className: 'custom-row' });
    for (const elId of ['metal', 'wood', 'water', 'fire', 'earth'] as Element[]) {
      elRow.appendChild(button(ELEMENTS[elId].name, `btn btn-small${customElement === elId ? ' btn-primary' : ''}`, () => {
        customElement = elId;
        render();
      }, { id: `btn-custom-el-${elId}` }));
    }
    formEl.appendChild(elRow);
    const formRow = el('div', { className: 'custom-row' });
    for (const f of CUSTOM_SPELL_FORMS) {
      formRow.appendChild(button(`${f.name} · ${f.desc}`, `btn btn-small${customForm === f.id ? ' btn-primary' : ''}`, () => {
        customForm = f.id;
        render();
      }, { id: `btn-custom-form-${f.id}` }));
    }
    formEl.appendChild(formRow);
    const materialId = CUSTOM_MATERIAL[customElement];
    const materialName = (ITEM_DEFS as Record<string, { name: string }>)[materialId]?.name ?? materialId;
    const ownedCount = state.inventory?.[materialId] ?? 0;
    formEl.appendChild(el('div', {
      className: 'hint',
      text: `悟创需灵石 ${CUSTOM_SPELL_STONE_COST} + ${materialName}×${CUSTOM_SPELL_MATERIAL_COST}（现有 ×${ownedCount}），灵石现有 ${state.character.spiritStones}。`,
    }));
    formEl.appendChild(button('悟创术法', 'btn btn-primary', () => {
      const res = createCustomSpell(state, nameInput.value, customElement, customForm);
      message = res.msg;
      if (res.ok) opts.onChange(res.msg);
      render();
    }, { id: 'btn-custom-create' }));
    bodyEl.appendChild(formEl);
  }

  function render(): void {
    teardownTiming();
    while (tabsEl.firstChild) tabsEl.removeChild(tabsEl.firstChild);
    for (const t of TABS) {
      tabsEl.appendChild(
        button(t.label, `arts-tab${t.id === activeTab ? ' active' : ''}`, () => {
          activeTab = t.id;
          message = '';
          render();
        }, { id: `arts-tab-${t.id}` }),
      );
    }
    while (bodyEl.firstChild) bodyEl.removeChild(bodyEl.firstChild);
    switch (activeTab) {
      case 'alchemy':
        renderAlchemy();
        break;
      case 'forge':
        renderForge();
        break;
      case 'talisman':
        renderTalisman();
        break;
      case 'formation':
        renderFormation();
        break;
      case 'beast':
        renderBeast();
        break;
      case 'custom':
        renderCustomSpells();
        break;
      case 'bag':
        renderBag();
        break;
    }
    messageEl.textContent = message;
  }

  render();

  return {
    root,
    destroy: () => {
      teardownTiming();
    },
  };
}
