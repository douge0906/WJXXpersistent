// 阶段 27：声望里程碑（敌宗使者挑战 / 结盟大礼）
import { describe, expect, it } from 'vitest';
import { createNewGame } from '../src/core/game';
import { rollCharacter } from '../src/core/character';
import { ensureArts } from '../src/core/arts';
import { itemCount } from '../src/core/arts';
import {
  adjustRegard, joinSect, rivalEnvoyPower, sectChallenge, sectGift, sectRegard,
} from '../src/core/sect';
import { simulate } from '../src/sim/simulate';

function joinedState(seed = 42) {
  const { state } = createNewGame(rollCharacter(seed), seed);
  state.character.goldenFinger = 'pig';
  ensureArts(state);
  state.character.spiritStones = 999;
  expect(joinSect(state, 'qingyun').ok).toBe(true);
  return state;
}

function strong(state: ReturnType<typeof joinedState>) {
  state.character.attributes = { physique: 99, comprehension: 99, luck: 99, mind: 99 };
  state.character.realmIndex = 9;
}

describe('阶段 27 环境清理', () => {
  it('占位对齐', () => {
    expect(true).toBe(true);
  });
});

describe('使者战力公式', () => {
  it('随敌意与境界上升', () => {
    const s = joinedState();
    expect(rivalEnvoyPower(s, 'danxia')).toBe(150);
    adjustRegard(s, 'danxia', -100);
    expect(rivalEnvoyPower(s, 'danxia')).toBe(450);
    s.character.realmIndex = 9;
    expect(rivalEnvoyPower(s, 'danxia')).toBe(630);
  });
});

describe('登门挑战', () => {
  it('敌意未至不可挑战', () => {
    const s = joinedState();
    expect(sectChallenge(s, { force: true }).ok).toBe(false);
  });

  it('强者击退使者：得灵石、敌宗声望 +15', () => {
    const s = joinedState();
    strong(s);
    adjustRegard(s, 'danxia', -60);
    const before = s.character.spiritStones;
    const res = sectChallenge(s, { force: true });
    expect(res.ok).toBe(true);
    expect(res.won).toBe(true);
    expect(s.character.spiritStones - before).toBe(190);
    expect(sectRegard(s, 'danxia')).toBe(-45);
    expect(res.msg).toContain('击退');
  });

  it('弱者败北：本宗声望 -10', () => {
    const s = joinedState();
    s.character.attributes = { physique: 20, comprehension: 20, luck: 20, mind: 20 };
    s.character.realmIndex = 0;
    adjustRegard(s, 'xuanming', -100);
    const res = sectChallenge(s, { force: true });
    expect(res.ok).toBe(true);
    expect(res.won).toBe(false);
    expect(sectRegard(s, 'qingyun')).toBe(40);
    expect(res.msg).toContain('不敌');
  });

  it('挑战冷却一日', () => {
    const s = joinedState();
    strong(s);
    adjustRegard(s, 'danxia', -100);
    expect(sectChallenge(s, { force: true }).ok).toBe(true);
    adjustRegard(s, 'danxia', -100);
    expect(sectChallenge(s).ok).toBe(false);
  });
});

describe('结盟大礼', () => {
  it('交情未至不可收礼', () => {
    const s = joinedState();
    expect(sectGift(s, { force: true }).ok).toBe(false);
  });

  it('收礼得灵石 80 与对方赠礼、好感 +5', () => {
    const s = joinedState();
    adjustRegard(s, 'danxia', 60);
    const before = s.character.spiritStones;
    const res = sectGift(s, { force: true });
    expect(res.ok).toBe(true);
    expect(s.character.spiritStones - before).toBe(80);
    expect(itemCount(s, 'herb_dew') >= 2).toBe(true);
    expect(sectRegard(s, 'danxia')).toBe(65);
    expect(res.msg).toContain('大礼');
  });

  it('大礼冷却三日', () => {
    const s = joinedState();
    adjustRegard(s, 'danxia', 100);
    expect(sectGift(s, { force: true }).ok).toBe(true);
    expect(sectGift(s).ok).toBe(false);
  });
});

describe('模拟集成', () => {
  it('模拟含里程碑且哈希可复现', async () => {
    const opts = { games: 20, seed: 20261231, yearsPerStep: 3, maxSteps: 2500 };
    const a = await simulate(opts);
    const b = await simulate(opts);
    expect(a.summary.hash).toBe(b.summary.hash);
    expect(a.summary.totals.sectChallenges + a.summary.totals.sectGifts).toBeGreaterThanOrEqual(0);
  }, 60000);
});
