import { describe, it, expect } from 'vitest';
import { makeDraft, startGame, makeBond, currentBonds, endMonth } from '../src/core/engine';
import { bondAvailable, bondKindLabel, bondCultivationMultiplier, tickBonds, activeBonds } from '../src/core/bonds';
import { ENDINGS, resolveEnding } from '../src/content/endings';
import { defaultMeta } from '../src/core/meta';

function fresh(seed = 4242) {
  const { draft, counter } = makeDraft(seed, 0);
  return startGame(seed, counter, draft, defaultMeta());
}

describe('bonds · 情缘系统', () => {
  it('初始无可结之情缘，所有情缘动作不可用', () => {
    const s = fresh();
    expect(currentBonds(s)).toEqual([]);
    expect(bondCultivationMultiplier(s)).toBe(1);
    const npc = s.npcs.find((n) => n.alive)!;
    expect(bondAvailable(s, npc, 'mentor')).toBe(false);
    expect(bondAvailable(s, npc, 'partner')).toBe(false);
  });

  it('信任与境界达标后可拜师，耗 1 精力并写入情缘', () => {
    const s = fresh();
    const npc = s.npcs.find((n) => n.alive)!;
    // 制造一名境界更高的 NPC
    const others = s.npcs.filter((n) => n.alive && n.id !== npc.id);
    const peer = others[0];
    peer.realmId = Math.max(peer.realmId, s.character.realmId + 1);
    peer.trust = 50;
    s.energy = 3;
    const next = makeBond(s, peer.id, 'mentor');
    expect(next).not.toBe(s);
    expect(next.energy).toBe(2);
    const b = activeBonds(next);
    expect(b.length).toBe(1);
    expect(b[0].kind).toBe('mentor');
    expect(bondKindLabel(b[0].kind)).toBe('师徒');
    expect(bondCultivationMultiplier(next)).toBeCloseTo(1.05, 5);
  });

  it('道侣需信任 ≥60 且恩情+信任 ≥90；已有道侣不可再结', () => {
    const s = fresh();
    s.energy = 3;
    const a = s.npcs.find((n) => n.alive)!;
    const b = s.npcs.filter((n) => n.alive && n.id !== a.id)[0];
    a.trust = 55; a.gratitude = 20;
    expect(bondAvailable(s, a, 'partner')).toBe(false);
    a.trust = 60; a.gratitude = 30;
    expect(bondAvailable(s, a, 'partner')).toBe(true);
    const n1 = makeBond(s, a.id, 'partner');
    expect(n1.character.flags['has_partner']).toBe(a.id);
    b.trust = 70; b.gratitude = 40;
    expect(bondAvailable(n1, b, 'partner')).toBe(false);
    expect(bondCultivationMultiplier(n1)).toBeCloseTo(1.08, 5);
  });

  it('结义需信任 ≥50；断缘解除并扣信任', () => {
    const s = fresh();
    s.energy = 3;
    const npc = s.npcs.find((n) => n.alive)!;
    npc.trust = 55;
    expect(bondAvailable(s, npc, 'sworn')).toBe(true);
    const n1 = makeBond(s, npc.id, 'sworn');
    expect(activeBonds(n1)[0].kind).toBe('sworn');
    const n2 = makeBond(n1, npc.id, 'breakup');
    expect(activeBonds(n2).length).toBe(0);
    expect(n2.npcs.find((n) => n.id === npc.id)!.trust).toBeLessThan(55);
  });

  it('同一 NPC 不可重复结缘；精力为 0 时动作无效', () => {
    const s = fresh();
    s.energy = 3;
    const npc = s.npcs.find((n) => n.alive)!;
    npc.realmId = s.character.realmId + 1;
    npc.trust = 60;
    const n1 = makeBond(s, npc.id, 'mentor');
    expect(bondAvailable(n1, npc, 'sworn')).toBe(false);
    n1.energy = 0;
    expect(makeBond(n1, npc.id, 'breakup')).toBe(n1);
  });

  it('tickBonds：道侣抚慰心魔、师徒传功可成长', () => {
    const s = fresh(999);
    s.energy = 3;
    const a = s.npcs.find((n) => n.alive)!;
    a.trust = 70; a.gratitude = 40;
    const n1 = makeBond(s, a.id, 'partner');
    n1.character.heartDemon = 30;
    let relief = 0;
    for (let t = 1; t <= 60; t++) {
      const lines = tickBonds({ ...n1, turn: t }, t);
      if (lines.some((l) => l.includes('心魔'))) relief += 1;
    }
    expect(relief).toBeGreaterThan(0);
    expect(n1.character.heartDemon).toBeLessThanOrEqual(30);
  });

  it('情缘解锁新结局：道侣同归 / 师恩如海', () => {
    expect(ENDINGS.length).toBe(15);
    const s = fresh();
    s.character.realmId = 2;
    s.character.flags['has_partner'] = 0;
    expect(resolveEnding(s).id).toBe('partner_soul');
    s.character.flags['has_partner'] = false;
    s.character.flags['has_mentor'] = 0;
    expect(resolveEnding(s).id).toBe('mentor_legacy');
    s.character.flags['has_mentor'] = false;
    expect(resolveEnding(s).id).toBe('foundation');
  });

  it('死亡时情缘贡献传承点', () => {
    const s = fresh();
    s.energy = 3;
    const npc = s.npcs.find((n) => n.alive)!;
    npc.trust = 70; npc.gratitude = 40;
    const linked = makeBond(s, npc.id, 'partner');
    linked.character.lifespan = linked.character.age - 1;
    linked.character.age = 300;
    const dead = endMonth(linked);
    expect(dead.dead).toBe(true);
    expect(dead.legacyPoints).toBeGreaterThan(0);
  });

  it('同种子同操作结果可回放', () => {
    const run = () => {
      const s = fresh(777);
      s.energy = 3;
      const npc = s.npcs.find((n) => n.alive)!;
      npc.realmId = s.character.realmId + 1;
      npc.trust = 60;
      const a = makeBond(s, npc.id, 'mentor');
      const b = makeBond(a, npc.id, 'breakup');
      return { bonds: activeBonds(b), energy: b.energy, trust: b.npcs.find((n) => n.id === npc.id)!.trust };
    };
    expect(run()).toEqual(run());
  });
});
