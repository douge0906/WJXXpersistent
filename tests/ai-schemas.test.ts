import { describe, expect, it } from 'vitest';
import {
  EFFECT_TYPES,
  SchemaError,
  validateCombatIntro,
  validateDialogue,
  validateEncounter,
  validateNpc,
  validateOutcome,
  validatePoiIntro,
} from '../src/ai/schemas';

const validEncounter = {
  title: '雾中古碑',
  text: '山谷尽头的石碑被青苔覆盖，隐约有符文流动。',
  choices: [
    { id: 'a', label: '以灵力拂去苔藓', hint: '悟性 · 或有收获' },
    { id: 'b', label: '转身离去' },
  ],
};

describe('AI 输出校验 · 遭遇/结果', () => {
  it('validateEncounter 接受合法结构', () => {
    const e = validateEncounter(validEncounter);
    expect(e.title).toBe('雾中古碑');
    expect(e.choices).toHaveLength(2);
    expect(e.choices[0].hint).toBe('悟性 · 或有收获');
    expect(e.choices[1].hint).toBeUndefined();
  });

  it('validateEncounter 拒绝非对象、缺字段、选项数量越界与重复 id', () => {
    expect(() => validateEncounter(null)).toThrow(SchemaError);
    expect(() => validateEncounter([])).toThrow(SchemaError);
    expect(() => validateEncounter({ ...validEncounter, title: '' })).toThrow(/title/);
    expect(() => validateEncounter({ ...validEncounter, text: 123 })).toThrow(/text/);
    expect(() => validateEncounter({ ...validEncounter, choices: [{ id: 'a', label: 'x' }] })).toThrow(/2–4/);
    expect(() =>
      validateEncounter({
        ...validEncounter,
        choices: [
          { id: 'a', label: '1' },
          { id: 'a', label: '2' },
        ],
      }),
    ).toThrow(/重复/);
    expect(() =>
      validateEncounter({
        ...validEncounter,
        choices: [
          { id: 'a', label: '1' },
          { id: 'b', label: '2' },
          { id: 'c', label: '3' },
          { id: 'd', label: '4' },
          { id: 'e', label: '5' },
        ],
      }),
    ).toThrow(/2–4/);
  });

  it('validateOutcome 接受效果白名单内的效果', () => {
    const o = validateOutcome({
      outcome: '石碑上的符文亮起，一缕清气没入眉心。',
      effects: [
        { type: 'cultivation', amount: 18, note: '顿悟' },
        { type: 'spiritStones', amount: -5 },
      ],
      memory: '在雾中古碑前顿悟',
    });
    expect(o.outcome).toContain('符文');
    expect(o.effects).toHaveLength(2);
    expect(o.effects[0]).toEqual({ type: 'cultivation', amount: 18, note: '顿悟' });
    expect(o.memory).toBe('在雾中古碑前顿悟');
  });

  it('validateOutcome 拒绝不在白名单的效果类型、非数字数值与超量效果', () => {
    expect(EFFECT_TYPES).toEqual(['hp', 'mp', 'cultivation', 'spiritStones', 'karma']);
    expect(() =>
      validateOutcome({ outcome: 'x', effects: [{ type: 'nuke', amount: 1 }], memory: 'm' }),
    ).toThrow(/白名单/);
    expect(() =>
      validateOutcome({ outcome: 'x', effects: [{ type: 'hp', amount: 'lots' }], memory: 'm' }),
    ).toThrow(/amount/);
    expect(() =>
      validateOutcome({ outcome: 'x', effects: 'oops', memory: 'm' }),
    ).toThrow(/数组/);
    expect(() =>
      validateOutcome({
        outcome: 'x',
        effects: Array.from({ length: 7 }, () => ({ type: 'hp', amount: 1 })),
        memory: 'm',
      }),
    ).toThrow(/最多 6 项/);
  });

  it('validateOutcome 允许没有 effects，memory 缺失时用结果文本兜底', () => {
    const o = validateOutcome({ outcome: '风吹过山谷，什么也没发生。' });
    expect(o.effects).toEqual([]);
    expect(o.memory).toBe('风吹过山谷，什么也没发生。');
  });
});

describe('AI 输出校验 · 地标/人物/对话/战斗', () => {
  it('validatePoiIntro', () => {
    expect(validatePoiIntro({ title: '落霞村', description: '炊烟袅袅。' }).rumor).toBeUndefined();
    expect(validatePoiIntro({ title: '落霞村', description: '炊烟袅袅。', rumor: '夜里有人敲钟' }).rumor).toBe(
      '夜里有人敲钟',
    );
    expect(() => validatePoiIntro({ title: '', description: 'x' })).toThrow(/title/);
  });

  it('validateNpc', () => {
    const npc = validateNpc({ name: '柳青', title: '药铺掌柜', personality: '精明却心软', greeting: '客官要买点什么？' });
    expect(npc.name).toBe('柳青');
    expect(() => validateNpc({ name: '柳青', title: '药铺掌柜', personality: '精明', greeting: '' })).toThrow(/greeting/);
  });

  it('validateDialogue', () => {
    const r = validateDialogue({ reply: '这山里的雾，可不是寻常的雾。' });
    expect(r.reply).toContain('雾');
    expect(r.memory).toBe('');
    expect(() => validateDialogue({ reply: '' })).toThrow(/reply/);
  });

  it('validateCombatIntro', () => {
    expect(validateCombatIntro({ title: '山道遭遇', text: '一头灰狼从林中窜出！' }).title).toBe('山道遭遇');
    expect(() => validateCombatIntro({ title: '山道遭遇' })).toThrow(/text/);
  });
});
