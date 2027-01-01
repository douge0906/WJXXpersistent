// 阶段 29：渡劫护法（天劫前自选护法）
import { describe, expect, it } from 'vitest';
import { createNewGame } from '../src/core/game';
import { rollCharacter } from '../src/core/character';
import { addItem, ensureArts, itemCount } from '../src/core/arts';
import { ensureCave } from '../src/core/cave';
import {
  chooseGuardian, clearPendingGuardian, createTribulation, guardianOptions,
  pendingGuardianReduce, takeTribulationWave,
} from '../src/core/breakthrough';
import { simulate } from '../src/sim/simulate';

function freshState(seed = 11) {
  const { state } = createNewGame(rollCharacter(seed), seed);
  state.character.goldenFinger = 'pig';
  ensureArts(state);
  state.character.realmIndex = 3;
  state.character.hp = state.character.maxHp;
  state.character.mp = state.character.maxMp;
  return state;
}

describe('阶段 29 环境清理', () => {
  it('占位对齐', () => {
    expect(true).toBe(true);
  });
});

describe('护法选项', () => {
  it('默认仅无人护法可用', () => {
    const s = freshState();
    const opts = guardianOptions(s);
    expect(opts.find((o) => o.id === 'guard_none')?.available).toBe(true);
    expect(opts.find((o) => o.id === 'guard_beast')?.available).toBe(false);
    expect(opts.find((o) => o.id === 'guard_talisman')?.available).toBe(false);
    expect(opts.find((o) => o.id === 'guard_cave')?.available).toBe(false);
  });

  it('有灵兽时灵兽护法可用', () => {
    const s = freshState();
    ensureArts(s).beast = { kind: 'wolf', name: '苍狼', intimacy: 5 };
    expect(guardianOptions(s).find((o) => o.id === 'guard_beast')?.available).toBe(true);
  });

  it('洞府 2 级时洞府阵护可用', () => {
    const s = freshState();
    ensureCave(s).level = 2;
    expect(guardianOptions(s).find((o) => o.id === 'guard_cave')?.available).toBe(true);
  });
});

describe('选定护法', () => {
  it('条件不足不可选且不改 pending', () => {
    const s = freshState();
    expect(chooseGuardian(s, 'guard_beast').ok).toBe(false);
    expect(s.flags.pendingGuardian).toBeUndefined();
    expect(chooseGuardian(s, 'guard_nope').ok).toBe(false);
  });

  it('护身符箓消耗一张符并登记减伤', () => {
    const s = freshState();
    addItem(s, 'tali_guard', 2);
    const res = chooseGuardian(s, 'guard_talisman');
    expect(res.ok).toBe(true);
    expect(itemCount(s, 'tali_guard')).toBe(1);
    expect(pendingGuardianReduce(s)).toBe(0.25);
    expect(clearPendingGuardian(s)).toBe('guard_talisman');
    expect(pendingGuardianReduce(s)).toBe(0);
  });

  it('无人护法减伤为 0 且消费返回 null', () => {
    const s = freshState();
    expect(chooseGuardian(s, 'guard_none').ok).toBe(true);
    expect(pendingGuardianReduce(s)).toBe(0);
    expect(clearPendingGuardian(s)).toBeNull();
  });
});

describe('天雷减伤生效', () => {
  it('guardianReduce 降低单波伤害', () => {
    const plain = freshState(21);
    const guarded = freshState(21);
    const tribA = createTribulation(plain);
    const tribB = createTribulation(guarded);
    const a = takeTribulationWave(plain, tribA, 'resist');
    const b = takeTribulationWave(guarded, tribB, 'resist', { guardianReduce: 0.25 });
    expect(b.damage).toBeLessThan(a.damage);
    expect(b.damage).toBe(Math.max(1, Math.round(a.damage * 0.75)));
  });
});

describe('模拟集成', () => {
  it('模拟含渡劫护法计数且哈希可复现', async () => {
    const opts = { games: 20, seed: 20261231, yearsPerStep: 3, maxSteps: 2500 };
    const a = await simulate(opts);
    const b = await simulate(opts);
    expect(a.summary.hash).toBe(b.summary.hash);
    expect(typeof a.summary.totals.tribulationGuards).toBe('number');
  }, 60000);
});
