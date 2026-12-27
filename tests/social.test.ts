import { describe, it, expect } from 'vitest';
import { makeDraft, startGame, socialize, endMonth } from '../src/core/engine';
import { generateFactions, generateNpcs, hash01, npcsAt, karmaStats } from '../src/core/npc';
import { tickWorld, applySocial, socialAvailable, createKarma, resolveKarmaEntry } from '../src/core/social';
import { generateWorld } from '../src/core/world';
import { parseSave, serializeSave, migrateV3 } from '../src/core/save';
import { SAVE_VERSION } from '../src/core/constants';

function freshGame(seed = 12345) {
  const { draft, counter } = makeDraft(seed, 0);
  return startGame(seed, counter, draft);
}

describe('npc · 生成与确定性', () => {
  it('势力 5 个，每个有驻地且关系合理', () => {
    const world = generateWorld(42);
    const factions = generateFactions(world, 42);
    expect(factions.length).toBe(5);
    for (const f of factions) {
      expect(f.territory.length).toBeGreaterThan(0);
      expect(f.power).toBeGreaterThan(0);
      expect(f.relation).toBeGreaterThanOrEqual(-100);
      expect(f.relation).toBeLessThanOrEqual(100);
    }
  });

  it('NPC 40-56 人，活跃环 14-20，姓名不重复、位置合法', () => {
    const world = generateWorld(42);
    const factions = generateFactions(world, 42);
    const npcs = generateNpcs(world, factions, 42);
    expect(npcs.length).toBeGreaterThanOrEqual(40);
    expect(npcs.length).toBeLessThanOrEqual(56);
    const active = npcs.filter((n) => n.active).length;
    expect(active).toBeGreaterThanOrEqual(14);
    expect(active).toBeLessThanOrEqual(20);
    expect(new Set(npcs.map((n) => n.name)).size).toBe(npcs.length);
    for (const n of npcs) {
      expect(n.locationId).toBeGreaterThanOrEqual(0);
      expect(n.locationId).toBeLessThan(world.length);
      expect(n.alive).toBe(true);
      expect(n.lifespan).toBeGreaterThanOrEqual(n.age);
    }
  });

  it('同 seed 生成结果完全一致（可回放）', () => {
    const world = generateWorld(7);
    const a = generateNpcs(world, generateFactions(world, 7), 7);
    const b = generateNpcs(world, generateFactions(world, 7), 7);
    expect(a).toEqual(b);
    expect(hash01(7, 1, 2)).toBe(hash01(7, 1, 2));
  });

  it('开局即带势力、NPC 与空因果账本', () => {
    const s = freshGame(999);
    expect(s.factions.length).toBe(5);
    expect(s.npcs.length).toBeGreaterThanOrEqual(40);
    expect(s.karma).toEqual([]);
    expect(npcsAt(s.npcs, s.pos).length).toBeGreaterThanOrEqual(0);
  });
});

describe('npc · 月度演化 tickWorld', () => {
  it('确定性且不消耗 rngCounter', () => {
    const s = freshGame(2024);
    const before = s.rngCounter;
    const a = structuredClone(s);
    const b = structuredClone(s);
    tickWorld(a);
    tickWorld(b);
    expect(a.npcs).toEqual(b.npcs);
    expect(a.rngCounter).toBe(before);
  });

  it('过年后 NPC 年龄 +1，超过寿元则死亡', () => {
    const s = freshGame(2024);
    s.month = 1;
    const target = s.npcs.find((n) => n.alive)!;
    target.age = target.lifespan;
    tickWorld(s);
    expect(target.alive).toBe(false);
    const other = s.npcs.find((n) => n.alive)!;
    expect(other.age).toBeGreaterThan(16);
  });

  it('长期演化后仍有存活 NPC 且境界提升受上限约束', () => {
    const s = freshGame(555);
    for (let i = 0; i < 600; i++) {
      s.turn += 1;
      s.month = (s.turn % 12) + 1;
      tickWorld(s);
    }
    const alive = s.npcs.filter((n) => n.alive);
    expect(alive.length).toBeGreaterThan(0);
    for (const n of s.npcs) expect(n.realmId).toBeLessThanOrEqual(5);
  });
});

describe('karma · 因果账本', () => {
  it('到期后 80% 兑现，超期 6 月强制兑现', () => {
    const s = freshGame(314);
    const npc = s.npcs.find((n) => n.alive)!;
    const e = createKarma(s, '恩', npc.id, '测试之恩', 0, 1);
    s.month = 1;
    const stonesBefore = s.character.spiritStones;
    let resolved = false;
    for (let i = 0; i < 20 && !resolved; i++) {
      s.turn += 1;
      s.month = (s.turn % 12) + 1;
      tickWorld(s);
      resolved = e.resolved;
    }
    expect(resolved).toBe(true);
    expect(s.character.spiritStones).toBeGreaterThan(stonesBefore);
    expect(s.stats.karmaResolved).toBeGreaterThanOrEqual(1);
  });

  it('NPC 已死的因果条目标记 failed，不兑现', () => {
    const s = freshGame(314);
    const npc = s.npcs.find((n) => n.alive)!;
    const e = createKarma(s, '仇', npc.id, '死仇', 0, 2);
    npc.alive = false;
    s.turn = 5;
    s.month = 6;
    tickWorld(s);
    expect(e.failed).toBe(true);
    expect(e.resolved).toBe(false);
  });

  it('各类因果兑现效果正确', () => {
    const s = freshGame(271);
    const npc = s.npcs.find((n) => n.alive)!;
    const hpBefore = s.character.hp;
    const grudgeBefore = npc.grudge;
    resolveKarmaEntry(s, { id: 0, kind: '仇', npcId: npc.id, text: '', createdTurn: 0, dueTurn: 0, weight: 2, resolved: false });
    expect(s.character.hp).toBeLessThan(hpBefore);
    expect(npc.grudge).toBeGreaterThan(grudgeBefore);
    const moodBefore = s.character.attributes.mood;
    resolveKarmaEntry(s, { id: 1, kind: '缘', npcId: npc.id, text: '', createdTurn: 0, dueTurn: 0, weight: 1, resolved: false });
    expect(s.character.attributes.mood).toBeGreaterThan(moodBefore);
  });
});

describe('social · 社交行动', () => {
  it('交谈增加信任、赠礼产生恩情因果、挑衅产生仇恨因果', () => {
    const s = freshGame(888);
    const npc = s.npcs.find((n) => n.alive)!;
    const t0 = npc.trust;
    const s1 = socialize(s, npc.id, 'talk');
    expect(s1.energy).toBe(s.energy - 1);
    const n1 = s1.npcs.find((n) => n.id === npc.id)!;
    expect(n1.trust).toBeGreaterThan(t0);
    expect(n1.memories.length).toBeGreaterThan(0);

    s.character.spiritStones = 50;
    const s2 = socialize(s, npc.id, 'gift');
    const n2 = s2.npcs.find((n) => n.id === npc.id)!;
    expect(n2.gratitude).toBeGreaterThan(0);
    expect(s2.karma.some((k) => k.kind === '恩')).toBe(true);
    expect(s2.character.spiritStones).toBe(45);

    const s3 = socialize(s, npc.id, 'provoke');
    const n3 = s3.npcs.find((n) => n.id === npc.id)!;
    expect(n3.grudge).toBeGreaterThan(0);
    expect(s3.karma.some((k) => k.kind === '仇')).toBe(true);
  });

  it('精力不足或条件不满足时行动无效', () => {
    const s = freshGame(888);
    const npc = s.npcs.find((n) => n.alive)!;
    s.energy = 0;
    const s1 = socialize(s, npc.id, 'talk');
    expect(s1).toBe(s);

    s.energy = 3;
    npc.trust = 0;
    npc.gratitude = 0;
    expect(socialAvailable(s, npc, 'askHelp')).toBe(false);
    expect(socialAvailable(s, npc, 'pact')).toBe(false);
    expect(socialAvailable(s, npc, 'gift')).toBe(true);
  });

  it('求助成功扣恩情并获修为或灵石；结约写入因果并设标记', () => {
    const s = freshGame(1001);
    const npc = s.npcs.find((n) => n.alive)!;
    npc.gratitude = 60;
    npc.trust = 40;
    const r = applySocial(s, npc.id, 'askHelp', { seed: 1, counter: 0 });
    expect(r.ok).toBe(true);
    expect(npc.gratitude).toBe(45);
    expect(r.lines.length).toBe(1);

    const r2 = applySocial(s, npc.id, 'pact', { seed: 1, counter: 0 });
    expect(r2.ok).toBe(true);
    expect(s.karma.some((k) => k.kind === '约')).toBe(true);
    expect(s.character.flags[`pact_${npc.id}`]).toBe(true);
  });

  it('长期社交后因果兑现率 ≥70%', () => {
    let created = 0;
    let resolved = 0;
    for (let i = 0; i < 50; i++) {
      const s = freshGame(5000 + i);
      const npc = s.npcs.find((n) => n.alive)!;
      s.character.spiritStones = 100;
      let cur = socialize(s, npc.id, 'gift');
      cur = socialize(cur, npc.id, 'provoke');
      for (let m = 0; m < 600 && !cur.dead; m++) {
        cur = endMonth(cur);
      }
      const st = karmaStats(cur.karma);
      created += st.created;
      resolved += st.resolved;
    }
    expect(created).toBeGreaterThan(0);
    expect(resolved / created).toBeGreaterThanOrEqual(0.7);
  });
});

describe('save · v4 存档迁移', () => {
  it('序列化往返保留 NPC/势力/因果', () => {
    const s = freshGame(4242);
    const npc = s.npcs.find((n) => n.alive)!;
    s.character.spiritStones = 20;
    const s2 = socialize(s, npc.id, 'gift');
    const back = parseSave(serializeSave(s2));
    expect(back).not.toBeNull();
    expect(back!.version).toBe(SAVE_VERSION);
    expect(back!.npcs.length).toBe(s2.npcs.length);
    expect(back!.factions.length).toBe(5);
    expect(back!.karma.length).toBe(s2.karma.length);
    expect(back!.karma[0].kind).toBe('恩');
  });

  it('v3 存档迁移到 v4：补全势力/NPC/因果', () => {
    const s = freshGame(777);
    const { factions: _f, npcs: _n, karma: _k, ...old } = s;
    const migrated = migrateV3({ ...old, version: 3 });
    expect(migrated.version).toBe(SAVE_VERSION);
    expect(migrated.factions.length).toBe(5);
    expect(migrated.npcs.length).toBeGreaterThanOrEqual(40);
    expect(migrated.karma).toEqual([]);
  });

  it('缺 NPC 的 v4 存档也能兜底补全', () => {
    const s = freshGame(777);
    const raw = JSON.parse(serializeSave(s));
    delete raw.state.npcs;
    delete raw.state.factions;
    delete raw.state.karma;
    const back = parseSave(JSON.stringify(raw));
    expect(back).not.toBeNull();
    expect(back!.npcs.length).toBeGreaterThanOrEqual(40);
    expect(back!.factions.length).toBe(5);
    expect(back!.karma).toEqual([]);
  });
});
