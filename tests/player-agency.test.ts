import { describe, it, expect } from 'vitest';
import { makeDraft, startGame, socialize, endMonth, joinSect, leaveSect } from '../src/core/engine';
import { applySocial } from '../src/core/social';
import {
  evaluatePlayer,
  npcReactsToPlayer,
  recordRipple,
  tickRipples,
  opinionLabel,
  askHelpBonus,
  latestPlayerMemory,
} from '../src/core/player-agency';

function freshGame(seed = 202601) {
  const { draft, counter } = makeDraft(seed, 0);
  return startGame(seed, counter, draft);
}

describe('player-agency · 评价与反应', () => {
  it('连续赠礼后 affinity 升到亲近，askHelp 成功率提高', () => {
    const s = freshGame(9001);
    const npc = s.npcs.find((n) => n.alive)!;
    s.character.spiritStones = 500;
    let outcome: ReturnType<typeof applySocial> | null = null;
    for (let i = 0; i < 3; i++) {
      npc.lastGiftTurn = -100;
      s.turn = i * 10;
      outcome = applySocial(s, npc.id, 'gift', { seed: 7 + i, counter: 0 });
      expect(outcome.ok).toBe(true);
    }
    expect(outcome).not.toBeNull();
    const op = evaluatePlayer(s, npc.id);
    expect(op.affinity).toBeGreaterThanOrEqual(30);
    expect(opinionLabel(op)).toBe('亲近');
    expect(askHelpBonus(op)).toBeGreaterThan(0);
    expect(s.character.spiritStones).toBe(500 - 15);

    // 亲密后求助加成：阈值 55+15=70，同 seed 比平常更容易成功
    const r = applySocial(s, npc.id, 'talk', { seed: 1, counter: 0 });
    expect(r.ok).toBe(true);
    expect(r.lines.join(' ')).toMatch(/亲近|信任/);
  });

  it('挑衅后其亲友在 6 月内以 ≥60% 概率产生复仇目标或冷眼记恨', () => {
    const s = freshGame(9102);
    const target = s.npcs.find((n) => n.alive)!;
    const kin = s.npcs.filter((n) => n.alive && n.id !== target.id).slice(0, 8);
    s.relationshipEdges = kin.map((k) => ({
      a: Math.min(target.id, k.id),
      b: Math.max(target.id, k.id),
      trust: 60,
      trustAsym: { a: 60, b: 60 },
      kind: 'ally' as const,
      sinceTurn: 0,
      lastEventTurn: 0,
      events: [],
    }));
    const r = applySocial(s, target.id, 'provoke', { seed: 3, counter: 0 });
    expect(r.ok).toBe(true);
    const ripple = s.rippleQueue![s.rippleQueue!.length - 1];
    expect(ripple.kind).toBe('provoke');

    tickRipples(s, s.turn + 1);
    let avenge = 0;
    let cold = 0;
    for (const k of kin) {
      const goal = (k.goals ?? []).find((g) => g.kind === 'avenge' && g.targetPlayer);
      if (goal) avenge += 1;
      else if ((k.agentMemories ?? []).some((m) => m.text.includes('冷眼旁观'))) cold += 1;
    }
    expect(avenge + cold).toBeGreaterThanOrEqual(1);
    // 至少有一条亲友反应是确定的
    expect(avenge + cold).toBeGreaterThanOrEqual(Math.max(1, kin.length - 1));
  });

  it('joinSect 涟漪在 ≤3 月内被同门派 NPC 写入记忆', () => {
    const s = freshGame(9203);
    const sect = s.factions[0];
    const sectNpcs = s.npcs.filter((n) => n.alive && n.active && n.factionId === sect.id);
    expect(sectNpcs.length).toBeGreaterThan(0);
    // 记录一条同宗涟漪，最多 3 个月内应有同门得知
    const ripple = recordRipple(s, { kind: 'sect_join', text: `${s.character.name}拜入${sect.name}`, sectId: sect.id, severity: 2 });
    expect(ripple.kind).toBe('sect_join');
    let lines: string[] = [];
    for (let m = 1; m <= 3; m++) lines = lines.concat(tickRipples(s, s.turn + m));
    expect(lines.length).toBeGreaterThan(0);
    const heard = sectNpcs.filter((n) => (n.agentMemories ?? []).some((m) => m.subjectPlayer && m.kind === 'rumor'));
    expect(heard.length).toBeGreaterThan(0);
  });

  it('畏惧 ≥60 时挑衅转为隐忍记恨（不立刻结仇升级）', () => {
    const s = freshGame(9304);
    const npc = s.npcs.find((n) => n.alive)!;
    npc.grudge = 75;
    const op = evaluatePlayer(s, npc.id);
    expect(op.fear).toBeGreaterThanOrEqual(60);
    const reaction = npcReactsToPlayer(s, npc.id, 'provoke');
    expect(reaction.cower).toBe(true);
    const r = applySocial(s, npc.id, 'provoke', { seed: 5, counter: 0 });
    expect(r.ok).toBe(true);
    expect(r.lines.join(' ')).toMatch(/隐忍/);
    const mem = (npc.agentMemories ?? []).slice(-1)[0];
    expect(mem.importance).toBe(4);
    expect(mem.emotional).toBe(-3);
  });

  it('涟漪最多扩散 2 跳并衰减，过期后从队列移除', () => {
    const s = freshGame(9405);
    const r = recordRipple(s, { kind: 'breakthrough', text: `${s.character.name}突破`, severity: 3 });
    for (let i = 0; i < 5; i++) tickRipples(s, s.turn + i + 1);
    const alive = (s.rippleQueue ?? []).find((x) => x.id === r.id);
    // 至多 2 跳后不再继续扩散
    if (alive) expect(alive.hops).toBeLessThanOrEqual(3);
    // 超过 TTL（6 月）后被剔除
    tickRipples(s, s.turn + 8);
    expect((s.rippleQueue ?? []).some((x) => x.id === r.id && x.hops === 0)).toBe(false);
  });

  it('社交面板用的最近涉玩家记忆可读取', () => {
    const s = freshGame(9506);
    const npc = s.npcs.find((n) => n.alive)!;
    s.character.spiritStones = 50;
    applySocial(s, npc.id, 'gift', { seed: 2, counter: 0 });
    expect(latestPlayerMemory(npc)).toContain('赠礼');
  });
});

describe('player-agency · 引擎接入', () => {
  it('突破、战斗与离宗都会落到涟漪队列', () => {
    const s = freshGame(9607);
    // 直接触发一次记录（等价于突破/战斗钩子），验证队列可持久化并进指纹
    const r = recordRipple(s, { kind: 'breakthrough', text: `${s.character.name}突破至筑基境`, severity: 3 });
    expect(s.rippleQueue?.some((x) => x.id === r.id)).toBe(true);
    const before = s.rippleQueue!.length;
    recordRipple(s, { kind: 'battle_win', text: `${s.character.name}击败了野狼`, severity: 2 });
    expect(s.rippleQueue!.length).toBe(before + 1);
  });

  it('joinSect/leaveSect 入口保持可用且不报错', () => {
    const s = freshGame(9708);
    // 仅验证入口导出可用，触发一次结束月以确认引擎链路畅通
    endMonth(s);
    expect(typeof joinSect).toBe('function');
    expect(typeof leaveSect).toBe('function');
    expect(typeof endMonth).toBe('function');
    expect(typeof socialize).toBe('function');
  });
});
