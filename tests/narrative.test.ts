import { describe, it, expect } from 'vitest';
import {
  buildBeatFromEvent,
  renderBeatOffline,
  renderOutcomeLine,
  validateRenderedBeat,
  NARRATIVE_BANNED,
  type NarrativeBeat,
} from '../src/core/narrative';
import {
  renderBeatOnline,
  renderDialogue,
  renderDialogueOnline,
  renderTemplateById,
  NARRATOR_LIMITS,
  type NarrativeProvider,
} from '../src/ai/narrator';
import { EVENT_TEMPLATES, getTemplate } from '../src/content/events';
import { NARRATIVE_TITLE_MAX, NARRATIVE_BODY_MAX, NARRATIVE_LABEL_MAX } from '../src/content/narrative-variants';
import { makeDraft, startGame } from '../src/core/engine';

function freshGame(seed = 2026) {
  const { draft, counter } = makeDraft(seed, 0);
  return startGame(seed, counter, draft);
}

function sampleBeat(): NarrativeBeat {
  const s = freshGame();
  return buildBeatFromEvent(s, getTemplate('adv_ruins')!);
}

const okProvider = (over: Record<string, unknown> = {}): NarrativeProvider => ({
  id: 'fake-ok',
  online: true,
  render: async () => ({
    title: '荒山旧闻',
    body: '山雨过后，塌陷石门露出微光，你停步凝望。',
    choicesLabels: ['推门探看', '行礼拜谒', '绕道走开'],
    ...over,
  }),
});

describe('narrative · 离线渲染确定性', () => {
  it('同一 seed 与 beat 输出恒定，长度与选项数量合法', () => {
    const beat = sampleBeat();
    const a = renderBeatOffline(beat, 42);
    const b = renderBeatOffline(beat, 42);
    expect(a).toEqual(b);
    expect(a.title.length).toBeGreaterThan(0);
    expect(a.title.length).toBeLessThanOrEqual(NARRATIVE_TITLE_MAX);
    expect(a.body.length).toBeLessThanOrEqual(NARRATIVE_BODY_MAX);
    expect(a.labels.length).toBe(beat.choices.length);
    for (const l of a.labels) {
      expect(l.length).toBeGreaterThan(0);
      expect(l.length).toBeLessThanOrEqual(NARRATIVE_LABEL_MAX);
    }
    expect(validateRenderedBeat(a, beat)).toEqual([]);
  });

  it('不同 seed 在候选充足时能产出不同选项改写（多态性）', () => {
    const beat = sampleBeat();
    const set = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      const r = renderBeatOffline(beat, seed);
      set.add(r.title + '|' + r.labels.join(','));
    }
    expect(set.size).toBeGreaterThan(1);
  });

  it('每个模板都能构建节拍并渲染合法文本', () => {
    const s = freshGame();
    for (const tpl of EVENT_TEMPLATES) {
      const beat = buildBeatFromEvent(s, tpl);
      const r = renderBeatOffline(beat, 7);
      expect(validateRenderedBeat(r, beat), tpl.id).toEqual([]);
    }
  });

  it('结算旁白确定性且非空', () => {
    const beat = sampleBeat();
    const a = renderOutcomeLine(beat, true, 5);
    expect(a.length).toBeGreaterThan(0);
    expect(a).toBe(renderOutcomeLine(beat, true, 5));
    expect(renderOutcomeLine(beat, false, 5).length).toBeGreaterThan(0);
  });

  it('校验器能捕获超长、空值、选项数量不符、禁用词', () => {
    const beat = sampleBeat();
    const long = '长'.repeat(NARRATIVE_BODY_MAX + 1);
    expect(validateRenderedBeat({ title: '题', body: long, labels: [] }, beat).length).toBeGreaterThan(0);
    expect(validateRenderedBeat({ title: '', body: '文', labels: [] }, beat).length).toBeGreaterThan(0);
    expect(validateRenderedBeat({ title: '题', body: '文', labels: ['一'] }, beat).length).toBeGreaterThan(0);
    for (const bad of NARRATIVE_BANNED) {
      const issues = validateRenderedBeat({ title: '题', body: `正文${bad}`, labels: beat.choices.map(() => '选') }, beat);
      expect(issues.length).toBeGreaterThan(0);
    }
  });
});

describe('narrator · 在线渲染与回退', () => {
  it('无 provider 或 provider 离线时直接返回离线渲染', async () => {
    const beat = sampleBeat();
    const offline = renderBeatOffline(beat, 99);
    expect(await renderBeatOnline(beat, null, 99)).toEqual(offline);
    expect(await renderBeatOnline(beat, { id: 'off', online: false, render: async () => ({}) }, 99)).toEqual(offline);
  });

  it('在线输出合法（长度合规、选项数一致、不含数字/禁用词）时采用', async () => {
    const beat = sampleBeat();
    const r = await renderBeatOnline(beat, okProvider(), 1);
    expect(r.title).toBe('荒山旧闻');
    expect(r.body).toBe('山雨过后，塌陷石门露出微光，你停步凝望。');
    expect(r.labels).toEqual(['推门探看', '行礼拜谒', '绕道走开']);
  });

  it('输出选项数量不一致、含禁用词、超长时自动回退离线', async () => {
    const beat = sampleBeat();
    const offline = renderBeatOffline(beat, 7);
    const cases: Record<string, unknown>[] = [
      { choicesLabels: ['甲'] },
      { body: '正文<script>alert(1)</script>' },
      { title: '题'.repeat(NARRATIVE_TITLE_MAX + 5) },
      { body: '文'.repeat(NARRATIVE_BODY_MAX + 5) },
    ];
    for (const over of cases) {
      const r = await renderBeatOnline(beat, okProvider(over), 7);
      expect(r).toEqual(offline);
    }
  });

  it('provider 抛异常或返回非法结构时回退离线且不抛异常', async () => {
    const beat = sampleBeat();
    const offline = renderBeatOffline(beat, 13);
    const throwProvider: NarrativeProvider = { id: 'boom', online: true, render: async () => { throw new Error('upstream down'); } };
    expect(await renderBeatOnline(beat, throwProvider, 13)).toEqual(offline);
    const junkProvider: NarrativeProvider = { id: 'junk', online: true, render: async () => 'not-an-object' };
    expect(await renderBeatOnline(beat, junkProvider, 13)).toEqual(offline);
    const digitProvider = okProvider({ body: '你获得了25块灵石' });
    expect(await renderBeatOnline(beat, digitProvider, 13)).toEqual(offline);
  });

  it('在线输出只影响展示文本，不修改 GameState（离线/在线同输入同规则）', async () => {
    const s = freshGame();
    const before = JSON.stringify(s);
    const beat = buildBeatFromEvent(s, getTemplate('adv_ruins')!);
    await renderBeatOnline(beat, okProvider(), 1);
    expect(JSON.stringify(s)).toBe(before);
  });

  it('renderTemplateById 便捷封装可取到模板并返回渲染结果', () => {
    const s = freshGame();
    const r = renderTemplateById(s, 'adv_ruins', 3);
    expect(r).not.toBeNull();
    expect(r!.title.length).toBeGreaterThan(0);
    expect(renderTemplateById(s, 'no_such_template', 3)).toBeNull();
  });
});

describe('narrator · NPC 对话', () => {
  const npc = { name: '宋临渊', role: '散修', trait: '谨慎', factionId: 'sanxiu' };

  it('离线对话 ≤80 字且确定性', () => {
    const beat = sampleBeat();
    const a = renderDialogue(npc, beat, ['曾与你一同探过荒山'], 5);
    expect(a.length).toBeGreaterThan(0);
    expect(a.length).toBeLessThanOrEqual(NARRATOR_LIMITS.DIALOGUE);
    expect(a).toBe(renderDialogue(npc, beat, ['曾与你一同探过荒山'], 5));
    expect(a).toContain('宋临渊');
  });

  it('在线对话失败/过长/含英文时回退离线', async () => {
    const beat = sampleBeat();
    const offline = renderDialogue(npc, beat, [], 5);
    const p = (text: string): NarrativeProvider => ({ id: 'd', online: true, render: async () => ({ text }) });
    expect(await renderDialogueOnline(npc, beat, [], p('此山有古怪，你且小心。'), 5)).toBe('此山有古怪，你且小心。');
    expect(await renderDialogueOnline(npc, beat, [], p('x'.repeat(90)), 5)).toBe(offline);
    expect(await renderDialogueOnline(npc, beat, [], p('hello world'), 5)).toBe(offline);
    const throwP: NarrativeProvider = { id: 'd', online: true, render: async () => { throw new Error('x'); } };
    expect(await renderDialogueOnline(npc, beat, [], throwP, 5)).toBe(offline);
  });
});
