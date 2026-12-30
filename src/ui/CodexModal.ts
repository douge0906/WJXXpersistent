// 万劫问仙 · 世界志弹窗（P15）：年鉴 / 市井传闻 / 人物志
// 只读展示 GameState 中的编年史、传闻与 NPC 目标/记忆，不修改任何逻辑状态。
import Phaser from 'phaser';
import type { GameState } from '../core/types';
import { COLORS, HEX, FONT_STACK, FONT_SIZE, GAME_WIDTH, GAME_HEIGHT } from './theme';
import { drawPanel, makeButton, makeChip, wrapStyle } from './widgets';
import { activeWorldEvents } from '../core/world-sim';
import { opinionOf, opinionLabel, latestPlayerMemory } from '../core/player-agency';
import { ACHIEVEMENTS, achievementSummary } from '../core/achievements';
import { ENDINGS, getEnding } from '../content/endings';
import { defaultMeta } from '../core/meta';
import {
  filterChronicle, filterRumors, sortPeopleNpcs, chainCodexRows,
  CHRONICLE_FILTER_LABEL, type ChronicleFilter, type PeopleSort, type RumorFilter,
} from '../core/codex';

export type CodexTab = 'chronicle' | 'rumor' | 'people' | 'foreshadow' | 'chains' | 'legacy';

export interface CodexModalHandle {
  destroy: () => void;
  setTab: (tab: CodexTab) => void;
}

const TAB_LABEL: Record<CodexTab, string> = {
  chronicle: '年鉴',
  rumor: '市井',
  people: '人物',
  foreshadow: '伏笔',
  chains: '因缘',
  legacy: '传承',
};

export function openCodexModal(scene: Phaser.Scene, state: GameState, initial: CodexTab, onClose: () => void): CodexModalHandle {
  let container: Phaser.GameObjects.Container | undefined;
  let tab: CodexTab = initial;
  let chronicleFilter: ChronicleFilter = 'all';
  let rumorFilter: RumorFilter = 'all';
  let peopleSort: PeopleSort = 'realm';

  const destroy = () => {
    container?.destroy(true);
    container = undefined;
  };

  const close = () => {
    destroy();
    onClose();
  };

  const render = () => {
    destroy();
    const c = scene.add.container(0, 0).setDepth(2100);
    container = c;

    const px = 300;
    const py = 86;
    const pw = 680;
    const ph = 520;

    const mask = scene.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x1a1008, 0.55).setInteractive();
    mask.on('pointerdown', () => close());
    c.add(mask);

    c.add(drawPanel(scene, px, py, pw, ph, { fill: COLORS.panel, alpha: 0.98, stroke: COLORS.gold }));
    const hit = scene.add.rectangle(px + pw / 2, py + ph / 2, pw - 6, ph - 6, 0x000000, 0.001).setInteractive();
    c.add(hit);

    c.add(scene.add.text(px + 26, py + 26, '世 界 志', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.md,
      color: HEX.gold,
      fontStyle: 'bold',
    }).setOrigin(0, 0.5));
    c.add(scene.add.text(px + pw - 24, py + 26, `第 ${(state.meta ?? defaultMeta()).lives} 世 · 因果回响`, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.textDim,
    }).setOrigin(1, 0.5));

    // 页签
    (Object.keys(TAB_LABEL) as CodexTab[]).forEach((key, i) => {
      const chip = makeChip(scene, px + 62 + i * 104, py + 58, TAB_LABEL[key], () => {
        tab = key;
        render();
      }, tab === key);
      c.add(chip);
    });

    // 激活的世界大事件摘要
    const actives = activeWorldEvents(state);
    const activeLine = actives.length > 0
      ? `当前异象：${actives.slice(0, 3).map((e) => `${e.title}${e.reason ? `（${e.reason}）` : ''}`).join(' · ')}`
      : '当前四方平静，未有大异象。';
    c.add(scene.add.text(px + 24, py + 88, activeLine, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.textDim,
    }).setOrigin(0, 0.5));

    // 筛选行（P20）：只读筛选，不改状态
    const filterY = py + 116;
    const filterKeys: Array<{ key: string; label: string; active: boolean; onClick: () => void }> = [];
    if (tab === 'chronicle') {
      (Object.keys(CHRONICLE_FILTER_LABEL) as ChronicleFilter[]).forEach((k) => {
        filterKeys.push({ key: k, label: CHRONICLE_FILTER_LABEL[k], active: chronicleFilter === k, onClick: () => { chronicleFilter = k; render(); } });
      });
    } else if (tab === 'rumor') {
      filterKeys.push(
        { key: 'all', label: '全部', active: rumorFilter === 'all', onClick: () => { rumorFilter = 'all'; render(); } },
        { key: 'faction', label: '宗门', active: rumorFilter === 'faction', onClick: () => { rumorFilter = 'faction'; render(); } },
        { key: 'npc', label: '人物', active: rumorFilter === 'npc', onClick: () => { rumorFilter = 'npc'; render(); } },
        { key: 'market', label: '坊市', active: rumorFilter === 'market', onClick: () => { rumorFilter = 'market'; render(); } },
        { key: 'tide', label: '灵潮', active: rumorFilter === 'tide', onClick: () => { rumorFilter = 'tide'; render(); } },
        { key: 'event', label: '异象', active: rumorFilter === 'event', onClick: () => { rumorFilter = 'event'; render(); } },
      );
    } else if (tab === 'people') {
      filterKeys.push(
        { key: 'realm', label: '按境界', active: peopleSort === 'realm', onClick: () => { peopleSort = 'realm'; render(); } },
        { key: 'name', label: '按姓名', active: peopleSort === 'name', onClick: () => { peopleSort = 'name'; render(); } },
        { key: 'recent', label: '最近接触', active: peopleSort === 'recent', onClick: () => { peopleSort = 'recent'; render(); } },
      );
    }
    filterKeys.forEach((f, i) => {
      const label = scene.add.text(px + 24 + i * 74, filterY, f.label, {
        fontFamily: FONT_STACK, fontSize: FONT_SIZE.sm,
        color: f.active ? '#fdf3da' : HEX.textDim,
        backgroundColor: f.active ? '#8a3a1e' : '#efe0bf',
        padding: { x: 6, y: 2 },
      }).setOrigin(0, 0.5).setInteractive({ useHandCursor: true });
      label.on('pointerdown', f.onClick);
      c.add(label);
    });

    let body = '';
    const bodyTop = py + 140;
    if (tab === 'chronicle') {
      const entries = filterChronicle(state, chronicleFilter, 16);
      if (entries.length === 0) {
        body = '世间尚无要事入册。随着岁月流转，宗门兴衰、异象起落都会记入年鉴。';
      } else {
        body = entries.map((e) => `〔第${e.year}年 ${e.month}月〕【${e.title}】${e.text}`).join('\n');
      }
    } else if (tab === 'rumor') {
      const rumors = filterRumors(state, rumorFilter, 14);
      if (rumors.length === 0) {
        body = '坊间暂无传闻。去城镇走走，或等潮汐与大事件起落。';
      } else {
        body = rumors.map((r) => `· ${r.text}（真信 ${r.truth}%）`).join('\n');
      }
    } else if (tab === 'foreshadow') {
      const threads = (Array.isArray(state.foreshadows) ? state.foreshadows : []) as Array<{
        id: string; sourceTemplateId: string; payoffTemplateId: string; hint: string;
        openedTurn: number; dueTurn: number; resolvedTurn?: number; outcome?: string;
      }>;
      if (threads.length === 0) {
        body = '尚无线索在心头。某些奇遇之后，你会隐隐记住一些未了之事。';
      } else {
        body = threads.slice(-12).reverse().map((t) => {
          const status = t.outcome === 'resolved' ? `已兑现·第${t.resolvedTurn}月` : t.outcome === 'expired' ? '已断了线索' : `第${t.dueTurn}月前后或将应验`;
          return `· ${t.hint}（${status}）`;
        }).join('\n');
      }
    } else if (tab === 'chains') {
      const rows = chainCodexRows(state);
      const doneCount = rows.filter((r) => r.done).length;
      const lines: string[] = [`【因缘 ${doneCount}/${rows.length} 已圆满】`];
      for (const row of rows) {
        if (row.done) {
          lines.push(`✦ ${row.title}：已圆满（${row.total}/${row.total}）`);
        } else if (row.locked) {
          const req = row.requirements.map((r) => `${r.title}${r.done ? '✓' : '✗'}`).join('、');
          lines.push(`✗ ${row.title}：未启 · 需先完结 ${req}`);
        } else if (row.started) {
          lines.push(`· ${row.title}：进行中 ${row.progress}/${row.total} · 下一章「${row.activeTitle ?? '—'}」`);
        } else {
          lines.push(`· ${row.title}：待启 · 首章「${row.activeTitle ?? '—'}」`);
        }
        for (const b of row.branches) {
          const req = b.requirements.map((r) => `${r.title}${r.done ? '✓' : '✗'}`).join('、');
          lines.push(`　↳ 旁支「${b.title}」：${req}${b.active ? ' · 已生效' : ''}`);
        }
        if (row.done && row.unlocks.length > 0) {
          lines.push(`　↳ 已解锁：${row.unlocks.join('、')}`);
        }
      }
      body = lines.join('\n');
    } else if (tab === 'legacy') {
      const meta = state.meta ?? defaultMeta();
      const top = [`第 ${meta.lives} 世　历史最高境界 ${meta.bestRealm}　累计事件 ${meta.totalEvents}`];
      top.push(`传承点余额 ${meta.legacyPoints}　前世最高境界 ${meta.prevRealm}`);
      if (meta.prevEndingId) {
        const pe = getEnding(meta.prevEndingId);
        if (pe) top.push(`前世结局：${pe.title}`);
      }
      c.add(scene.add.text(px + 24, py + 104, top.join('\n'), {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: HEX.gold,
        lineSpacing: 4,
        wordWrap: wrapStyle(pw - 48),
      }));

      const colTop = py + 160;
      const colW = (pw - 60) / 2;
      const endLines = [`【结局图鉴 ${meta.endings.length}/${ENDINGS.length}】`];
      for (const e of ENDINGS) {
        if (meta.endings.includes(e.id)) {
          const life = meta.endingLives?.[e.id];
          endLines.push(`✓ ${e.title}${life ? `（第${life}世）` : ''}`);
        } else {
          endLines.push(`？ ？？？`);
        }
      }
      c.add(scene.add.text(px + 24, colTop, endLines.join('\n'), {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: HEX.text,
        lineSpacing: 2,
        wordWrap: wrapStyle(colW),
      }));

      const achLines = [`【成就 ${achievementSummary(meta)}】`];
      for (const a of ACHIEVEMENTS) {
        const done = meta.achievements.includes(a.id);
        achLines.push(`${done ? '✓' : '·'} ${a.title}：${a.description}`);
      }
      c.add(scene.add.text(px + 24 + colW + 12, colTop, achLines.join('\n'), {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: HEX.text,
        lineSpacing: 2,
        wordWrap: wrapStyle(colW),
      }));
      body = '';
    } else {
      const npcs = sortPeopleNpcs(state, peopleSort).slice(0, 12);
      if (npcs.length === 0) {
        body = '天地间暂无活跃人物。';
      } else {
        body = npcs.map((n) => {
          const goal = (n.goals ?? []).find((g) => g.progress < 100);
          const mem = latestPlayerMemory(n) ?? (n.agentMemories ?? []).slice(-1)[0]?.text;
          const parts = [`${n.name}·${n.role}`, `境界 ${n.realmId}`, `位置 ${n.locationId}`, `对你${opinionLabel(opinionOf(state, n.id))}`];
          if (goal) parts.push(`目标 ${goal.kind}${goal.rationale ? `（${goal.rationale}）` : ''}`);
          if (mem) parts.push(`近忆 ${mem.slice(0, 18)}`);
          return parts.join(' | ');
        }).join('\n');
      }
    }

    if (body) {
      c.add(scene.add.text(px + 24, bodyTop, body, {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: HEX.text,
        lineSpacing: 6,
        wordWrap: wrapStyle(pw - 48),
      }));
    }

    c.add(makeButton(scene, GAME_WIDTH / 2, py + ph - 32, '关 闭', () => close(), {
      width: 160,
      height: 36,
      fontSize: FONT_SIZE.sm,
    }));
  };

  render();

  return {
    destroy,
    setTab: (t: CodexTab) => {
      tab = t;
      render();
    },
  };
}
