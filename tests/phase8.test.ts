import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import { rollCharacter } from '../src/core/character';
import { createNewGame } from '../src/core/game';
import { REALMS, TRIBULATION_FROM_REALM } from '../src/core/constants';
import {
  ReplayAiProvider,
  ScriptedAiProvider,
  estimateTokens,
  promptHashOf,
  scriptedReply,
} from '../src/ai/providers/scripted';
import {
  validateCombatIntro,
  validateDialogue,
  validateEncounter,
  validateNpc,
  validateOutcome,
  validatePoiIntro,
} from '../src/ai/schemas';
import type { AiRequest } from '../src/ai/types';
import { SIM_VERSION, simulate, simulateCombat } from '../src/sim/simulate';

function req(kind: AiRequest['kind'], content: string): AiRequest {
  return { kind, messages: [{ role: 'user', content }] };
}

describe('脚本化 / 回放 AI Provider（阶段 8）', () => {
  it('scriptedReply 按任务类型输出合法且确定的 JSON', () => {
    const event = req('event', '青石古道·请生成奇遇');
    expect(scriptedReply(event)).toBe(scriptedReply(event));
    const encounter = validateEncounter(JSON.parse(scriptedReply(event)));
    expect(encounter.title.length).toBeGreaterThan(0);
    expect(encounter.choices.length).toBe(2);

    const outcome = validateOutcome(JSON.parse(scriptedReply(req('causality', '上前探查'))));
    expect(outcome.outcome.length).toBeGreaterThan(0);
    expect(outcome.effects.some((e) => e.type === 'cultivation')).toBe(true);
    expect(outcome.memory.length).toBeGreaterThan(0);

    const intro = validatePoiIntro(JSON.parse(scriptedReply(req('story', '古碑'))));
    expect(intro.title.length).toBeGreaterThan(0);
    expect(intro.description.length).toBeGreaterThan(0);

    const npc = validateNpc(JSON.parse(scriptedReply(req('npc', '宗门'))));
    expect(npc.name.length).toBeGreaterThan(0);
    expect(npc.title.length).toBeGreaterThan(0);

    const dialogue = validateDialogue(JSON.parse(scriptedReply(req('dialogue', '请教此地风物'))));
    expect(dialogue.reply.length).toBeGreaterThan(0);

    const combat = validateCombatIntro(JSON.parse(scriptedReply(req('combat', '苍狼'))));
    expect(combat.title.length).toBeGreaterThan(0);
    expect(scriptedReply(req('test', 'ping'))).toContain('脚本化应答');
  });

  it('不同请求得到不同回答，同一请求永远相同', () => {
    expect(scriptedReply(req('event', '甲'))).not.toBe(scriptedReply(req('event', '乙')));
    expect(scriptedReply(req('event', '甲'))).toBe(scriptedReply(req('event', '甲')));
    expect(estimateTokens(0)).toBe(0);
    expect(estimateTokens(1)).toBe(1);
    expect(estimateTokens(9)).toBe(3);
  });

  it('ScriptedAiProvider 统计调用次数、字符数并记录提示指纹', async () => {
    const provider = new ScriptedAiProvider({ now: () => 1000 });
    const r1 = req('event', '第一次奇遇');
    const r2 = req('story', '第二处地标');
    const a = await provider.chat(r1);
    const b = await provider.chat(r2);
    expect(a.provider).toBe('scripted');
    expect(a.model).toBe('scripted-model');
    expect(provider.calls).toBe(2);
    expect(provider.records).toHaveLength(2);
    expect(provider.records[0].kind).toBe('event');
    expect(provider.records[0].promptHash).toBe(promptHashOf(r1));
    expect(provider.records[1].promptHash).toBe(promptHashOf(r2));
    expect(provider.promptChars).toBeGreaterThan(0);
    expect(provider.completionChars).toBe(b.text.length + a.text.length);
    expect(provider.getStats().calls).toBe(2);
    provider.reset();
    expect(provider.calls).toBe(0);
    expect(provider.records).toHaveLength(0);
  });

  it('ReplayAiProvider 按顺序回放并校验请求指纹', async () => {
    const provider = new ScriptedAiProvider();
    const r1 = req('event', '回放一');
    const r2 = req('causality', '回放二');
    const a = await provider.chat(r1);
    const b = await provider.chat(r2);
    const replay = new ReplayAiProvider(provider.records);
    expect(await replay.chat(r1)).toEqual(expect.objectContaining({ text: a.text }));
    expect(await replay.chat(r2)).toEqual(expect.objectContaining({ text: b.text }));
    expect(replay.remaining()).toBe(0);
    expect(replay.calls).toBe(2);
  });

  it('ReplayAiProvider：指纹不符或记录耗尽时抛出 AiError（不编造回答）', async () => {
    const provider = new ScriptedAiProvider();
    await provider.chat(req('event', '原请求'));
    const strict = new ReplayAiProvider(provider.records);
    await expect(strict.chat(req('event', '被篡改的请求'))).rejects.toMatchObject({
      code: 'INVALID_SCHEMA',
    });
    const exhausted = new ReplayAiProvider(provider.records);
    await exhausted.chat(req('event', '原请求'));
    await expect(exhausted.chat(req('event', '原请求'))).rejects.toMatchObject({
      code: 'NETWORK',
    });
    const loose = new ReplayAiProvider(provider.records, { strict: false });
    const res = await loose.chat(req('event', '任意请求'));
    expect(res.text.length).toBeGreaterThan(0);
  });
});

describe('批量模拟器 · 确定性与回放（阶段 8）', () => {
  it('相同种子/参数得到相同摘要与哈希，不同种子不同', async () => {
    const a = await simulate({ games: 2, seed: 7788, yearsPerStep: 3, maxSteps: 2500 });
    const b = await simulate({ games: 2, seed: 7788, yearsPerStep: 3, maxSteps: 2500 });
    const c = await simulate({ games: 2, seed: 9900, yearsPerStep: 3, maxSteps: 2500 });
    expect(a.summary.version).toBe(SIM_VERSION);
    expect(a.summary.hash).toBe(b.summary.hash);
    expect(a.summary.lives).toEqual(b.summary.lives);
    expect(a.summary.causes).toEqual(b.summary.causes);
    expect(a.summary.realms).toEqual(b.summary.realms);
    expect(a.summary.totals).toEqual(b.summary.totals);
    expect(a.summary.codexFound).toBe(b.summary.codexFound);
    expect(a.summary.hash).not.toBe(c.summary.hash);
  });

  it('用记录下的 AI 应答回放，哈希完全一致', async () => {
    const first = await simulate({ games: 2, seed: 4321, yearsPerStep: 4, maxSteps: 2500 });
    expect(first.records.length).toBe(first.summary.aiCalls);
    const replay = new ReplayAiProvider(first.records);
    const second = await simulate({
      games: 2,
      seed: 4321,
      yearsPerStep: 4,
      maxSteps: 2500,
      provider: replay,
    });
    expect(replay.remaining()).toBe(0);
    expect(second.summary.hash).toBe(first.summary.hash);
    expect(second.summary.lives).toEqual(first.summary.lives);
  });

  it('摘要汇总与逐世结果一致，境界比例合计为 1', async () => {
    const run = await simulate({ games: 3, seed: 20261231, yearsPerStep: 3, maxSteps: 2500 });
    const s = run.summary;
    expect(s.lives).toHaveLength(3);
    expect(s.realms).toHaveLength(REALMS.length);
    expect(s.realms.reduce((acc, b) => acc + b.count, 0)).toBe(3);
    expect(s.realms.reduce((acc, b) => acc + b.ratio, 0)).toBeCloseTo(1, 6);
    expect(s.totals.encounters).toBe(s.lives.reduce((a, l) => a + l.encounters, 0));
    expect(s.totals.combats).toBe(s.lives.reduce((a, l) => a + l.combats, 0));
    expect(s.totals.wins).toBe(s.lives.reduce((a, l) => a + l.wins, 0));
    expect(s.totals.gathers).toBe(s.lives.reduce((a, l) => a + l.gathers, 0));
    expect(s.totals.legacyPoints).toBe(s.lives.reduce((a, l) => a + l.legacy, 0));
    expect(s.ended).toBe(3);
    expect(s.aiCalls).toBe(s.lives.reduce((a, l) => a + l.aiCalls, 0));
    expect(s.avgRealm).toBeGreaterThanOrEqual(s.minRealm);
    expect(s.avgRealm).toBeLessThanOrEqual(s.maxRealm);
  });

  it('连续转世会累积传承点与前世记录', async () => {
    const run = await simulate({ games: 4, seed: 20261231, yearsPerStep: 3, maxSteps: 2500 });
    expect(run.meta.pastLives).toHaveLength(4);
    expect(run.meta.runs).toBe(4);
    expect(run.meta.legacyTotal).toBeGreaterThan(0);
    expect(run.meta.legacyPoints).toBeGreaterThan(0);
    expect(run.summary.totals.legacyPoints).toBeGreaterThan(0);
    // 第二轮起开始有前世，后续世有传承加持
    expect(run.meta.bestRealm).toBe(Math.max(...run.summary.lives.map((l) => l.realmIndex)));
  });

  it('多玩法循环都被覆盖：遭遇、战斗、采集、百艺、破境、天劫、发现地标、图鉴', async () => {
    const run = await simulate({ games: 5, seed: 20261231, yearsPerStep: 3, maxSteps: 2500 });
    const t = run.summary.totals;
    expect(t.encounters).toBeGreaterThan(0);
    expect(t.combats).toBeGreaterThan(0);
    expect(t.wins).toBeGreaterThan(0);
    expect(t.gathers).toBeGreaterThan(0);
    expect(t.crafted).toBeGreaterThan(0);
    expect(t.breakthroughs).toBeGreaterThan(REALMS.length);
    expect(t.tribulations).toBeGreaterThan(0);
    expect(t.tribulationsPassed).toBe(t.tribulations);
    expect(t.discoveries).toBeGreaterThan(0);
    expect(run.summary.codexFound).toBeGreaterThan(20);
    expect(run.summary.maxRealm).toBeGreaterThanOrEqual(TRIBULATION_FROM_REALM);
  });
});

describe('平衡验证与战斗规则（阶段 8）', () => {
  it('默认参数下 20 局：全部自然结束，境界分布有梯度', async () => {
    const run = await simulate({ games: 20, seed: 20261231 });
    const s = run.summary;
    expect(s.ended).toBe(20);
    expect(s.causes['寿元耗尽，坐化归道']).toBeGreaterThan(0);
    expect(s.minRealm).toBeGreaterThanOrEqual(1);
    expect(s.maxRealm).toBeLessThanOrEqual(REALMS.length - 1);
    expect(s.avgRealm).toBeGreaterThanOrEqual(4);
    // 阶段 11 功法、阶段 12 战斗战利品让修炼进度略快，上界由 8 调至 8.8（仍保留“非全员满境”的梯度约束）
    expect(s.avgRealm).toBeLessThanOrEqual(8.8);
    expect(s.avgAge).toBeGreaterThan(100);
    expect(s.totals.combats).toBeGreaterThan(0);
    expect(s.totals.wins + s.totals.losses).toBe(s.totals.combats);
  });

  it('每步年数越多，寿元越早耗尽、平均境界越低', async () => {
    const fast = await simulate({ games: 12, seed: 20261231, yearsPerStep: 3, maxSteps: 2500 });
    const slow = await simulate({ games: 12, seed: 20261231, yearsPerStep: 5, maxSteps: 2500 });
    expect(slow.summary.avgRealm).toBeLessThan(fast.summary.avgRealm);
    expect(slow.summary.avgAge).toBeLessThan(fast.summary.avgAge);
    expect(slow.summary.hash).not.toBe(fast.summary.hash);
  });

  it('步数上限不足时会留下未结束的局', async () => {
    const run = await simulate({ games: 2, seed: 20261231, yearsPerStep: 3, maxSteps: 10 });
    expect(run.summary.ended).toBe(0);
    expect(run.summary.causes['步数上限']).toBe(2);
    expect(run.summary.lives.every((l) => !l.ended)).toBe(true);
  });

  it('simulateCombat 用真实战斗规则：有剑修装备可胜，残血遇强敌会败', async () => {
    const draft = rollCharacter(20261231);
    draft.name = '试剑道友';
    draft.attributes = { physique: 60, comprehension: 60, luck: 50, mind: 60 };
    const { state } = createNewGame(draft, 12345);
    state.arts.weapon = { id: 'sword_iron', name: '玄铁剑', quality: 'high', bonus: 10 };

    const win = simulateCombat(state, ['wolf'], createRng(1));
    expect(win.won).toBe(true);
    expect(win.kills).toBeGreaterThanOrEqual(1);
    expect(win.ticks).toBeLessThan(2400);

    // 残血、无灵力、属性平庸时，真实规则会让玩家落败且气血保底为 1
    const weakDraft = rollCharacter(20261231);
    weakDraft.name = '重伤道友';
    weakDraft.attributes = { physique: 20, comprehension: 20, luck: 50, mind: 60 };
    const weak = createNewGame(weakDraft, 54321).state;
    weak.character.hp = 1;
    weak.character.mp = 0;
    const loss = simulateCombat(weak, ['demonCultivator', 'rogue', 'bandit'], createRng(7));
    expect(loss.won).toBe(false);
    expect(loss.kills).toBe(0);
    expect(weak.character.hp).toBe(1);
  });
});
