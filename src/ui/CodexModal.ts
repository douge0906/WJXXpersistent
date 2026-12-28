// 万劫问仙 · 世界志弹窗（P15）：年鉴 / 市井传闻 / 人物志
// 只读展示 GameState 中的编年史、传闻与 NPC 目标/记忆，不修改任何逻辑状态。
import Phaser from 'phaser';
import type { GameState } from '../core/types';
import { COLORS, HEX, FONT_STACK, FONT_SIZE, GAME_WIDTH, GAME_HEIGHT } from './theme';
import { drawPanel, makeButton, makeChip, wrapStyle } from './widgets';
import { activeWorldEvents } from '../core/world-sim';
import { opinionOf, opinionLabel, latestPlayerMemory } from '../core/player-agency';

export type CodexTab = 'chronicle' | 'rumor' | 'people' | 'foreshadow';

export interface CodexModalHandle {
  destroy: () => void;
  setTab: (tab: CodexTab) => void;
}

const TAB_LABEL: Record<CodexTab, string> = {
  chronicle: '年鉴',
  rumor: '市井',
  people: '人物',
  foreshadow: '伏笔',
};

export function openCodexModal(scene: Phaser.Scene, state: GameState, initial: CodexTab, onClose: () => void): CodexModalHandle {
  let container: Phaser.GameObjects.Container | undefined;
  let tab: CodexTab = initial;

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

    const mask = scene.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x03060e, 0.74).setInteractive();
    mask.on('pointerdown', () => close());
    c.add(mask);

    c.add(drawPanel(scene, px, py, pw, ph, { fill: COLORS.panel, alpha: 0.98, stroke: COLORS.gold }));
    const hit = scene.add.rectangle(px + pw / 2, py + ph / 2, pw - 6, ph - 6, 0x000000, 0.001).setInteractive();
    c.add(hit);

    c.add(scene.add.text(GAME_WIDTH / 2, py + 26, '世 界 志', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.lg,
      color: HEX.gold,
      fontStyle: 'bold',
    }).setOrigin(0.5));

    // 页签
    (Object.keys(TAB_LABEL) as CodexTab[]).forEach((key, i) => {
      const chip = makeChip(scene, px + 78 + i * 92, py + 58, TAB_LABEL[key], () => {
        tab = key;
        render();
      }, tab === key);
      c.add(chip);
    });

    // 激活的世界大事件摘要
    const actives = activeWorldEvents(state);
    const activeLine = actives.length > 0
      ? `当前异象：${actives.slice(0, 3).map((e) => e.title).join(' · ')}`
      : '当前四方平静，未有大异象。';
    c.add(scene.add.text(px + 24, py + 88, activeLine, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.textDim,
    }).setOrigin(0, 0.5));

    let body = '';
    if (tab === 'chronicle') {
      const entries = (state.chronicle ?? []).filter((e) => e.importance >= 2).slice(-16).reverse();
      if (entries.length === 0) {
        body = '世间尚无要事入册。随着岁月流转，宗门兴衰、异象起落都会记入年鉴。';
      } else {
        body = entries.map((e) => `〔第${e.year}年 ${e.month}月〕【${e.title}】${e.text}`).join('\n');
      }
    } else if (tab === 'rumor') {
      const rumors = [...(state.rumors ?? [])].slice(-14).reverse();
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
    } else {
      const npcs = state.npcs
        .filter((n) => n.active && n.alive)
        .slice(0, 12)
        .sort((a, b) => b.realmId - a.realmId);
      if (npcs.length === 0) {
        body = '天地间暂无活跃人物。';
      } else {
        body = npcs.map((n) => {
          const goal = (n.goals ?? []).find((g) => g.progress < 100);
          const mem = latestPlayerMemory(n) ?? (n.agentMemories ?? []).slice(-1)[0]?.text;
          const parts = [`${n.name}·${n.role}`, `境界 ${n.realmId}`, `位置 ${n.locationId}`, `对你${opinionLabel(opinionOf(state, n.id))}`];
          if (goal) parts.push(`目标 ${goal.kind}`);
          if (mem) parts.push(`近忆 ${mem.slice(0, 18)}`);
          return parts.join(' | ');
        }).join('\n');
      }
    }

    c.add(scene.add.text(px + 24, py + 108, body, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.text,
      lineSpacing: 6,
      wordWrap: wrapStyle(pw - 48),
    }));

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
