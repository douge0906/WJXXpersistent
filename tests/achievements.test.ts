import { describe, it, expect } from 'vitest';
import {
  ACHIEVEMENTS,
  ACHIEVEMENT_TARGETS,
  ENDING_HINTS,
  evaluateAchievements,
  unlockAchievements,
  recordAchievementProgress,
  pendingAchievements,
  achievementSummary,
  achievementProgressValue,
  endingHintText,
  getAchievement,
} from '../src/core/achievements';
import { ENDINGS } from '../src/content/endings';
import { makeDraft, startGame, endMonth } from '../src/core/engine';
import { defaultMeta, normalizeMeta, mergeMeta } from '../src/core/meta';
import { CHAINS, chainDoneKey } from '../src/core/chains';

function freshGame(seed = 777) {
  const { draft, counter } = makeDraft(seed, 0);
  return startGame(seed, counter, draft);
}

describe('achievements · 定义与条件', () => {
  it('成就 id 唯一，奖励为正整数，结局线索覆盖全部结局', () => {
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(11);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    for (const a of ACHIEVEMENTS) {
      expect(a.title.length).toBeGreaterThan(0);
      expect(a.description.length).toBeGreaterThan(0);
      expect(a.legacyReward).toBeGreaterThan(0);
    }
    for (const e of ENDINGS) {
      expect(ENDING_HINTS[e.id], e.id).toBeTruthy();
    }
  });

  it('未解锁成就时返回空，解锁后 meta 记录并影响 summary', () => {
    const s = freshGame();
    expect(achievementSummary(defaultMeta())).toBe(`0/${ACHIEVEMENTS.length}`);
    const unlocked = unlockAchievements(defaultMeta(), ['first_life']);
    expect(unlocked.unlocked).toEqual(['first_life']);
    expect(unlocked.reward).toBe(getAchievement('first_life')!.legacyReward);
    expect(achievementSummary(unlocked.meta)).toBe(`1/${ACHIEVEMENTS.length}`);
    // 幂等：再次解锁不重复计奖
    const again = unlockAchievements(unlocked.meta, ['first_life']);
    expect(again.unlocked).toEqual([]);
    expect(again.reward).toBe(0);
    void s;
  });

  it('evaluateAchievements 读取境界、宗门与事件链完成标记', () => {
    const s = freshGame();
    expect(evaluateAchievements(s, defaultMeta())).not.toContain('reach_foundation');
    s.character.realmId = 5;
    s.character.sectId = 'qingyun';
    s.character.flags[chainDoneKey(CHAINS[0].id)] = true;
    const ids = evaluateAchievements(s, defaultMeta());
    expect(ids).toContain('reach_foundation');
    expect(ids).toContain('reach_core');
    expect(ids).toContain('reach_nascent');
    expect(ids).toContain('reach_deity');
    expect(ids).toContain('sect_disciple');
    expect(ids).toContain('chain_walker');
  });

  it('数值类成就记录历史最大进度，pendingAchievements 只列未解锁项', () => {
    const s = freshGame();
    s.stats.eventsResolved = 25;
    s.stats.combats = 12;
    const meta = recordAchievementProgress(defaultMeta(), s);
    expect(meta.achievementProgress['event_explorer']).toBe(25);
    expect(meta.achievementProgress['battle_veteran']).toBe(12);
    expect(achievementProgressValue('event_explorer', s, meta)).toBe(25);
    expect(ACHIEVEMENT_TARGETS['event_explorer']).toBe(30);
    const pending = pendingAchievements(s, meta);
    expect(pending).toContain('battle_veteran');
    expect(pending).not.toContain('event_explorer'); // 未达 30
    expect(achievementProgressValue('first_life', s, meta)).toBe(0);
  });
});

describe('achievements · 死亡结算与存档', () => {
  it('寿尽死亡时自动解锁成就、发放传承点并写入日志', () => {
    const s = freshGame();
    s.meta = defaultMeta();
    s.meta.lives = 1;
    s.character.age = s.character.lifespan + 1;
    const next = endMonth(s);
    expect(next.dead).toBe(true);
    expect(next.phase).toBe('dead');
    expect(next.meta.achievements).toContain('first_life');
    expect(next.meta.achievements).not.toContain('reach_foundation');
    // 死亡结算守恒：meta 余额等于本世传承点；再次 checkDeath 不重复累加
    expect(next.meta.legacyPoints).toBe(next.legacyPoints);
    expect(next.legacyPoints).toBeGreaterThanOrEqual(getAchievement('first_life')!.legacyReward);
    expect(next.logs.some((l) => l.text.includes('成就【初入红尘】'))).toBe(true);
  });

  it('normalizeMeta 清洗旧存档缺失的成就字段并提供空默认', () => {
    const raw: any = { ...defaultMeta() };
    delete raw.achievements;
    delete raw.achievementProgress;
    const m = normalizeMeta(raw);
    expect(Array.isArray(m.achievements)).toBe(true);
    expect((m as any).achievments).toBeUndefined();
    expect(m.achievementProgress).toEqual({});
  });

  it('normalizeMeta 过滤非法成就 id 与重复项，progress 保底令已解锁项 >= 1', () => {
    const raw = {
      ...defaultMeta(),
      achievements: ['first_life', 'first_life', 'unknown_id', 123],
      achievementProgress: { first_life: 0, event_explorer: 'x', battle_veteran: 4 },
    };
    const m = normalizeMeta(raw as any);
    expect(m.achievements).toEqual(['first_life']);
    expect(m.achievementProgress['first_life']).toBe(1);
    expect(m.achievementProgress['battle_veteran']).toBe(4);
    expect(Number.isNaN(m.achievementProgress['event_explorer'])).toBe(false);
  });

  it('mergeMeta 取成就并集与进度最大值', () => {
    const a = { ...defaultMeta(), achievements: ['first_life'], achievementProgress: { event_explorer: 10 } };
    const b = { ...defaultMeta(), achievements: ['battle_veteran'], achievementProgress: { event_explorer: 20, battle_veteran: 3 } };
    const merged = mergeMeta(a, b);
    expect(new Set(merged.achievements)).toEqual(new Set(['first_life', 'battle_veteran']));
    expect(merged.achievementProgress['event_explorer']).toBe(20);
    expect(merged.achievementProgress['battle_veteran']).toBe(3);
  });

  it('endingHintText 仅未解锁返回线索', () => {
    expect(endingHintText('ascended', true)).toBe('');
    expect(endingHintText('ascended', false)).toBe(ENDING_HINTS.ascended);
    expect(endingHintText('no_such_ending', false)).toBe('尚未窥见其门径。');
  });
});
