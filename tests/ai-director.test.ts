import { describe, expect, it } from 'vitest';
import { normalizeAiConfig } from '../src/ai/config';
import {
  generateCombatIntro,
  generateDialogue,
  generateEncounter,
  generateNpc,
  generateOutcome,
  generatePoiIntro,
} from '../src/ai/director';
import { MockAiProvider } from '../src/ai/providers/mock';
import { AiRuntime } from '../src/ai/runtime';
import { AiError } from '../src/ai/types';
import { createCharacter, rollCharacter } from '../src/core/character';
import type { GameState } from '../src/core/types';
import type { SceneContext } from '../src/ai/prompts';

function makeState(): GameState {
  const draft = rollCharacter(12345);
  draft.name = '林青玄';
  const char = createCharacter(draft);
  return {
    version: 1,
    seed: 12345,
    createdAt: 0,
    playTimeMs: 0,
    turn: 0,
    character: char,
    world: { width: 80, height: 80, seed: 12345 },
    position: { x: 40, y: 40 },
    discoveredPoiIds: [],
    visitedPoiIds: [],
    journal: [],
    memories: [],
    aiLog: [],
    flags: {},
    inventory: {},
    arts: { weapon: null, formation: null, beast: null, stable: [], candidates: [], tamed: [], customSpells: [] },
  };
}

const scene: SceneContext = {
  locationName: '落霞村',
  biomeName: '平原',
  poiKind: '村落',
  x: 40,
  y: 40,
  timeOfDay: '辰时',
  weather: '薄雾',
};

function makeRuntime(responses: string[]) {
  const mock = new MockAiProvider().push(...responses);
  const runtime = new AiRuntime({
    config: normalizeAiConfig({ provider: 'mock' }),
    provider: mock,
    retryDelayMs: 1,
  });
  return { mock, runtime };
}

describe('AI 世界导演 · 结构化生成', () => {
  it('generateEncounter 返回校验后的遭遇，并把角色与场景写进提示词', async () => {
    const { mock, runtime } = makeRuntime([
      JSON.stringify({
        title: '雾中古碑',
        text: '碑上苔藓被人拂去一半。',
        choices: [
          { id: 'a', label: '细看碑文', hint: '悟性' },
          { id: 'b', label: '离去' },
        ],
      }),
    ]);
    const enc = await generateEncounter(runtime, makeState(), scene, '探索触发');
    expect(enc.title).toBe('雾中古碑');
    expect(enc.choices).toHaveLength(2);
    expect(mock.calls).toHaveLength(1);
    expect(mock.calls[0].kind).toBe('event');
    const prompt = mock.calls[0].messages.map((m) => m.content).join('\n');
    expect(prompt).toContain('林青玄');
    expect(prompt).toContain('落霞村');
    expect(prompt).toContain('探索触发');
  });

  it('generateOutcome 返回校验后的结果与白名单效果', async () => {
    const { mock, runtime } = makeRuntime([
      JSON.stringify({
        outcome: '碑文流转，清气涌入灵台。',
        effects: [{ type: 'cultivation', amount: 12 }],
        memory: '在古碑前有所领悟',
      }),
    ]);
    const enc = { title: '雾中古碑', text: '碑文', choices: [{ id: 'a', label: '细看碑文' }] };
    const out = await generateOutcome(runtime, makeState(), scene, enc, enc.choices[0]);
    expect(out.outcome).toContain('清气');
    expect(out.effects).toEqual([{ type: 'cultivation', amount: 12 }]);
    expect(mock.calls[0].kind).toBe('causality');
  });

  it('generatePoiIntro / generateNpc / generateDialogue / generateCombatIntro', async () => {
    const { runtime } = makeRuntime([
      JSON.stringify({ title: '落霞村', description: '炊烟升起。', rumor: '夜里有人敲钟。' }),
      JSON.stringify({ name: '柳青', title: '药铺掌柜', personality: '精明', greeting: '客官请。' }),
      JSON.stringify({ reply: '此山不可久留。', memory: '与柳青交谈' }),
      JSON.stringify({ title: '山道遭遇', text: '一头灰狼窜出。' }),
    ]);
    const state = makeState();
    const intro = await generatePoiIntro(runtime, state, scene, '落霞村', '村落');
    expect(intro.title).toBe('落霞村');
    const npc = await generateNpc(runtime, state, scene, '药铺掌柜');
    expect(npc.name).toBe('柳青');
    const reply = await generateDialogue(runtime, state, scene, npc, [], '这山里有什么？');
    expect(reply.reply).toBe('此山不可久留。');
    const combat = await generateCombatIntro(runtime, state, scene, '灰狼');
    expect(combat.title).toBe('山道遭遇');
  });

  it('无兜底：生成失败时直接抛 AiError，不返回任何预写内容', async () => {
    const { runtime } = makeRuntime([]);
    const err = await generateEncounter(runtime, makeState(), scene, '探索触发').catch((e) => e);
    expect(err).toBeInstanceOf(AiError);
    expect(err.code).toBe('NETWORK');
  });
});
