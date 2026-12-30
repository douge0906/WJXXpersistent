// 万劫问仙 · 天机设置面板（P8）
// 标题页与游戏内共用；修改立即保存到 wanjie-settings-v1。
import Phaser from 'phaser';
import { loadGame, loadSettings, saveSettings } from '../core/save';
import { replayLedger } from '../core/replay';
import { createProvider, sanitizeEndpoint, type ProviderKind } from '../ai/providers';
import { aiBudgetSummary } from '../ai/runtime';
import type { GameSettings } from '../core/types';
import { COLORS, HEX, FONT_STACK, FONT_SIZE, GAME_WIDTH, GAME_HEIGHT, setFontScale } from './theme';
import { drawPanel, makeButton } from './widgets';
import { unlockAudio } from './sfx';

export interface SettingsModalHandle {
  destroy: () => void;
}

interface CreateOpts {
  onClose: () => void;
  onChanged?: (settings: GameSettings) => void;
}

/** 打开天机设置面板（每次切换选项重建面板内容） */
export function openSettingsModal(scene: Phaser.Scene, opts: CreateOpts): SettingsModalHandle {
  let container: Phaser.GameObjects.Container | undefined;
  let replayMsg: string | null = null;
  // AI 推演配置子页由 renderAiPage 独立渲染
  const ENDPOINT_PRESETS: Record<Exclude<ProviderKind, 'rule'>, string[]> = {
    openai: ['https://api.openai.com/v1/chat/completions', 'https://api.deepseek.com/v1/chat/completions'],
    ollama: ['http://localhost:11434', 'http://127.0.0.1:11434'],
    dsh: ['http://127.0.0.1:53072/ai'],
  };
  const MODEL_PRESETS = ['', 'gpt-4o-mini', 'deepseek-chat', 'qwen2.5:7b', 'llama3.1:8b'];
  const MODES: ProviderKind[] = ['rule', 'openai', 'ollama', 'dsh'];
  const MODE_LABEL: Record<ProviderKind, string> = { rule: '本地规则', openai: 'OpenAI 兼容', ollama: 'Ollama', dsh: 'DSH 宿主' };

  const destroy = () => {
    container?.destroy(true);
    container = undefined;
  };

  const close = () => {
    destroy();
    opts.onClose();
  };

  const apply = (next: GameSettings) => {
    saveSettings(next);
    setFontScale(next.fontSize);
    opts.onChanged?.(next);
    render();
  };

  const renderAiPage = () => {
    destroy();
    const s = loadSettings();
    const c = scene.add.container(0, 0).setDepth(2000);
    container = c;
    const px = 400;
    const py = 150;
    const pw = 480;
    const ph = 400;
    const mask = scene.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x1a1008, 0.55).setInteractive();
    mask.on('pointerdown', () => { render(); });
    c.add(mask);
    c.add(drawPanel(scene, px, py, pw, ph, { fill: COLORS.panel, alpha: 0.98, stroke: COLORS.gold }));
    const hit = scene.add.rectangle(px + pw / 2, py + ph / 2, pw - 6, ph - 6, 0x000000, 0.001).setInteractive();
    c.add(hit);
    c.add(scene.add.text(GAME_WIDTH / 2, py + 26, '天 机 推 演', {
      fontFamily: FONT_STACK, fontSize: FONT_SIZE.lg, color: HEX.gold, fontStyle: 'bold',
    }).setOrigin(0.5));
    const status = s.aiMode !== 'rule' && sanitizeEndpoint(s.aiEndpoint)
      ? (s.aiProposalEnabled ? '在线推演 · 失败自动回落本地规则' : 'AI 提案已关闭 · 仅本地规则')
      : '本地规则推演（离线可玩）';
    c.add(scene.add.text(GAME_WIDTH / 2, py + 58, status, {
      fontFamily: FONT_STACK, fontSize: FONT_SIZE.sm, color: HEX.textDim, align: 'center', wordWrap: { width: 420 },
    }).setOrigin(0.5));

    const rows: { y: number; label: string }[] = [
      { y: py + 100, label: '推演模式' },
      { y: py + 140, label: '端点预设' },
      { y: py + 180, label: '模型预设' },
      { y: py + 220, label: '每回合预算' },
      { y: py + 260, label: '每日上限' },
    ];
    for (const r of rows) {
      c.add(scene.add.text(px + 40, r.y, r.label, { fontFamily: FONT_STACK, fontSize: FONT_SIZE.sm, color: HEX.text }).setOrigin(0, 0.5));
    }
    const btnStyle = { width: 210, height: 30, fontSize: FONT_SIZE.sm, color: HEX.gold, border: COLORS.gold };

    // 推演模式：点击循环切换
    c.add(makeButton(scene, px + 300, py + 100, MODE_LABEL[s.aiMode], () => {
      const next = MODES[(MODES.indexOf(s.aiMode) + 1) % MODES.length];
      const endpoint = next === 'rule' ? s.aiEndpoint : (s.aiEndpoint || ENDPOINT_PRESETS[next][0]);
      apply({ ...s, aiMode: next, aiEndpoint: endpoint });
    }, btnStyle));

    // 端点预设
    const modeKey = (s.aiMode === 'rule' ? 'openai' : s.aiMode) as Exclude<ProviderKind, 'rule'>;
    const presets = ENDPOINT_PRESETS[modeKey];
    const curEndpoint = sanitizeEndpoint(s.aiEndpoint) || presets[0];
    const epIdx = Math.max(0, presets.findIndex((p) => p === curEndpoint));
    c.add(makeButton(scene, px + 300, py + 140, curEndpoint.replace(/^https?:\/\//, '').slice(0, 24), () => {
      const next = presets[(epIdx + 1) % presets.length];
      apply({ ...s, aiEndpoint: next });
    }, btnStyle));

    // 模型预设
    const mIdx = Math.max(0, MODEL_PRESETS.indexOf(s.aiModel));
    c.add(makeButton(scene, px + 300, py + 180, s.aiModel || '（默认）', () => {
      const next = MODEL_PRESETS[(mIdx + 1) % MODEL_PRESETS.length];
      apply({ ...s, aiModel: next });
    }, btnStyle));

    // 预算
    const budgets = [0, 1, 2, 3, 5, 10];
    c.add(makeButton(scene, px + 300, py + 220, `${s.aiBudgetPerTurn} 次/回合`, () => {
      const next = budgets[(budgets.indexOf(s.aiBudgetPerTurn) + 1) % budgets.length];
      apply({ ...s, aiBudgetPerTurn: next });
    }, btnStyle));
    const caps = [0, 20, 60, 120, 300, 1000];
    c.add(makeButton(scene, px + 300, py + 260, `${s.aiDailyCallCap} 次/日`, () => {
      const next = caps[(caps.indexOf(s.aiDailyCallCap) + 1) % caps.length];
      apply({ ...s, aiDailyCallCap: next });
    }, btnStyle));

    c.add(scene.add.text(GAME_WIDTH / 2, py + 306, aiBudgetSummaryLoad(s), {
      fontFamily: FONT_STACK, fontSize: FONT_SIZE.sm, color: HEX.textDim, align: 'center', wordWrap: { width: 420 },
    }).setOrigin(0.5));

    c.add(makeButton(scene, px + 100, py + ph - 44, '返 回', () => { render(); }, { width: 140, height: 36 }));
    c.add(makeButton(scene, px + pw - 100, py + ph - 44, '关 闭', () => { close(); }, { width: 140, height: 36 }));
  };

  const aiBudgetSummaryLoad = (s: GameSettings): string => {
    const provider = createProvider({ mode: s.aiMode, endpoint: s.aiEndpoint, model: s.aiModel });
    const modeText = provider.online ? `提供方：${provider.id}（在线）` : '提供方：规则（离线）';
    const turn = (globalThis as { __wanjie?: { state?: { turn?: number } } }).__wanjie?.state?.turn ?? 0;
    const stored = loadGame();
    const budgetLine = stored
      ? aiBudgetSummary(stored, { settings: s, skipBudget: false })
      : `本回合余 ${s.aiBudgetPerTurn} 次 · 今日余 ${s.aiDailyCallCap} 次（第 ${turn} 回合）`;
    return `${modeText} · ${budgetLine}`;
  };

  const render = () => {
    destroy();
    const s = loadSettings();
    const c = scene.add.container(0, 0).setDepth(2000);
    container = c;

    const px = 400;
    const py = 150;
    const pw = 480;
    const ph = 400;

    // 遮罩：点击面板外关闭
    const mask = scene.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x1a1008, 0.55).setInteractive();
    mask.on('pointerdown', () => close());
    c.add(mask);

    c.add(drawPanel(scene, px, py, pw, ph, { fill: COLORS.panel, alpha: 0.98, stroke: COLORS.gold }));

    // 面板本体拦截点击，避免穿透到遮罩
    const hit = scene.add.rectangle(px + pw / 2, py + ph / 2, pw - 6, ph - 6, 0x000000, 0.001).setInteractive();
    c.add(hit);

    c.add(scene.add.text(GAME_WIDTH / 2, py + 26, '天 机 设 置', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.lg,
      color: HEX.gold,
      fontStyle: 'bold',
    }).setOrigin(0.5));

    c.add(scene.add.text(GAME_WIDTH / 2, py + 58, '改命之前，先调好自己的道心。', {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: HEX.textDim,
    }).setOrigin(0.5));

    // 行标签
    const rows: { y: number; label: string }[] = [
      { y: py + 112, label: '音 效' },
      { y: py + 166, label: '正文字号' },
      { y: py + 220, label: 'AI 提案' },
      { y: py + 274, label: '种子显示' },
    ];
    for (const r of rows) {
      c.add(scene.add.text(px + 48, r.y, r.label, {
        fontFamily: FONT_STACK,
        fontSize: FONT_SIZE.sm,
        color: HEX.text,
      }).setOrigin(0, 0.5));
    }

    // 音效
    c.add(makeButton(scene, px + 310, py + 112, s.sound ? '开' : '关', () => {
      unlockAudio();
      apply({ ...s, sound: !s.sound });
    }, {
      width: 120,
      height: 32,
      fontSize: FONT_SIZE.sm,
      border: s.sound ? COLORS.gold : COLORS.border,
      color: s.sound ? HEX.gold : HEX.textDim,
      fill: s.sound ? COLORS.paperActive : COLORS.panel,
    }));

    // 正文字号
    const sizes: { key: GameSettings['fontSize']; label: string }[] = [
      { key: 'small', label: '小' },
      { key: 'normal', label: '中' },
      { key: 'large', label: '大' },
    ];
    sizes.forEach((sz, i) => {
      const active = s.fontSize === sz.key;
      c.add(makeButton(scene, px + 250 + i * 72, py + 166, sz.label, () => {
        apply({ ...s, fontSize: sz.key });
      }, {
        width: 60,
        height: 32,
        fontSize: FONT_SIZE.sm,
        border: active ? COLORS.gold : COLORS.border,
        color: active ? HEX.gold : HEX.text,
        fill: active ? COLORS.paperActive : COLORS.panel,
      }));
    });

    // AI 提案
    c.add(makeButton(scene, px + 310, py + 220, s.aiProposalEnabled ? '开' : '关', () => {
      apply({ ...s, aiProposalEnabled: !s.aiProposalEnabled });
    }, {
      width: 120,
      height: 32,
      fontSize: FONT_SIZE.sm,
      border: s.aiProposalEnabled ? COLORS.gold : COLORS.border,
      color: s.aiProposalEnabled ? HEX.gold : HEX.textDim,
      fill: s.aiProposalEnabled ? COLORS.paperActive : COLORS.panel,
    }));

    // 种子显示
    c.add(makeButton(scene, px + 310, py + 274, s.showSeed ? '显示' : '隐藏', () => {
      apply({ ...s, showSeed: !s.showSeed });
    }, {
      width: 120,
      height: 32,
      fontSize: FONT_SIZE.sm,
      border: s.showSeed ? COLORS.gold : COLORS.border,
      color: s.showSeed ? HEX.gold : HEX.textDim,
      fill: s.showSeed ? COLORS.paperActive : COLORS.panel,
    }));

    // P14：验证当前存档的回放账本（放在右上角，不移动既有按钮坐标）
    c.add(makeButton(scene, px + pw - 62, py + 26, '验证回放', () => {
      const saved = loadGame();
      if (!saved || !saved.replay) {
        replayMsg = '暂无回放账本（旧存档或尚未开局）';
      } else {
        const res = replayLedger(saved.replay);
        replayMsg = res.ok
          ? `回放通过：${saved.replay.commands.length} 步全部一致`
          : `回放失败：第 ${res.mismatchAt + 1} 条 · ${res.reason}`;
      }
      render();
    }, { width: 96, height: 28, fontSize: FONT_SIZE.sm, color: HEX.gold }));

    const hintText = replayMsg ?? '音效由 Web Audio 实时合成；字号只影响正文小字；设置即时生效。';
    c.add(scene.add.text(GAME_WIDTH / 2, py + 318, hintText, {
      fontFamily: FONT_STACK,
      fontSize: FONT_SIZE.sm,
      color: replayMsg ? HEX.gold : HEX.textDim,
      align: 'center',
      wordWrap: { width: 420 },
    }).setOrigin(0.5));

    c.add(makeButton(scene, px + 86, py + ph - 44, '推演配置', () => {
      renderAiPage();
    }, { width: 120, height: 36, fontSize: FONT_SIZE.sm, color: HEX.gold }));

    c.add(makeButton(scene, GAME_WIDTH / 2, py + ph - 44, '关 闭', () => {
      close();
    }, { width: 140, height: 36 }));
  };

  render();
  return { destroy };
}
