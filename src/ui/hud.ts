// 万劫问仙 · 游戏内 HUD（气血/灵力/修为、技能栏、见闻录、小地图、提示）
import { ELEMENTS, REALMS, lifespanFor, realmName } from '../core/constants';
import { breakthroughStatus } from '../core/breakthrough';
import { difficultyLabel } from '../core/difficulty';
import { isPigHidden } from '../core/golden';
import type { GameState } from '../core/types';
import type { CombatState, SkillDef, SkillId } from '../core/combat';
import { BIOME_DEFS, POI_DEFS, biomeAt, biomeName, type World } from '../world/world';
import { button, createBar, el, setBar } from './dom';

export interface HudHandlers {
  onSkill(id: SkillId): void;
  onBasic(): void;
  onDodge(): void;
  onOpenMap(): void;
  onArts(): void;
  onBreakthrough(): void;
  onGoldenFinger(): void;
  onSeclusion(): void;
  onCave(): void;
  onCodex(): void;
  onReincarnation(): void;
  onSettings(): void;
  onLogs(): void;
  onAssets(): void;
  onSave(): void;
}

export interface HudOptions {
  root: HTMLElement;
  world: World;
  skills: SkillDef[];
  handlers: HudHandlers;
}

export interface HudInfo {
  location: string;
  prompt: string | null;
  combat: CombatState;
  dodgeCooldown: number;
}

export interface Hud {
  root: HTMLDivElement;
  update(state: GameState, info: HudInfo): void;
  setError(message: string | null): void;
  showCombo(name: string, desc: string): void;
  destroy(): void;
}

function hexCss(n: number): string {
  return `#${n.toString(16).padStart(6, '0')}`;
}

/** 小地图：地形 + 迷雾 + 地标 + 玩家位置 */
export function drawMinimap(canvas: HTMLCanvasElement, world: World, state: GameState): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  const cw = W / world.width;
  const ch = H / world.height;
  for (let y = 0; y < world.height; y++) {
    for (let x = 0; x < world.width; x++) {
      const b = biomeAt(world, x, y);
      ctx.fillStyle = hexCss(BIOME_DEFS[b].color);
      ctx.fillRect(x * cw, y * ch, cw + 0.5, ch + 0.5);
    }
  }
  // 未探索区域覆以迷雾
  ctx.fillStyle = 'rgba(6, 8, 14, 0.72)';
  for (let y = 0; y < world.height; y++) {
    for (let x = 0; x < world.width; x++) {
      if (!world.explored[y * world.width + x]) ctx.fillRect(x * cw, y * ch, cw + 0.5, ch + 0.5);
    }
  }
  // 地标
  for (const poi of world.pois) {
    const discovered = state.discoveredPoiIds.includes(poi.id);
    const visited = state.visitedPoiIds.includes(poi.id);
    ctx.beginPath();
    ctx.arc((poi.x + 0.5) * cw, (poi.y + 0.5) * ch, discovered ? 3 : 2, 0, Math.PI * 2);
    ctx.fillStyle = discovered ? hexCss(POI_DEFS[poi.kind].color) : 'rgba(220, 214, 200, 0.55)';
    ctx.fill();
    if (visited) {
      ctx.strokeStyle = '#f5d27a';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  // 玩家
  const px = (state.position.x / world.width) * W;
  const py = (state.position.y / world.height) * H;
  ctx.beginPath();
  ctx.arc(px, py, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#1a1208';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

export function createHud(opts: HudOptions): Hud {
  const { world, skills, handlers } = opts;

  // ----- 左上：角色状态 -----
  const nameEl = el('div', { className: 'hud-name', attrs: { id: 'hud-name' } });
  const portrait = document.createElement('img');
  portrait.className = 'hud-portrait';
  portrait.src = '/assets/gen/portrait_hero.png';
  portrait.alt = '主角';
  const realmEl = el('div', { className: 'hud-realm', attrs: { id: 'hud-realm' } });
  const hp = createBar('bar');
  hp.fill.classList.add('bar-fill', 'bar-hp-fill');
  hp.fill.id = 'hud-hp-fill';
  const hpValue = el('span', { className: 'bar-value', attrs: { id: 'hud-hp-value' } });
  const mp = createBar('bar');
  mp.fill.classList.add('bar-fill', 'bar-mp-fill');
  mp.fill.id = 'hud-mp-fill';
  const mpValue = el('span', { className: 'bar-value', attrs: { id: 'hud-mp-value' } });
  const cult = createBar('bar');
  cult.fill.classList.add('bar-fill', 'bar-cult-fill');
  cult.fill.id = 'hud-cult-fill';
  const cultValue = el('span', { className: 'bar-value', attrs: { id: 'hud-cult-value' } });
  const stonesEl = el('span', { attrs: { id: 'hud-stones' } });
  const karmaEl = el('span', { attrs: { id: 'hud-karma' } });
  // 位置提示放在角色面板内，避免与右上功能按钮重叠
  const locationEl = el('div', { className: 'hud-hint', attrs: { id: 'hud-location', text: '……' } });

  const topLeft = el('div', { className: 'hud-top-left' }, [
    el('div', { className: 'hud-head' }, [portrait, el('div', { className: 'hud-head-text' }, [nameEl, realmEl])]),
    el('div', { className: 'bar-row' }, [el('span', { className: 'bar-label', text: '气血' }), hp.root, hpValue]),
    el('div', { className: 'bar-row' }, [el('span', { className: 'bar-label', text: '灵力' }), mp.root, mpValue]),
    el('div', { className: 'bar-row' }, [el('span', { className: 'bar-label', text: '修为' }), cult.root, cultValue]),
    el('div', { className: 'hud-stones' }, [stonesEl, karmaEl]),
    locationEl,
  ]);

  // ----- 顶部：通用提示 -----
  const errorBanner = el('div', { className: 'error-box hud-error-banner', attrs: { id: 'ai-error-banner' } });
  errorBanner.style.display = 'none';

  // ----- 右上：功能按钮 -----
  const breakthroughBtn = button('破境', 'btn btn-small', () => handlers.onBreakthrough(), { id: 'btn-breakthrough' });
  const topRight = el('div', { className: 'hud-top-right' }, [
    breakthroughBtn,
    button('闭关', 'btn btn-small', () => handlers.onSeclusion(), { id: 'btn-seclusion' }),
    button('洞府', 'btn btn-small', () => handlers.onCave(), { id: 'btn-cave' }),
    button('百艺', 'btn btn-small', () => handlers.onArts(), { id: 'btn-arts' }),
    button('金手指', 'btn btn-small', () => handlers.onGoldenFinger(), { id: 'btn-golden-finger' }),
    button('图鉴', 'btn btn-small', () => handlers.onCodex(), { id: 'btn-codex' }),
    button('轮回', 'btn btn-small', () => handlers.onReincarnation(), { id: 'btn-reincarnation' }),
    button('世界地图', 'btn btn-small', () => handlers.onOpenMap(), { id: 'btn-world-map' }),
    button('天机设置', 'btn btn-small', () => handlers.onSettings(), { id: 'btn-settings' }),
    button('AI 日志', 'btn btn-small', () => handlers.onLogs(), { id: 'btn-logs' }),
    button('美术', 'btn btn-small', () => handlers.onAssets(), { id: 'btn-assets' }),
    button('存档', 'btn btn-small btn-ghost', () => handlers.onSave(), { id: 'btn-save' }),
  ]);

  // ----- 交互提示 / 战斗横幅 -----
  const interactEl = el('div', { className: 'hud-interact', attrs: { id: 'interact-prompt' } });
  interactEl.style.display = 'none';
  const combatBanner = el('div', { className: 'combat-banner', attrs: { id: 'combat-banner' } });
  combatBanner.style.display = 'none';
  const bossBarEl = el('div', { className: 'boss-bar', attrs: { id: 'boss-bar' } }, [
    el('div', { className: 'boss-bar-name', attrs: { id: 'boss-bar-name' } }),
    el('div', { className: 'boss-bar-track' }, [el('div', { className: 'boss-bar-fill', attrs: { id: 'boss-bar-fill' } })]),
  ]);
  bossBarEl.style.display = 'none';
  const bossBarNameEl = bossBarEl.querySelector('#boss-bar-name') as HTMLElement;
  const bossBarFillEl = bossBarEl.querySelector('#boss-bar-fill') as HTMLElement;

  // ----- 技能栏 -----
  const skillButtons = new Map<string, { btn: HTMLButtonElement; cd: HTMLDivElement }>();
  function makeSlot(
    id: string,
    keyLabel: string,
    name: string,
    sub: string,
    cls: string,
    onClick: () => void,
  ): HTMLButtonElement {
    const cd = el('div', { className: 'skill-cd' });
    cd.style.display = 'none';
    const btn = el('button', { className: `skill-slot ${cls}`, attrs: { id, type: 'button', title: sub } }, [
      el('span', { className: 'skill-key', text: keyLabel }),
      el('span', { className: 'skill-name', text: name }),
      el('span', { className: 'skill-mp', text: sub }),
      cd,
    ]);
    btn.addEventListener('click', onClick);
    skillButtons.set(id, { btn, cd });
    return btn;
  }

  const skillBar = el('div', { className: 'skill-bar' }, [
    makeSlot('skill-basic', '左键', '普攻', '近身点击', 'skill-basic', () => handlers.onBasic()),
    ...skills.map((s) =>
      makeSlot(`skill-${s.id}`, s.key, s.name, s.mpCost > 0 ? `灵力 ${s.mpCost}` : '无耗', `skill-${s.id}`, () =>
        handlers.onSkill(s.id),
      ),
    ),
    makeSlot('skill-dodge', '空格', '闪避', 'Shift/空格', 'skill-dodge', () => handlers.onDodge()),
  ]);
  // 剑意条（战斗时显示）：满 100 可释放「剑意·破军」
  const swordIntentFill = el('div', { className: 'sword-intent-fill' });
  const swordIntentText = el('div', { className: 'sword-intent-text', attrs: { id: 'sword-intent-text' } });
  const swordIntentEl = el('div', { className: 'sword-intent-wrap', attrs: { id: 'sword-intent' } }, [
    swordIntentText,
    el('div', { className: 'sword-intent-bar' }, [swordIntentFill]),
  ]);
  const comboToast = el('div', { className: 'combo-toast', attrs: { id: 'combo-toast' } });
  opts.root.appendChild(comboToast);

  // ----- 见闻录 -----
  const journalLines = el('div', { attrs: { id: 'hud-journal-lines' } });
  const journal = el('div', { className: 'hud-journal', attrs: { id: 'hud-journal' } }, [
    el('div', { className: 'hud-journal-title', text: '见闻录' }),
    journalLines,
  ]);

  // ----- 小地图 -----
  const minimapCanvas = el('canvas', {
    className: 'minimap-canvas',
    attrs: { id: 'minimap', width: 170, height: 170 },
  });
  const minimapCaption = el('div', { className: 'minimap-caption', attrs: { id: 'minimap-caption' } });
  const minimapWrap = el('div', { className: 'minimap-wrap' }, [minimapCanvas, minimapCaption]);

  const root = el('div', { className: 'hud', attrs: { id: 'hud' } }, [
    topLeft,
    topRight,
    errorBanner,
    combatBanner,
    interactEl,
    skillBar,
    swordIntentEl,
    journal,
    minimapWrap,
  ]);
  root.appendChild(bossBarEl);
  opts.root.appendChild(root);

  let lastMinimapAt = 0;
  let lastJournalSignature = '';

  function update(state: GameState, info: HudInfo): void {
    const c = state.character;
    nameEl.textContent = c.name;
    const bt = breakthroughStatus(state);
    realmEl.textContent = `${realmName(c.realmIndex)} · ${c.age} 岁 · 寿元 ${lifespanFor(c.realmIndex)} · ${ELEMENTS[c.element].name}行 · ${c.spiritRoot} · ${difficultyLabel(state.difficulty)}${isPigHidden(state) ? ' · 藏锋' : ''}${bt.ready ? ' · 修为圆满' : ''}`;
    breakthroughBtn.classList.toggle('btn-primary', bt.ready);
    breakthroughBtn.classList.toggle('breakthrough-ready', bt.ready);
    breakthroughBtn.textContent = bt.ready ? (bt.needsTribulation ? '渡劫' : '破境') : '破境';
    setBar(hp.fill, c.hp, c.maxHp);
    hpValue.textContent = `${c.hp}/${c.maxHp}`;
    setBar(mp.fill, c.mp, c.maxMp);
    mpValue.textContent = `${c.mp}/${c.maxMp}`;
    const need = REALMS[Math.min(c.realmIndex, REALMS.length - 1)].cultivationNeeded;
    setBar(cult.fill, c.cultivation, need);
    cultValue.textContent = `${c.cultivation}/${need}`;
    stonesEl.textContent = `灵石 ${c.spiritStones}`;
    karmaEl.textContent = `因果 ${c.karma}`;

    locationEl.textContent = info.location;

    // 见闻录（最近 4 条）
    const recent = state.journal.slice(-4).reverse();
    const sig = recent.map((j) => j.id).join(',');
    if (sig !== lastJournalSignature) {
      lastJournalSignature = sig;
      while (journalLines.firstChild) journalLines.removeChild(journalLines.firstChild);
      if (recent.length === 0) {
        journalLines.appendChild(el('div', { className: 'hud-journal-line', text: '初入此界，尚无见闻。' }));
      } else {
        for (const j of recent) {
          journalLines.appendChild(el('div', { className: 'hud-journal-line', text: `· ${j.title}：${j.text}` }));
        }
      }
    }

    // 技能冷却
    const combat = info.combat;
    const spellIds: SkillId[] = ['spell', 'sword', 'talisman', 'heal', 'swordIntent', 'swordFly'];
    for (const id of spellIds) {
      const slot = skillButtons.get(`skill-${id}`);
      if (!slot) continue;
      const cd = combat.cooldowns[id];
      if (cd > 0.05) {
        slot.cd.style.display = '';
        slot.cd.textContent = cd.toFixed(1);
      } else {
        slot.cd.style.display = 'none';
      }
      const def = skills.find((s) => s.id === id);
      let empty = !!def && c.mp < def.mpCost && cd <= 0.05;
      if (id === 'swordIntent' && combat.sword.intent < 100) empty = true;
      slot.btn.classList.toggle('empty', empty);
    }
    // 魔君血条
    const bossEnemy = info.combat.enemies.find((e) => e.boss && e.alive);
    if (bossEnemy) {
      bossBarEl.style.display = '';
      bossBarEl.classList.toggle('enraged', (bossEnemy.enrageTier ?? 0) >= 1);
      bossBarNameEl.textContent = bossEnemy.name;
      bossBarFillEl.style.width = `${Math.max(0, Math.min(100, (bossEnemy.hp / Math.max(1, bossEnemy.maxHp)) * 100))}%`;
    } else {
      bossBarEl.style.display = 'none';
      bossBarEl.classList.remove('enraged');
    }
    // 剑意条
    const intentPct = Math.max(0, Math.min(100, combat.sword.intent));
    swordIntentFill.style.width = `${intentPct}%`;
    swordIntentText.textContent = `剑意 ${Math.round(intentPct)}/100${intentPct >= 100 ? ' · 可放「剑意·破军」(5)' : ''}`;
    swordIntentEl.classList.toggle('full', intentPct >= 100);
    swordIntentEl.style.display = combat.active ? '' : 'none';
    const basicSlot = skillButtons.get('skill-basic');
    if (basicSlot) {
      if (combat.basicCooldown > 0.05) {
        basicSlot.cd.style.display = '';
        basicSlot.cd.textContent = '';
      } else {
        basicSlot.cd.style.display = 'none';
      }
    }
    const dodgeSlot = skillButtons.get('skill-dodge');
    if (dodgeSlot) {
      if (info.dodgeCooldown > 0.05) {
        dodgeSlot.cd.style.display = '';
        dodgeSlot.cd.textContent = info.dodgeCooldown.toFixed(1);
      } else {
        dodgeSlot.cd.style.display = 'none';
      }
    }

    // 交互提示
    if (info.prompt) {
      interactEl.style.display = '';
      interactEl.textContent = info.prompt;
    } else {
      interactEl.style.display = 'none';
    }

    // 战斗横幅
    if (combat.active) {
      const alive = combat.enemies.filter((e) => e.alive);
      combatBanner.style.display = '';
      combatBanner.textContent = `⚔ 战斗中 · 余敌 ${alive.length}（${alive.map((e) => e.name).join('、')}）· 已击倒 ${combat.enemiesDefeated}`;
    } else {
      combatBanner.style.display = 'none';
    }

    // 小地图（约 2.5 次/秒）
    const now = performance.now();
    if (now - lastMinimapAt > 400) {
      lastMinimapAt = now;
      drawMinimap(minimapCanvas, world, state);
      const bx = Math.max(0, Math.min(world.width - 1, Math.floor(state.position.x)));
      const by = Math.max(0, Math.min(world.height - 1, Math.floor(state.position.y)));
      minimapCaption.textContent = `${biomeName(biomeAt(world, bx, by))} · (${bx}, ${by})`;
    }
  }

  function setError(message: string | null): void {
    if (!message) {
      errorBanner.style.display = 'none';
      errorBanner.textContent = '';
      return;
    }
    errorBanner.style.display = '';
    errorBanner.textContent = message;
  }

  let comboTimer = 0;
  /** 显示五行连携横幅（约 2 秒） */
  function showCombo(name: string, desc: string): void {
    comboToast.textContent = `✦ ${name} · ${desc}`;
    comboToast.classList.add('show');
    window.clearTimeout(comboTimer);
    comboTimer = window.setTimeout(() => comboToast.classList.remove('show'), 2000);
  }

  return {
    root,
    update,
    setError,
    showCombo,
    destroy: () => {
      window.clearTimeout(comboTimer);
      root.remove();
    },
  };
}
