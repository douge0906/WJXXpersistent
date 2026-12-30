import { describe, expect, it } from 'vitest';
import {
  WORLD_SIZE,
  addJournal,
  addMemory,
  applyEffects,
  createNewGame,
  hourOfDay,
  timeOfDayLabel,
  tryBreakthrough,
} from '../src/core/game';
import { rollCharacter } from '../src/core/character';
import { REALMS, realmName } from '../src/core/constants';
import { isWalkable } from '../src/world/world';
import type { CharacterDraft } from '../src/core/types';

function draft(): CharacterDraft {
  const d = rollCharacter(2026);
  d.name = '顾长歌';
  d.spiritRoot = '伪灵根';
  d.attributes = { physique: 50, comprehension: 50, luck: 50, mind: 50 };
  return d;
}

describe('game · 状态与规则层', () => {
  it('createNewGame 生成确定世界并把玩家放在可行走位置', () => {
    const { state, world } = createNewGame(draft(), 8888);
    expect(state.version).toBe(1);
    expect(state.seed).toBe(8888);
    expect(state.character.name).toBe('顾长歌');
    expect(state.world).toEqual({ width: WORLD_SIZE, height: WORLD_SIZE, seed: 8888 });
    expect(world.width).toBe(WORLD_SIZE);
    expect(isWalkable(world, Math.floor(state.position.x), Math.floor(state.position.y))).toBe(true);
    expect(state.journal).toEqual([]);
    expect(state.discoveredPoiIds).toEqual([]);
  });

  it('applyEffects 按白名单结算并 clamp 上下限', () => {
    const { state } = createNewGame(draft(), 1);
    const c = state.character;
    c.hp = 10;
    const lines = applyEffects(state, [
      { type: 'hp', amount: -999 },
      { type: 'hp', amount: 999 },
      { type: 'mp', amount: -999 },
      { type: 'cultivation', amount: 25 },
      { type: 'cultivation', amount: -999 },
      { type: 'spiritStones', amount: -999 },
      { type: 'spiritStones', amount: 12 },
      { type: 'karma', amount: 500 },
      { type: 'karma', amount: -999 },
    ]);
    expect(c.hp).toBe(c.maxHp);
    expect(c.mp).toBe(0);
    expect(c.cultivation).toBe(0);
    expect(c.spiritStones).toBe(12);
    expect(c.karma).toBe(-100);
    expect(lines[0]).toBe('气血 -9');
    expect(lines[1]).toBe('气血 +' + (c.maxHp - 1));
    expect(lines.some((l) => l.startsWith('修为'))).toBe(true);
    expect(applyEffects(state, [{ type: 'hp', amount: 0 }])).toEqual([]);
  });

  it('日志与记忆均有上限', () => {
    const { state } = createNewGame(draft(), 2);
    for (let i = 0; i < 100; i++) addJournal(state, `事${i}`, '正文', 'event');
    expect(state.journal).toHaveLength(80);
    expect(state.journal[0].title).toBe('事20');
    for (let i = 0; i < 60; i++) addMemory(state, `记忆${i}`);
    expect(state.memories).toHaveLength(40);
    expect(state.memories[0].text).toBe('记忆20');
    addMemory(state, '   ');
    expect(state.memories).toHaveLength(40);
  });

  it('tryBreakthrough 需要足够修为，成功后提升境界并回满', () => {
    const { state } = createNewGame(draft(), 3);
    const c = state.character;
    const need = REALMS[0].cultivationNeeded;
    c.cultivation = need - 1;
    expect(tryBreakthrough(state)).toBeNull();
    expect(c.realmIndex).toBe(0);
    c.cultivation = need + 5;
    c.hp = 1;
    c.mp = 0;
    const name = tryBreakthrough(state);
    expect(name).toBe(realmName(1));
    expect(c.realmIndex).toBe(1);
    expect(c.cultivation).toBe(5);
    expect(c.hp).toBe(c.maxHp);
    expect(c.mp).toBe(c.maxMp);
  });

  it('时辰按游玩时间循环', () => {
    const { state } = createNewGame(draft(), 4);
    expect(hourOfDay(state)).toBeCloseTo(6);
    state.playTimeMs = 600000; // 一个完整游戏日
    expect(hourOfDay(state)).toBeCloseTo(6);
    state.playTimeMs = 150000; // 6 小时
    expect(hourOfDay(state)).toBeCloseTo(12);
    expect(timeOfDayLabel(12)).toBe('正午');
    expect(timeOfDayLabel(23)).toBe('深夜');
    expect(timeOfDayLabel(6)).toBe('拂晓');
  });
});
